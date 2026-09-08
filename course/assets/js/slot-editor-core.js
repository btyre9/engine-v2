/**
 * slot-editor-core.js — the pure half of the dashboard's Layout & Component
 * editor. No DOM: it turns a component manifest's field grammar into a model,
 * reads a storyboard slide's Slot-N-* (and per-item Voiceover-*) lines into an
 * editable state, and writes that state back as storyboard lines.
 *
 * Loaded by dashboard.html as a plain script (window.SlotEditorCore) and by
 * node tests via require(). Keep it free of browser globals.
 *
 * Field grammar (manifest.json `fields` keys):
 *   Item-Order / Card-Order / Pair-Order / …  → the ordered label list
 *   Option-Labels                              → ordered "radioId=Label" pairs
 *   Item-Title-<Label>, Item-<Label>-Pos       → one value per label
 *   Step-Title-1..15, Choice-1..4, Match-1..12 → one value per index (grouped
 *                                                by index: Step-Title + Step-Body)
 *   Bullet-1..Bullet-10                        → same, prefix repeated
 *   Pause-Choice-N-A..D, Pause-Correct-N       → advanced (raw editor only)
 *   everything else                            → a plain single field
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SlotEditorCore = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function parseFieldKey(key) {
    let m;
    if (key === 'Option-Labels') return { kind: 'optionLabels', key };
    if (/-Order$/.test(key)) return { kind: 'order', key };
    if (/<[A-Za-z]+>/.test(key)) {
      return { kind: 'label', key, name: key.replace(/-?<[A-Za-z]+>-?/, '-').replace(/^-|-$/g, '') };
    }
    if ((m = key.match(/^(.+)-([0-9]+)\.\.\1-([0-9]+)$/))) {
      return { kind: 'numbered', key, base: m[1], name: m[1], lo: +m[2], hi: +m[3] };
    }
    if ((m = key.match(/^(.+?)-([0-9]+)\.\.([0-9]+)$/))) {
      // Step-Title-1..15 → group "Step", field "Title"; Choice-1..4 → group "Choice", field ""
      const parts = m[1].split('-');
      const base = parts.length > 1 ? parts[0] : m[1];
      const name = parts.length > 1 ? parts.slice(1).join('-') : '';
      return { kind: 'numbered', key, base, name, lo: +m[2], hi: +m[3], prefix: m[1] };
    }
    if (/(^|-)N(-|$)/.test(key) || /-[A-Z]\.\.[A-Z]$/.test(key)) return { kind: 'advanced', key };
    return { kind: 'plain', key };
  }

  // Char-limit key from manifest.slot that applies to a field name.
  function limitKeyFor(componentId, fieldName) {
    const n = String(fieldName || '');
    if (/Title/.test(n)) return 'maxTitleChars';
    if (/Bullets?/.test(n) || (componentId === 'stepper' && /Body/.test(n))) return 'maxBulletChars';
    if (componentId === 'drag-match' || componentId === 'multiple-choice') return 'maxItemChars';
    return null;
  }

  // Build the editing model for one component manifest.
  function componentModel(manifest) {
    const id = manifest.id;
    const model = { id, name: manifest.name || id, slot: manifest.slot || {}, orderKey: null, optionLabels: false,
      labelFields: [], numbered: [], plain: [], advanced: [], gating: manifest.defaultGating || 'none' };
    const groups = {};
    Object.keys(manifest.fields || {}).forEach((key) => {
      const f = parseFieldKey(key);
      f.desc = manifest.fields[key];
      if (f.kind === 'order') model.orderKey = key;
      else if (f.kind === 'optionLabels') { model.optionLabels = true; model.orderKey = key; }
      else if (f.kind === 'label') model.labelFields.push(f);
      else if (f.kind === 'numbered') {
        const g = groups[f.base] || (groups[f.base] = { base: f.base, lo: f.lo, hi: f.hi, fields: [] });
        g.hi = Math.max(g.hi, f.hi);
        g.fields.push(f);
      }
      else if (f.kind === 'advanced') model.advanced.push(f);
      else model.plain.push(f);
    });
    model.numbered = Object.keys(groups).map(k => groups[k]);
    // Narration per item (modality principle): label items and widget options
    // take Voiceover-CLICK-<Label>; stepper steps take Voiceover-STEP-<N>.
    model.itemVo = (model.orderKey || model.optionLabels) ? 'CLICK' : null;
    model.numbered.forEach(g => { g.vo = g.base === 'Step' ? 'STEP' : null; });
    // Which storyboard key holds a label field's value.
    model.keyFor = (f, label) => f.key.replace(/<[A-Za-z]+>/, label);
    model.numKey = (g, f, i) => (f.prefix ? `${f.prefix}-${i}` : `${f.base}-${i}`);
    return model;
  }

  // ── storyboard block access ───────────────────────────────────────────────
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  // [startLine, endLine) of the slide block whose Slide-ID matches, or null.
  function blockRange(lines, slideId) {
    const idRe = new RegExp('^\\s*Slide-ID:\\s*' + escRe(slideId) + '\\s*$', 'i');
    const idIdx = lines.findIndex(l => idRe.test(l));
    if (idIdx === -1) return null;
    let start = idIdx;
    for (let i = idIdx - 1; i >= 0; i--) { if (/^##\s/.test(lines[i])) { start = i; break; } }
    let end = lines.length;
    for (let i = idIdx + 1; i < lines.length; i++) { if (/^##\s/.test(lines[i])) { end = i; break; } }
    return { start, end, idIdx };
  }

  // All "Key: value" fields of a slide as an object (first occurrence wins).
  function slideFields(text, slideId) {
    const lines = text.split('\n');
    const r = blockRange(lines, slideId);
    const out = {};
    if (!r) return out;
    for (let i = r.start; i < r.end; i++) {
      const m = lines[i].match(/^\s*([A-Za-z0-9][A-Za-z0-9_-]*):\s*(.*)$/);
      if (m && !(m[1] in out)) out[m[1]] = m[2].trim();
    }
    return out;
  }

  // Read the slot-N state of a component from a slide's fields.
  function readState(fields, model, n) {
    const p = `Slot-${n}-`;
    const get = (k) => (fields[p + k] !== undefined ? fields[p + k] : '');
    const state = { items: [], numbered: {}, plain: {} };
    model.plain.forEach(f => { state.plain[f.key] = get(f.key); });
    if (model.optionLabels) {
      String(get('Option-Labels') || '').split(',').map(s => s.trim()).filter(Boolean).forEach((pair) => {
        const [id, label] = pair.split('=').map(s => s.trim());
        state.items.push({ id: id || '', label: label || '', values: {}, vo: fields[`Voiceover-CLICK-${label}`] || '' });
      });
    } else if (model.orderKey) {
      String(get(model.orderKey) || '').split(',').map(s => s.trim()).filter(Boolean).forEach((label) => {
        const values = {};
        model.labelFields.forEach(f => { values[f.key] = get(model.keyFor(f, label)); });
        state.items.push({ label, values, vo: fields[`Voiceover-CLICK-${label}`] || fields[`Voiceover-TAB-${label}`] || '' });
      });
    }
    model.numbered.forEach((g) => {
      const rows = [];
      for (let i = g.lo; i <= g.hi; i++) {
        const values = {};
        let any = false;
        g.fields.forEach(f => { const v = get(model.numKey(g, f, i)); values[f.key] = v; if (v) any = true; });
        const vo = g.vo ? (fields[`Voiceover-${g.vo}-${i}`] || '') : '';
        if (!any && !vo) break;
        rows.push({ values, vo });
      }
      state.numbered[g.base] = rows;
    });
    return state;
  }

  // Serialize state → [[key, value], …] in authoring order (slot fields, then
  // per-item narration). Empty values are omitted.
  function writeState(state, model, n) {
    const p = `Slot-${n}-`;
    const out = [];
    const push = (k, v) => { if (v !== undefined && v !== null && String(v).trim() !== '') out.push([k, String(v).trim()]); };
    const vo = [];
    if (model.optionLabels) {
      const items = state.items.filter(it => it.id && it.label);
      push(p + 'Option-Labels', items.map(it => `${it.id}=${it.label}`).join(', '));
      items.forEach(it => { if (it.vo) vo.push([`Voiceover-CLICK-${it.label}`, it.vo]); });
    } else if (model.orderKey) {
      const items = state.items.filter(it => it.label);
      push(p + model.orderKey, items.map(it => it.label).join(', '));
      items.forEach((it) => {
        model.labelFields.forEach(f => push(p + model.keyFor(f, it.label), it.values[f.key]));
        if (it.vo) vo.push([`Voiceover-CLICK-${it.label}`, it.vo]);
      });
    }
    model.plain.forEach(f => push(p + f.key, state.plain[f.key]));
    model.numbered.forEach((g) => {
      (state.numbered[g.base] || []).forEach((row, idx) => {
        const i = g.lo + idx;
        g.fields.forEach(f => push(p + model.numKey(g, f, i), row.values[f.key]));
        if (g.vo && row.vo) vo.push([`Voiceover-${g.vo}-${i}`, row.vo]);
      });
    });
    return out.concat(vo);
  }

  // Replace a slide's slot-N lines (and per-item Voiceover-CLICK/TAB/STEP
  // lines) with `entries`, keeping everything else in place. New lines go where
  // the old slot block was, else after Image-File / Layout-ID / Slide-ID.
  function replaceSlotLines(text, slideId, n, entries, extraRemove) {
    const lines = text.split('\n');
    const r = blockRange(lines, slideId);
    if (!r) return text;
    const dropRe = new RegExp(`^\\s*(Slot-${n}-(?!Component)|Voiceover-(CLICK|TAB|STEP)-)`, 'i');
    let insertAt = -1;
    const kept = [];
    for (let i = r.start; i < r.end; i++) {
      const l = lines[i];
      const isExtra = (extraRemove || []).some(rx => rx.test(l));
      if (dropRe.test(l) || isExtra) { if (insertAt === -1) insertAt = kept.length; continue; }
      kept.push(l);
    }
    if (insertAt === -1) {
      // no slot lines yet: after the last of Slide-ID / Layout-ID / Image-File / Figure-Width / Slot-n-Component
      const anchor = new RegExp(`^\\s*(Slide-ID|Layout-ID|Template-ID|Slide-Title|On-Screen-Text|Image-File|Image:|Image-Position|Image-Scale|Figure-Width|Slot-${n}-Component):`, 'i');
      insertAt = kept.length;
      for (let i = kept.length - 1; i >= 0; i--) { if (anchor.test(kept[i])) { insertAt = i + 1; break; } }
    }
    const newLines = entries.map(([k, v]) => `${k}: ${v}`);
    kept.splice(insertAt, 0, ...newLines);
    // trailing blank line of the block stays at the end
    const before = lines.slice(0, r.start), after = lines.slice(r.end);
    return before.concat(kept, after).join('\n');
  }

  // PascalCase label from free text ("Hand to hand" → "HandToHand").
  function toLabel(s) {
    return String(s || '').replace(/[^A-Za-z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean)
      .map(w => w[0].toUpperCase() + w.slice(1)).join('').slice(0, 40);
  }

  return { parseFieldKey, componentModel, slideFields, readState, writeState, replaceSlotLines, limitKeyFor, toLabel, blockRange };
}));
