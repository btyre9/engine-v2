#!/usr/bin/env node
/**
 * lint-storyboard.js — deterministic storyboard quality checks.
 *
 * Enforces in code what COURSE-RULES.md only states in prose:
 *   S12 — no two consecutive content slides use the same Template-ID
 *         (knowledge-check / final-quiz / quiz-score are exempt).
 *   S11 — max 2 passive content slides per rolling window of 12 content
 *         slides, and no two passive slides adjacent.
 *   IMG — no REAL image file used on more than one slide in the module.
 *         Placeholders are exempt (name starts with "placeholder" or the
 *         file resolves inside course/assets/images/placeholders/).
 *   IMGP — every card on a multi-image template (card-explore) has its own
 *         image prompt: one Card-Image-Desc-<Label> per Voiceover-CLICK/TAB
 *         card. Missing descs mean generate-image-prompts emits no prompt for
 *         that card. Mirrors the gap check in generate-image-prompts.js.
 *   TYPE — every slide declares exactly one of Template-ID (one of the 5 fixed
 *         slide types) or Layout-ID (one of the 8 layouts). Neither fails to
 *         compile; both silently discards the Layout-ID and every slot on it.
 *   SLOT — the layout+component checks: Slot-N-Component names a registered
 *         component, slot numbers start at 1 and have no gaps, the layout
 *         actually has a data-slot for each one, no Slot-N-<Field> is orphaned
 *         by a missing Slot-N-Component, and every Slot-N-<Field> matches a
 *         field its component's manifest documents. All five are silent
 *         failures otherwise: the content simply never reaches the slide.
 *   IMG0 — every standard content slide (1S*) has SOME imagery: an Image-File,
 *         an Image: art-direction prompt, or per-card image descs. Catches
 *         slides on image-less templates (e.g. step-sequence) that render with
 *         no visual and generate no image prompt — switch to an image-capable
 *         template (step-sequence-image, hotspot…) or add an Image: line.
 *
 * Usage (from a module root):
 *   npm run lint-storyboard            # warnings only, always exit 0
 *   npm run lint-storyboard -- --strict  # exit 1 on any finding
 *   node scripts/lint-storyboard.js [--file storyboard/course.md] [--strict]
 */

'use strict';

const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const strict = args.includes('--strict');
const fileIdx = args.indexOf('--file');
const SB = path.resolve(fileIdx !== -1 ? args[fileIdx + 1] : 'storyboard/course.md');
const IMAGES_DIR = path.resolve('course', 'assets', 'images');

const { LAYOUT_CAPABILITIES, FIXED_SLIDE_TYPES } = require('./lib/layout-capabilities');
const { imageDims } = require('./lib/image-dims');
const { figureOpts } = require('./lib/figure-fit');
const { loadComponentRegistry } = require('./lib/component-registry');
const REGISTRY = loadComponentRegistry(path.join('scripts', 'components'));
const LAYOUTS_DIR = path.resolve('scripts', 'layouts');
const TEMPLATES_DIR = path.resolve('scripts', 'templates');

// Which slot numbers a layout actually renders. A slide can declare
// Slot-3-Component all it likes; if the layout has no data-slot="3" the
// compiler fills a {{SLOT_3_HTML}} token nothing references and the component
// is dropped without a word.
const layoutSlotCache = new Map();
function layoutSlots(layoutId) {
  if (layoutSlotCache.has(layoutId)) return layoutSlotCache.get(layoutId);
  let set = null;   // null = layout file missing
  const f = path.join(LAYOUTS_DIR, `${layoutId}.html`);
  if (fs.existsSync(f)) {
    set = new Set([...fs.readFileSync(f, 'utf8').matchAll(/data-slot="(\d+)"/g)].map(m => Number(m[1])));
  }
  layoutSlotCache.set(layoutId, set);
  return set;
}

// A manifest documents its fields as literal names ("Item-Order"), <Label>
// patterns, or ranges — "Step-Title-1..15", "Bullet-1..Bullet-10",
// "Choice-1..4", "Pause-Choice-N-A..D". Turn each spelling into a matcher so a
// misspelled Slot-N-<Field> can be told apart from a real one. Over-matching is
// deliberate: this rule must never flag a field that works.
function fieldPattern(key) {
  let k = key;
  // Bullet-1..Bullet-10 → the prefix repeats around the range.
  k = k.replace(/^(.+)-[0-9]+\.\.\1-[0-9]+$/, '$1-[0-9]+');
  // Step-Title-1..15, Choice-1..4, Match-1..12, Pause-Question-1..8
  k = k.replace(/^(.+?)-[0-9]+\.\.[0-9]+$/, '$1-[0-9]+');
  // Pause-Choice-N-A..D → keep the real letter bounds.
  k = k.replace(/^(.+?)-([A-Z])\.\.([A-Z])$/, (m, pre, a, b) => `${pre}-[${a}-${b}]`);
  // A bare N segment is a 1-based index (Pause-Correct-N, Pause-At-N).
  k = k.replace(/(^|-)N(?=-|$)/g, '$1[0-9]+');
  // <Label>, <Name>, … stand for an author-chosen label.
  k = k.replace(/<[A-Za-z]+>/g, '.+');
  return new RegExp('^' + k + '$');
}
function fieldMatchers(manifest) {
  return Object.keys(manifest.fields || {}).map(fieldPattern);
}

// The slide's identity for every rule below: a v2 slide is typed by Layout-ID,
// a fixed slide type (and any legacy v1 slide) by Template-ID.
function slideType(s) {
  return String(s.fields['Template-ID'] || s.fields['Layout-ID'] || '').toLowerCase();
}
function declaredSlots(s) {
  const out = [];
  for (let n = 1; n <= 6; n++) {
    if (s.fields[`Slot-${n}-Component`]) out.push({ n, id: String(s.fields[`Slot-${n}-Component`]).trim() });
  }
  return out;
}

const ASSESSMENT_TEMPLATES = new Set(['knowledge-check', 'final-quiz', 'quiz-score']);
const PASSIVE_TEMPLATES = new Set(['content-split', 'content-bullets', 'content-stat']);
// Templates that carry one image PER CARD (per-card prompt required for each).
// Keep in sync with MULTI_IMAGE_TEMPLATES in generate-image-prompts.js.
const MULTI_IMAGE_TEMPLATES = new Set(['card-explore']);

if (!fs.existsSync(SB)) {
  console.error(`lint-storyboard: storyboard not found: ${SB}`);
  process.exit(strict ? 1 : 0);
}

// ── Parse ────────────────────────────────────────────────────────────────────
const lines = fs.readFileSync(SB, 'utf8').split(/\r?\n/);
const slides = [];
let cur = null;
lines.forEach((line, i) => {
  const h = line.match(/^##\s+Slide\s+([\w.]+)\s*[—–-]\s*(.*)/);
  if (h) { cur = { line: i + 1, heading: h[2].trim(), fields: {} }; slides.push(cur); return; }
  if (!cur) return;
  const f = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
  if (f) cur.fields[f[1]] = f[2].trim();
});

const findings = [];
const warn = (rule, slide, msg) =>
  findings.push({ rule, msg: `[${rule}] ${slide ? `${slide.fields['Slide-ID'] || '?'} (line ${slide.line})` : ''} ${msg}`.trim() });

const content = slides.filter(s => {
  const t = slideType(s);
  return t && !ASSESSMENT_TEMPLATES.has(t);
});

// ── BODY: every interactive trigger needs a matching body field ──────────────
// The parser reads `Item-<Label>-Body`. A trigger with no matching body compiles
// to an HTML comment, so the tab/card/accordion opens showing only its headline —
// silently, with no build error. `Tab-Body-<Label>` is a legacy name the parser
// never reads and was the usual cause.
// Only these three read Item-<Label>-Body (buildTabPanelPanelsHtml,
// buildAccordionItemsHtml, buildHotspotPopoversHtml). card-explore and
// tile-explore carry their panel copy in Card-Bullets-* / Tile-Bullets-*
// instead, so they must NOT be flagged here.
const BODY_TEMPLATES = new Set([
  'tab-panel', 'accordion-content', 'accordion-content-image-left', 'hotspot',
]);
for (const s of content) {
  const tpl = (s.fields['Template-ID'] || '').toLowerCase();
  if (!BODY_TEMPLATES.has(tpl)) continue;

  const legacy = Object.keys(s.fields).filter(k => /^(Tab|Card|Item)-Body-/.test(k));
  if (legacy.length) {
    warn('BODY', s, `${legacy.length} legacy body field(s) the parser ignores: ${legacy.join(', ')}. Rename to Item-<Label>-Body.`);
  }

  const labels = Object.keys(s.fields)
    .map(k => (k.match(/^Voiceover-(?:CLICK|TAB)-(.+)$/) || [])[1])
    .filter(Boolean);
  const missing = labels.filter(l => !s.fields[`Item-${l}-Body`]);
  if (missing.length) {
    warn('BODY', s, `${tpl}: ${missing.length} of ${labels.length} panel(s) have no Item-<Label>-Body, so they will render headline-only: ${missing.join(', ')}.`);
  }
}

// ── STEP: step-sequence slides need real step content ────────────────────────
// buildStepsHtml reads `Step-Title-<N>` / `Step-Body-<N>` (1-based, unpadded) and
// stops at the first gap. With none present it emits zero steps and the slide
// renders "Step 1 of 0" — no build error. Note the authoring kit's §4.12 documents
// `Step-NN-Title` / `Step-NN-Sig` / `Step-NN-Bullets`, none of which the parser
// reads; this rule flags that spelling too.
for (const s of content) {
  const tpl = (s.fields['Template-ID'] || '').toLowerCase();
  if (!tpl.startsWith('step-sequence')) continue;

  const wrong = Object.keys(s.fields).filter(k => /^Step-\d+-(Title|Sig|Bullets|Body)$/.test(k));
  if (wrong.length) {
    warn('STEP', s, `${wrong.length} step field(s) use a spelling the parser ignores (${wrong.slice(0,3).join(', ')}${wrong.length>3?'…':''}). Use Step-Title-<N> and Step-Body-<N>.`);
  }

  const vo = Object.keys(s.fields).filter(k => /^Voiceover-STEP-\d+$/.test(k)).length;
  let titles = 0;
  for (let i = 1; i <= 15; i++) { if (s.fields[`Step-Title-${i}`]) titles++; else break; }
  if (vo && !titles) {
    warn('STEP', s, `${vo} Voiceover-STEP-* clip(s) but no Step-Title-1, so the slide will render "Step 1 of 0" with no steps.`);
  } else if (titles && titles !== vo) {
    warn('STEP', s, `${titles} step(s) defined but ${vo} Voiceover-STEP-* clip(s) — counts must match.`);
  }
  for (let i = 1; i <= titles; i++) {
    if (!s.fields[`Step-Body-${i}`]) warn('STEP', s, `Step ${i} ("${s.fields[`Step-Title-${i}`]}") has no Step-Body-${i}, so it renders as a bare heading.`);
  }
}

// ── TYPE: exactly one slide type per slide ───────────────────────────────────
// compile.js routes on Template-ID first and Layout-ID second. A slide with
// both compiles as the fixed type and every Slot-N-* field on it is discarded
// in silence; a slide with neither aborts the whole compile.
const V1_TEMPLATE_NAMES = fs.existsSync(TEMPLATES_DIR)
  ? new Set(fs.readdirSync(TEMPLATES_DIR).filter(f => f.endsWith('.html')).map(f => f.replace(/\.html$/, '')))
  : new Set();
// This script is synced into every module, and CC01-CC12 are all-v1
// storyboards compiled with generate-slides.js, where a v1 Template-ID is
// correct and a missing one is merely inferred. Only hold a storyboard to the
// engine-v2 contract once it has started using layouts.
const isV2Storyboard = slides.some(s => s.fields['Layout-ID']);

for (const s of slides) {
  const tpl = String(s.fields['Template-ID'] || '').toLowerCase();
  const lay = String(s.fields['Layout-ID'] || '').toLowerCase();

  if (tpl && lay) {
    warn('TYPE', s, `declares both Template-ID "${tpl}" and Layout-ID "${lay}". compile.js takes Template-ID and silently drops the layout and all of its slots — delete one.`);
  } else if (!tpl && !lay) {
    warn('TYPE', s, (isV2Storyboard
      ? 'declares neither Template-ID nor Layout-ID, so compile.js will error on it and write nothing. '
      : 'declares neither Template-ID nor Layout-ID. generate-slides.js will infer one from the slide title, and the guess is unreliable. ')
      + 'Add Layout-ID (one of: '
      + Object.keys(LAYOUT_CAPABILITIES).join(', ') + ') or a fixed Template-ID ('
      + Object.keys(FIXED_SLIDE_TYPES).join(', ') + ').');
  }

  if (tpl && !FIXED_SLIDE_TYPES[tpl]) {
    if (V1_TEMPLATE_NAMES.has(tpl)) {
      // A wholly-v1 storyboard is not being migrated — say nothing.
      if (!isV2Storyboard) continue;
      warn('TYPE', s, `Template-ID "${tpl}" is a v1 template. engine-v2 compiles only the 5 fixed types (${Object.keys(FIXED_SLIDE_TYPES).join(', ')}) — re-author this slide as a Layout-ID plus Slot-N-Component declarations (see LAYOUT-COMPONENT-REFERENCE.md).`);
    } else {
      warn('TYPE', s, `Template-ID "${tpl}" matches no fixed slide type in scripts/fixed-slides/. Valid: ${Object.keys(FIXED_SLIDE_TYPES).join(', ')}.`);
    }
  }
  if (lay && !LAYOUT_CAPABILITIES[lay]) {
    warn('TYPE', s, `Layout-ID "${lay}" matches no layout in scripts/layouts/. Valid: ${Object.keys(LAYOUT_CAPABILITIES).join(', ')}.`);
  }
}

// ── SLOT: the layout+component wiring ────────────────────────────────────────
// Every finding here is otherwise silent — the slide compiles, and the content
// just is not on it.
for (const s of slides) {
  const lay = String(s.fields['Layout-ID'] || '').toLowerCase();
  const slotFieldNums = new Set(
    Object.keys(s.fields).map(k => (k.match(/^Slot-([0-9]+)-/) || [])[1]).filter(Boolean).map(Number)
  );
  if (!lay && !slotFieldNums.size) continue;

  if (!lay && slotFieldNums.size) {
    warn('SLOT', s, `has Slot-${[...slotFieldNums].sort().join('/Slot-')}-* field(s) but no Layout-ID. Slots only exist on layout slides; on a fixed Template-ID slide they are ignored.`);
    continue;
  }

  const slots = declaredSlots(s);
  const nums = slots.map(x => x.n);

  // Orphaned fields: Slot-3-Item-Order with no Slot-3-Component.
  for (const n of [...slotFieldNums].sort((a, b) => a - b)) {
    if (!nums.includes(n)) {
      const orphans = Object.keys(s.fields).filter(k => k.startsWith(`Slot-${n}-`));
      warn('SLOT', s, `${orphans.length} field(s) for slot ${n} but no Slot-${n}-Component, so they are read and thrown away: ${orphans.join(', ')}.`);
    }
  }

  // Numbering: compile.js scans 1..6 and only mounts what it finds, but a gap
  // is always an authoring slip — the layout's earlier slot stays empty.
  for (let i = 0; i < nums.length; i++) {
    if (nums[i] !== i + 1) {
      warn('SLOT', s, `slot numbering is ${nums.join(', ')} — it must start at 1 with no gaps.`);
      break;
    }
  }

  const available = layoutSlots(lay);
  for (const { n, id } of slots) {
    if (available && !available.has(n)) {
      warn('SLOT', s, `declares Slot-${n}-Component but layout "${lay}" renders only slot(s) ${[...available].sort().join(', ') || '(none)'} — the component is compiled and then dropped.`);
    }

    const def = REGISTRY[id];
    if (!def) {
      warn('SLOT', s, `Slot-${n}-Component "${id}" is not a registered component. Available: ${Object.keys(REGISTRY).join(', ')}.`);
      continue;
    }

    const matchers = fieldMatchers(def.manifest);
    const given = Object.keys(s.fields)
      .filter(k => k.startsWith(`Slot-${n}-`) && k !== `Slot-${n}-Component`)
      .map(k => k.slice(`Slot-${n}-`.length));
    if (!given.length) {
      warn('SLOT', s, `Slot-${n}-Component "${id}" has no Slot-${n}-<Field> values, so it mounts empty. Fields it reads: ${Object.keys(def.manifest.fields || {}).join(', ')}.`);
      continue;
    }
    const unknown = given.filter(f => !matchers.some(rx => rx.test(f)));
    if (unknown.length) {
      warn('SLOT', s, `Slot-${n} ("${id}") has ${unknown.length} field(s) the component never reads: ${unknown.map(f => `Slot-${n}-${f}`).join(', ')}. Documented fields: ${Object.keys(def.manifest.fields || {}).join(', ')}.`);
    }
  }
}

// ── S12: consecutive identical templates ────────────────────────────────────
// tile-explore was superseded by card-explore because the two read as the same
// layout to a learner. Alternating between them therefore does NOT satisfy the
// no-repeat rule, so collapse them to one identity before comparing.
// ── SHAPE / CAPACITY: the slot contract ──────────────────────────────────────
// A layout gives its slot a measured box (lib/layout-capabilities.js `slot`);
// a component says what it needs (manifest.json `slot`). Text size is fixed
// (16 px label floor, md body), so the only thing that flexes is how much
// content a slide carries — and that is checked here, before it renders.
function countItems(componentId, get) {
  const list = (k) => String(get(k) || '').split(',').map(x => x.trim()).filter(Boolean);
  const seq = (prefix, max) => { let n = 0; for (let i = 1; i <= max; i++) { if (get(`${prefix}${i}`)) n = i; else break; } return n; };
  switch (componentId) {
    case 'accordion': case 'tabs': case 'carousel': return list('Item-Order');
    case 'cards': return list('Card-Order');
    case 'hotspot': return list('Hotspot-Order');
    case 'image-pair': return list('Pair-Order');
    case 'figure-gallery': return list('Gallery-Order');
    case 'drag-match': return Array.from({ length: seq('Match-', 12) }, (_, i) => String(i + 1));
    case 'multiple-choice': return Array.from({ length: seq('Choice-', 4) }, (_, i) => String(i + 1));
    case 'stepper': return Array.from({ length: seq('Step-Title-', 15) }, (_, i) => String(i + 1));
    default: return null;
  }
}
function itemTexts(componentId, label, get) {
  // the strings a learner reads for one item, each with the manifest limit that applies
  const plain = (v) => String(v || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const split = (v) => String(v || '').split('|').map(x => plain(x)).filter(Boolean);
  switch (componentId) {
    case 'accordion': case 'tabs': case 'carousel':
      return [{ what: `Item-Title-${label}`, text: plain(get(`Item-Title-${label}`)), limit: 'maxTitleChars' }];
    case 'cards':
      return [{ what: `Card-Title-${label}`, text: plain(get(`Card-Title-${label}`)), limit: 'maxTitleChars' }]
        .concat(split(get(`Card-Bullets-${label}`)).map((b, i) => ({ what: `Card-Bullets-${label} [${i + 1}]`, text: b, limit: 'maxBulletChars' })));
    case 'hotspot':
      return [{ what: `Item-${label}-Title`, text: plain(get(`Item-${label}-Title`)), limit: 'maxTitleChars' }];
    case 'image-pair':
      return [{ what: `Pair-Title-${label}`, text: plain(get(`Pair-Title-${label}`)), limit: 'maxTitleChars' }];
    case 'figure-gallery':
      return [{ what: `Gallery-Title-${label}`, text: plain(get(`Gallery-Title-${label}`)), limit: 'maxTitleChars' }];
    case 'drag-match':
      return split(get(`Match-${label}`)).map((side, i) => ({ what: `Match-${label} ${i ? 'right' : 'left'}`, text: side, limit: 'maxItemChars' }));
    case 'multiple-choice':
      return [{ what: `Choice-${label}`, text: plain(get(`Choice-${label}`)), limit: 'maxItemChars' }];
    case 'stepper':
      return [{ what: `Step-Title-${label}`, text: plain(get(`Step-Title-${label}`)), limit: 'maxTitleChars' }]
        .concat(split(get(`Step-Body-${label}`)).map((b, i) => ({ what: `Step-Body-${label} [${i + 1}]`, text: b, limit: 'maxBulletChars' })));
    default: return [];
  }
}
// The slot box a layout gives slot 1 on THIS slide. Fixed for the media
// layouts; for the figure-* layouts it depends on the image's aspect ratio
// (the figure is shown whole, the component gets what is left), so read the
// image file the same way compile.js does.
function slotBoxFor(layoutId, s) {
  const cap = LAYOUT_CAPABILITIES[layoutId];
  if (!cap) return null;
  if (typeof cap.slotFor === 'function') {
    const f = s.fields['Image-File'];
    return cap.slotFor(f ? imageDims(path.join(IMAGES_DIR, f)) : null, figureOpts(s.fields));
  }
  return cap.slot || null;
}
for (const s of slides) {
  const lay = String(s.fields['Layout-ID'] || '').toLowerCase();
  if (!lay || !LAYOUT_CAPABILITIES[lay]) continue;
  if (LAYOUT_CAPABILITIES[lay].hasSlot === false) {
    for (const { n, id } of declaredSlots(s))
      warn('SLOT', s, `layout "${lay}" has no component slot (the figure is the slide; voice explains it), but Slot-${n}-Component "${id}" is declared. Use figure-media-left/right to put it beside the figure, or give it its own canvas-full slide.`);
    continue;
  }
  const box = slotBoxFor(lay, s);
  if (!box) continue;
  for (const { n, id } of declaredSlots(s)) {
    const def = REGISTRY[id];
    const need = def && def.manifest && def.manifest.slot;
    if (!need) continue;
    const get = (k) => s.fields[`Slot-${n}-${k}`];
    if ((need.minWidth && box.w < need.minWidth) || (need.minHeight && box.h < need.minHeight)) {
      const fits = Object.keys(LAYOUT_CAPABILITIES)
        .filter((k) => { const b = slotBoxFor(k, s); return b && b.w >= (need.minWidth || 0) && b.h >= (need.minHeight || 0); });
      const figureNote = LAYOUT_CAPABILITIES[lay].fit === 'contain'
        ? ` (the figure is shown whole${s.fields['Image-File'] ? ` — ${s.fields['Image-File']} sets the box` : ''}; to keep this component with this image, split the slide)` : '';
      warn('SHAPE', s, `"${id}" needs a slot of at least ${need.minWidth || 0}x${need.minHeight || 0} px but layout "${lay}" gives it ${box.w}x${box.h}${figureNote}. Layouts that fit this slide: ${fits.join(', ') || '(none)'}.`);
    }
    const items = countItems(id, get);
    if (items) {
      let cap = need.maxItems || Infinity;
      if (need.itemHeight) cap = Math.min(cap, Math.floor((box.h - (need.reservedHeight || 0)) / need.itemHeight));
      if (items.length > cap)
        warn('CAPACITY', s, `"${id}" has ${items.length} items; at fixed type size the ${box.w}x${box.h} slot of "${lay}" holds ${cap}. Split the slide or move to a taller layout.`);
      for (const label of items) {
        for (const t of itemTexts(id, label, get)) {
          const lim = need[t.limit];
          if (lim && t.text.length > lim)
            warn('CAPACITY', s, `Slot-${n}-${t.what} is ${t.text.length} chars (max ${lim} for "${id}"): "${t.text.slice(0, 50)}...". Shorten it; type does not shrink to fit.`);
        }
        if (need.maxBullets && (id === 'cards' || id === 'stepper')) {
          const key = id === 'cards' ? `Card-Bullets-${label}` : `Step-Body-${label}`;
          const count = String(get(key) || '').split('|').map(x => x.trim()).filter(Boolean).length;
          if (count > need.maxBullets) warn('CAPACITY', s, `Slot-${n}-${key} has ${count} bullets (max ${need.maxBullets} for "${id}").`);
        }
      }
    }
    if (id === 'text-panel' && need.maxBullets) {
      let count = 0; for (let i = 1; i <= 10; i++) { if (get(`Bullet-${i}`)) count = i; else break; }
      if (count > need.maxBullets) warn('CAPACITY', s, `text-panel has ${count} bullets (max ${need.maxBullets}).`);
    }
  }
}

// ── VO / MODALITY: per-item narration (Clark & Mayer modality principle) ─────
// Every item in an explore component needs its own clip, and item bodies are
// labels, not paragraphs. compile.js hands the clips to components as
// data.audio; import-storyboard/generate-vo already produce them from
// Voiceover-CLICK-<Label>, Voiceover-TAB-<Label> and Voiceover-STEP-<N>.
const MODALITY_BODY_MAX = 280; // chars of visible text before a body reads as a paragraph
function labelsOf(componentId, get) {
  const list = (k) => String(get(k) || '').split(',').map(x => x.trim()).filter(Boolean);
  switch (componentId) {
    case 'accordion': case 'tabs': case 'carousel': return { kind: 'label', labels: list('Item-Order') };
    case 'cards': return { kind: 'label', labels: list('Card-Order') };
    case 'hotspot': return { kind: 'label', labels: list('Hotspot-Order') };
    case 'image-pair': return { kind: 'label', labels: list('Pair-Order') };
    case 'figure-gallery': return { kind: 'label', labels: list('Gallery-Order') };
    case 'inline-widget': {
      const labels = list('Option-Labels').map(p => (p.split('=')[1] || '').trim()).filter(Boolean);
      return { kind: 'label', labels, needsOptionLabels: !labels.length };
    }
    case 'stepper': {
      const n = []; for (let i = 1; i <= 15; i++) { if (get(`Step-Title-${i}`)) n.push(String(i)); else break; }
      return { kind: 'step', labels: n };
    }
    default: return null;
  }
}
for (const s of slides) {
  if (!s.fields['Layout-ID']) continue;
  for (const { n, id } of declaredSlots(s)) {
    const get = (k) => s.fields[`Slot-${n}-${k}`];
    const info = labelsOf(id, get);
    if (!info) continue;
    if (info.needsOptionLabels) {
      warn('VO', s, `Slot-${n} ("${id}") has no Slot-${n}-Option-Labels, so no option can carry a Voiceover-CLICK clip. Map radio ids to labels (e.g. "shp-hh=HandToHand") and narrate each one.`);
      continue;
    }
    const missing = info.labels.filter(l => info.kind === 'step'
      ? !s.fields[`Voiceover-STEP-${l}`]
      : !(s.fields[`Voiceover-CLICK-${l}`] || s.fields[`Voiceover-TAB-${l}`]));
    if (missing.length) {
      const fmt = info.kind === 'step' ? 'Voiceover-STEP-<N>' : 'Voiceover-CLICK-<Label>';
      warn('VO', s, `Slot-${n} ("${id}") has ${missing.length} item(s) with no narration clip (${fmt}): ${missing.join(', ')}. Modality principle: the graphic/item is explained by voice, not by on-screen text.`);
    }
    // Redundancy check: a long body means the item is teaching by paragraph.
    for (const l of info.labels) {
      const bodyKey = info.kind === 'step' ? `Step-Body-${l}`
        : id === 'cards' ? `Card-Bullets-${l}`
        : id === 'hotspot' ? `Item-${l}-Body`
        : id === 'image-pair' ? `Pair-Body-${l}`
        : id === 'figure-gallery' ? `Gallery-Body-${l}` : `Item-Body-${l}`;
      const text = String(get(bodyKey) || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (text.length > MODALITY_BODY_MAX)
        warn('MODALITY', s, `Slot-${n}-${bodyKey} is ${text.length} chars of on-screen text (max ${MODALITY_BODY_MAX}). Move the explanation into Voiceover-${info.kind === 'step' ? 'STEP' : 'CLICK'}-${l} and keep the body to key-word labels (Clark & Mayer: modality + redundancy).`);
    }
  }
}

const TEMPLATE_ALIAS = { 'tile-explore': 'card-explore' };
// What the slide LOOKS like to a learner. For a v1/fixed slide that is its
// template; for a layout slide it is the layout plus the components in it —
// split-media-right with tabs and split-media-right with a stepper do not read
// as the same slide, but two identical layout+component pairs do.
const visualIdentity = (s) => {
  const t = String(s.fields['Template-ID'] || '').toLowerCase();
  if (t) return TEMPLATE_ALIAS[t] || t;
  const lay = String(s.fields['Layout-ID'] || '').toLowerCase();
  if (!lay) return '';
  return lay + '|' + declaredSlots(s).map(x => x.id.toLowerCase()).join('+');
};
const describeIdentity = (s) => {
  const t = String(s.fields['Template-ID'] || '').toLowerCase();
  if (t) return t;
  const comps = declaredSlots(s).map(x => x.id).join(' + ');
  return String(s.fields['Layout-ID'] || '').toLowerCase() + (comps ? ` with ${comps}` : ' with no components');
};
for (let i = 1; i < content.length; i++) {
  const a = visualIdentity(content[i - 1]);
  const b = visualIdentity(content[i]);
  if (!a || a !== b) continue;
  const rawA = describeIdentity(content[i - 1]);
  const rawB = describeIdentity(content[i]);
  const via = rawA === rawB ? `"${rawB}"` : `"${rawA}" then "${rawB}" (the same layout — tile-explore is superseded by card-explore)`;
  warn('S12', content[i], `${via} repeats back-to-back (previous: ${content[i - 1].fields['Slide-ID']}). Swap one for a genuinely different layout or component (tabs, accordion, stepper, drag-match, hotspot...).`);
}

// ── S11: passive pacing ──────────────────────────────────────────────────────
// A layout slide is passive when there is nothing on it to operate: no
// components at all, or only text-panel (the v2 equivalent of content-split /
// content-bullets / content-stat — read it and move on).
const isPassive = (s) => {
  const t = String(s.fields['Template-ID'] || '').toLowerCase();
  if (t) return PASSIVE_TEMPLATES.has(t);
  if (!s.fields['Layout-ID']) return false;
  const ids = declaredSlots(s).map(x => x.id.toLowerCase());
  return ids.length === 0 || ids.every(id => id === 'text-panel');
};
const passiveFlags = content.map(isPassive);
for (let i = 1; i < content.length; i++) {
  if (passiveFlags[i] && passiveFlags[i - 1])
    warn('S11', content[i], `two passive slides in a row ("${describeIdentity(content[i - 1])}" then "${describeIdentity(content[i])}"). Give one of them an interactive component (tabs, stepper, hotspot, drag-match, multiple-choice, carousel...).`);
}
for (let i = 0; i + 12 <= content.length; i++) {
  const n = passiveFlags.slice(i, i + 12).filter(Boolean).length;
  if (n > 2) {
    warn('S11', content[i], `${n} passive slides within 12 consecutive content slides (max 2). Window starts here.`);
    break; // one report is enough; overlapping windows spam
  }
}

// ── IMG: real-image reuse ────────────────────────────────────────────────────
function isPlaceholder(file) {
  if (/^placeholder\./i.test(path.basename(file))) return true;
  const inPlace = path.join(IMAGES_DIR, 'placeholders', path.basename(file));
  const direct = path.join(IMAGES_DIR, file);
  if (fs.existsSync(inPlace) && !fs.existsSync(direct)) return true;
  return false;
}
const seen = new Map();
for (const s of slides) {
  const img = s.fields['Image-File'];
  if (!img) continue;
  // KC pairs legitimately share one background per set — exempt within a KC set
  const isKC = /^2KC/i.test(s.fields['Slide-ID'] || '');
  const key = img.toLowerCase();
  if (seen.has(key)) {
    const first = seen.get(key);
    const bothKC = isKC && /^2KC/i.test(first.fields['Slide-ID'] || '');
    if (!isPlaceholder(img) && !bothKC)
      warn('IMG', s, `image "${img}" already used on ${first.fields['Slide-ID']} (line ${first.line}). Real images must not repeat within a module.`);
  } else {
    seen.set(key, s);
  }
}

// ── IMGP: per-card image-prompt coverage (multi-image templates) ─────────────
// Every card (Voiceover-CLICK/TAB-<Label>) on a card-explore slide must have a
// matching Card-Image-Desc-<Label> so generate-image-prompts emits one prompt
// per card. Mirrors triggerOrder + missingCardImageDescs in that generator.
for (const s of slides) {
  const t = (s.fields['Template-ID'] || '').toLowerCase();
  if (!MULTI_IMAGE_TEMPLATES.has(t)) continue;
  const cardLabels = Object.keys(s.fields)
    .map(k => (k.match(/^Voiceover-(?:CLICK|TAB)-(.+)$/) || [])[1])
    .filter(Boolean);
  const described = new Set(
    Object.keys(s.fields)
      .map(k => (k.match(/^Card-Image-Desc-(.+)$/) || [])[1])
      .filter(Boolean)
  );
  const missing = cardLabels.filter(l => !described.has(l));
  if (missing.length)
    warn('IMGP', s, `${t} slide has ${missing.length} card(s) with no image prompt — add Card-Image-Desc-<Label> for: ${missing.join(', ')}. Each card needs its own prompt (see generate-image-prompts).`);
}

// ── IMG0: every standard content slide has some imagery ──────────────────────
// A 1S* content slide with no Image-File, no Image: prompt, and no per-card
// image descs renders with no visual AND produces no image prompt (this is how
// a step-sequence slide slips through). Flag it so the author picks an
// image-capable template or adds art direction.
for (const s of content) {
  const id = s.fields['Slide-ID'] || '';
  if (!/^1S/i.test(id)) continue; // standard content slides only
  const layCap = LAYOUT_CAPABILITIES[String(s.fields['Layout-ID'] || '').toLowerCase()];
  if (layCap && layCap.takesImage === false) continue; // canvas-full: the component is the visual
  const hasImagery = Object.keys(s.fields).some(k =>
    k === 'Image' || k === 'Image-File' || /^Card-Image/i.test(k) || /^Tile-Image/i.test(k));
  if (!hasImagery)
    warn('IMG0', s, s.fields['Layout-ID']
      ? `layout "${String(s.fields['Layout-ID']).toLowerCase()}" has no Image-File and no "Image:" art direction. Every layout carries a mandatory ${(LAYOUT_CAPABILITIES[String(s.fields['Layout-ID']).toLowerCase()] || {}).imageRatio || ''} image region as chrome — with nothing to put in it the slide ships with an empty ${(LAYOUT_CAPABILITIES[String(s.fields['Layout-ID']).toLowerCase()] || {}).imagePosition || 'media region'}.`
      : `content slide (template "${(s.fields['Template-ID'] || '').toLowerCase()}") has no image and no image prompt. Use an image-capable template (step-sequence-image, hotspot, …) or add an "Image:" art-direction line.`);
}

// ── Report ───────────────────────────────────────────────────────────────────
console.log(`lint-storyboard: ${SB}`);
console.log(`Slides: ${slides.length} (${content.length} content) — checks: TYPE slide type, SLOT layout/component wiring, SHAPE/CAPACITY slot contract, VO per-item narration, MODALITY body length, S12 repeats, S11 pacing, IMG reuse, IMGP card prompts, IMG0 image coverage\n`);
if (!findings.length) {
  console.log('✓ No findings. Storyboard passes all lint rules.');
  process.exit(0);
}
for (const f of findings) console.log('  ⚠ ' + f.msg);
console.log(`\n${findings.length} finding(s).` + (strict ? ' (--strict: failing build)' : ' Warnings only — pass --strict to fail on findings.'));
process.exit(strict ? 1 : 0);
