'use strict';

// Node-side builder for the "text-panel" component — rich body copy for any
// layout's flexible slot (e.g. split-media-right/-left's text column).
// Purely static output; no client-side behavior, no gating.

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Splits Body-Text on blank-line boundaries into paragraphs. A single
// newline *within* a chunk is treated as a soft line break (<br>) rather
// than starting a new paragraph — storyboard authors write multi-line
// sentences that should stay visually together.
function buildParagraphs(bodyText) {
  const raw = String(bodyText || '').trim();
  if (!raw) return [];
  return raw
    .split(/\n\s*\n/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => escHtml(chunk).replace(/\n/g, '<br>'));
}

function buildBullets(fields) {
  const items = [];
  for (let i = 1; i <= 10; i++) {
    const raw = fields[`Bullet-${i}`];
    if (!raw || !String(raw).trim()) break;
    items.push(String(raw).trim());
  }
  return items;
}

// (fields, ctx) -> { html, data }
function build(fields) {
  const paragraphs = buildParagraphs(fields['Body-Text']);
  const bullets = buildBullets(fields);
  const calloutText = fields['Callout-Text'];
  const calloutLabel = fields['Callout-Label'] || 'Key Point';

  const bodyHtml = paragraphs.map((p) => `      <p class="tp-body">${p}</p>`).join('\n');

  const bulletsHtml = bullets.length
    ? `      <ul class="tp-bullets">\n${bullets.map((b) => `        <li>${escHtml(b)}</li>`).join('\n')}\n      </ul>`
    : '';

  const calloutHtml = calloutText
    ? `      <div class="tp-callout">
        <strong class="tp-callout-label">${escHtml(calloutLabel)}</strong>
        <span class="tp-callout-text">${escHtml(calloutText)}</span>
      </div>`
    : '';

  const html =
`    <div class="cmp-text-panel" data-cmp="text-panel">
${[bodyHtml, bulletsHtml, calloutHtml].filter(Boolean).join('\n')}
    </div>`;

  return { html, data: {} };
}

module.exports = { build };
