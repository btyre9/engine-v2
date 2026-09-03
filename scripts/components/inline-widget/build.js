'use strict';

// Node-side builder for "inline-widget": inlines a self-contained HTML/CSS
// fragment (course/assets/widgets/<Widget-File>) into the slot. The fragment
// is the PCNA eManual interactive-figure pattern — hidden radio inputs, label
// buttons, an inline SVG, and CSS sibling selectors + @keyframes that animate
// it. No JavaScript is required by the fragment itself; component.js only
// adds player gating (which radios were viewed) and the narration lock.

const fs = require('fs');
const path = require('path');

function stripTags(s) { return String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(); }

function parseRadios(html) {
  const radios = [];
  const re = /<input\b([^>]*)>/gi;
  let m;
  while ((m = re.exec(html))) {
    const attrs = m[1];
    if (!/type\s*=\s*"radio"/i.test(attrs)) continue;
    const id = (attrs.match(/\bid\s*=\s*"([^"]+)"/i) || [])[1];
    if (!id) continue;
    const name = (attrs.match(/\bname\s*=\s*"([^"]+)"/i) || [])[1] || '';
    const checked = /\bchecked\b/i.test(attrs);
    const lab = html.match(new RegExp('<label\\b[^>]*\\bfor\\s*=\\s*"' + id + '"[^>]*>([\\s\\S]*?)</label>', 'i'));
    radios.push({ id, name, checked, label: lab ? stripTags(lab[1]) : '' });
  }
  return radios;
}

function build(fields, ctx) {
  const file = fields['Widget-File'];
  if (!file) throw new Error('inline-widget: Widget-File is required');
  const fragPath = path.resolve('course', 'assets', 'widgets', file);
  if (!fs.existsSync(fragPath)) throw new Error(`inline-widget: fragment not found: course/assets/widgets/${file}`);

  let frag = fs.readFileSync(fragPath, 'utf8');
  frag = frag.replace(/<\?xml[^>]*\?>/g, '');                       // XML PIs are bogus comments in HTML
  frag = frag.replace(/<figcaption\b[\s\S]*?<\/figcaption>/gi, ''); // the slide header carries the caption

  const radios = parseRadios(frag);
  const gate = fields['Gate-Options']
    ? String(fields['Gate-Options']).split(',').map(s => s.trim()).filter(Boolean)
    : radios.filter(r => r.label).map(r => r.id);

  const optionLabels = {};
  String(fields['Option-Labels'] || '').split(',').map(x => x.trim()).filter(Boolean).forEach((pair) => {
    const [id, label] = pair.split('=').map(x => x.trim());
    if (id && label) optionLabels[id] = label;
  });
  const badOpt = Object.keys(optionLabels).filter(id => !radios.some(r => r.id === id));
  if (badOpt.length) throw new Error(`inline-widget: Option-Labels id(s) not in ${file}: ${badOpt.join(', ')}`);

  const unknown = gate.filter(id => !radios.some(r => r.id === id));
  if (unknown.length) throw new Error(`inline-widget: Gate-Options id(s) not in ${file}: ${unknown.join(', ')}`);

  const html =
`    <div class="cmp-widget is-widget-locked" data-cmp="inline-widget" data-widget-file="${file.replace(/"/g, '')}">
${frag}
    </div>`;

  return { html, data: { gate, radios, optionLabels, slideId: ctx && ctx.slideId } };
}

module.exports = { build };
