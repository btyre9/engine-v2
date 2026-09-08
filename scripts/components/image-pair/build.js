'use strict';

// Node-side builder for the "image-pair" component: two source figures side
// by side for comparison (P29 Fig. 2-28 400 V kit vs 800 V kit, Fig. 2-32 the
// two glove checks, Fig. 2-5 HVT/EIP). Each panel shows its figure WHOLE
// (object-fit: contain) with a caption underneath; the learner selects a
// panel to hear its clip. Flat slot-field convention: Pair-Order lists the two
// labels, everything else is Pair-<Field>-<Label>.

const fs = require('fs');
const path = require('path');

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function labelToWords(label) {
  return String(label || '').replace(/[_-]+/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').trim();
}

const checkSvg =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="5 12 10 17 19 7"></polyline></svg>';

function build(fields, ctx) {
  const labels = String(fields['Pair-Order'] || '').split(',').map(s => s.trim()).filter(Boolean);
  if (labels.length !== 2) throw new Error(`image-pair: Pair-Order must list exactly two labels (got ${labels.length}: "${fields['Pair-Order'] || ''}")`);

  const panels = labels.map((label, idx) => {
    const file = String(fields[`Pair-Image-${label}`] || '').trim();
    if (!file) throw new Error(`image-pair: Pair-Image-${label} is required`);
    const abs = path.resolve('course', 'assets', 'images', file);
    if (!fs.existsSync(abs)) console.warn(`  WARN   ${ctx && ctx.slideId ? ctx.slideId + ' — ' : ''}image-pair: ${file} not found in course/assets/images/`);
    const num = String(idx + 1).padStart(2, '0');
    const title = fields[`Pair-Title-${label}`] || labelToWords(label);
    const body = fields[`Pair-Body-${label}`] || '';
    return (
      `      <article class="ip-panel" data-ip="${escHtml(label)}" role="button" tabindex="0" aria-label="${escHtml(title)} — select to hear about it" aria-pressed="false">\n` +
      `        <div class="ip-figure"><img class="ip-img" src="../assets/images/${escHtml(file)}" alt="${escHtml(title)}" onerror="this.style.display='none'"></div>\n` +
      `        <div class="ip-caption">\n` +
      `          <div class="ip-eyebrow"><span class="ip-num">${num}</span><span class="ip-check" aria-hidden="true">${checkSvg}</span></div>\n` +
      `          <h2 class="ip-title">${escHtml(title)}</h2>\n` +
      (body ? `          <div class="ip-body">${body}</div>\n` : '') +
      `        </div>\n` +
      `      </article>`
    );
  });

  const html =
`    <div class="cmp-image-pair is-locked" data-cmp="image-pair">
      <div class="ip-row">
${panels[0]}
      <div class="ip-divider" aria-hidden="true">vs</div>
${panels[1]}
      </div>
    </div>`;

  return { html, data: { labels } };
}

module.exports = { build };
