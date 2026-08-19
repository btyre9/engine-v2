'use strict';

// Node-side builder for the "cards" component. Ported from card-explore.html's
// tile markup (engine/scripts/templates/card-explore.html) and
// buildCardsHtml() in engine/scripts/generate-slides.js, adapted to
// engine-v2's flat slot-field convention: a required Card-Order field lists
// the Labels (engine-v2 has no separate Voiceover-CLICK trigger list to infer
// order/membership from).

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function escAttr(str) {
  return escHtml(str);
}

// Turns a bare Label like "OffRoadPackage" or "off-road" into readable
// fallback text — same purpose as generate-slides.js's camelToWords(),
// reimplemented locally so build.js stays dependency-free.
function labelToWords(label) {
  return String(label || '')
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim();
}

function parseCardOrder(raw) {
  return String(raw || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
}

const NUMS = ['01', '02', '03', '04', '05', '06'];

function build(fields) {
  const labels = parseCardOrder(fields['Card-Order']);

  const tilesHtml = labels.map((label, idx) => {
    const num = NUMS[idx] || String(idx + 1).padStart(2, '0');
    const title = fields[`Card-Title-${label}`] || labelToWords(label);
    const sig = String(fields[`Card-Sig-${label}`] || labelToWords(label)).trim();
    const bulletsRaw = String(fields[`Card-Bullets-${label}`] || '')
      .split('|')
      .map(s => s.trim())
      .filter(Boolean);
    const bulletsHtml = bulletsRaw.map(b => `            <li>${escHtml(b)}</li>`).join('\n');
    const imageFile = fields[`Card-Image-${label}`];
    const imageHtml = imageFile
      ? `        <img class="cc-tile-poster" src="../assets/images/${escAttr(imageFile)}" alt="" aria-hidden="true" onerror="this.style.display='none'">\n`
      : '';

    return (
      `      <article class="cc-tile" data-card="${escAttr(label)}" id="cc-card-${escAttr(label)}" role="button" tabindex="0" aria-label="Explore ${escAttr(title)}" aria-expanded="false">\n` +
      imageHtml +
      `        <div class="cc-tile-dim" aria-hidden="true"></div>\n` +
      `        <div class="cc-tile-signature">\n` +
      `          <span class="cc-tile-signature__mark">${num} &middot; ${escHtml(sig)}</span>\n` +
      `          <span class="cc-tile-signature__divider" aria-hidden="true"></span>\n` +
      `        </div>\n` +
      `        <div class="cc-tile-content">\n` +
      `          <h2 class="cc-tile-title">${escHtml(title)}</h2>\n` +
      (bulletsHtml
        ? `          <ul class="cc-tile-bullets">\n${bulletsHtml}\n          </ul>\n`
        : '') +
      `          <div class="cc-tile-cta-row">\n` +
      `            <span class="cc-tile-cta">Explore</span>\n` +
      `            <span class="cc-tile-cta__arrow" aria-hidden="true">&rarr;</span>\n` +
      `          </div>\n` +
      `        </div>\n` +
      `      </article>`
    );
  }).join('\n');

  const html =
`    <div class="cmp-cards" data-cmp="cards">
      <div class="cc-tile-row" id="cc-tile-row">
${tilesHtml}
      </div>
    </div>`;

  return { html, data: { labels } };
}

module.exports = { build };
