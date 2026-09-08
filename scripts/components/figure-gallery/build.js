'use strict';

// Node-side builder for the "figure-gallery" component: a grid of 2–12 source
// figures (P29 Fig. 2-34 label close-ups, Fig. 2-36 the twelve PPE items).
// Every tile shows its figure whole; selecting one opens an in-slot viewer
// with the figure large, its caption, and previous/next. The grid is one row
// up to six items and two rows beyond that, so a tile is never smaller than
// ~270 px wide in a 1720 px slot.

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
  const labels = String(fields['Gallery-Order'] || '').split(',').map(s => s.trim()).filter(Boolean);
  if (labels.length < 2) throw new Error(`figure-gallery: Gallery-Order needs at least two labels (got "${fields['Gallery-Order'] || ''}")`);
  if (labels.length > 12) throw new Error(`figure-gallery: Gallery-Order lists ${labels.length} labels; the maximum is 12 — split the slide`);

  const items = labels.map((label, idx) => {
    const file = String(fields[`Gallery-Image-${label}`] || '').trim();
    if (!file) throw new Error(`figure-gallery: Gallery-Image-${label} is required`);
    const abs = path.resolve('course', 'assets', 'images', file);
    if (!fs.existsSync(abs)) console.warn(`  WARN   ${ctx && ctx.slideId ? ctx.slideId + ' — ' : ''}figure-gallery: ${file} not found in course/assets/images/`);
    return {
      label,
      num: String(idx + 1).padStart(2, '0'),
      title: fields[`Gallery-Title-${label}`] || labelToWords(label),
      body: fields[`Gallery-Body-${label}`] || '',
      src: `../assets/images/${file}`,
    };
  });

  const cols = items.length <= 6 ? items.length : Math.ceil(items.length / 2);
  const rows = items.length <= 6 ? 1 : 2;

  const tiles = items.map(it =>
    `        <button type="button" class="fg-tile" data-fg="${escHtml(it.label)}" aria-label="${escHtml(it.title)} — open">\n` +
    `          <span class="fg-thumb"><img class="fg-thumb-img" src="${escHtml(it.src)}" alt="" onerror="this.style.display='none'"></span>\n` +
    `          <span class="fg-tile-cap"><span class="fg-num">${it.num}</span><span class="fg-check" aria-hidden="true">${checkSvg}</span><span class="fg-tile-title">${escHtml(it.title)}</span></span>\n` +
    `        </button>`
  ).join('\n');

  const html =
`    <div class="cmp-figure-gallery is-locked" data-cmp="figure-gallery" style="--fg-cols: ${cols}; --fg-rows: ${rows};">
      <div class="fg-grid">
${tiles}
      </div>
      <div class="fg-viewer" role="dialog" aria-label="Figure viewer" hidden>
        <div class="fg-viewer-figure"><img class="fg-viewer-img" src="" alt=""></div>
        <div class="fg-viewer-side">
          <div class="fg-viewer-eyebrow" id="fg-viewer-eyebrow"></div>
          <h2 class="fg-viewer-title" id="fg-viewer-title"></h2>
          <div class="fg-viewer-body" id="fg-viewer-body"></div>
          <div class="fg-viewer-nav">
            <button type="button" class="fg-nav-btn" data-fg-nav="prev">&larr; Previous</button>
            <button type="button" class="fg-nav-btn" data-fg-nav="next">Next &rarr;</button>
            <button type="button" class="fg-nav-btn fg-nav-close" data-fg-nav="close">Back to all</button>
          </div>
        </div>
      </div>
    </div>`;

  return { html, data: { labels, items } };
}

module.exports = { build };
