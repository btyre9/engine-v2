'use strict';

// Node-side builder for the "hotspot" component. Ported from
// engine/scripts/templates/hotspot.html's marker/popover markup and from
// buildHotspotMarkersHtml() / buildHotspotPopoversHtml() / parseHotspotPos()
// in engine/scripts/generate-slides.js, adapted to engine-v2's flat
// slot-field convention: a required Hotspot-Order field lists the Labels
// (engine-v2 has no separate Voiceover-CLICK trigger list to infer
// order/membership from).

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function escAttr(str) {
  return escHtml(str);
}

function labelToWords(label) {
  return String(label || '')
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim();
}

function parseHotspotOrder(raw) {
  return String(raw || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
}

// Accepts "30%,42%" or "30,42" or "30% , 42%" — returns { x: "30%", y: "42%", xNum: 30 }
function parseHotspotPos(posStr) {
  if (!posStr) return { x: '50%', y: '50%', xNum: 50 };
  const parts = String(posStr).split(',').map(s => s.trim());
  const x = parts[0] || '50%';
  const y = parts[1] || '50%';
  const xNum = parseFloat(String(x).replace('%', '')) || 50;
  return {
    x: /%$/.test(x) ? x : (x + '%'),
    y: /%$/.test(y) ? y : (y + '%'),
    xNum,
  };
}

const checkSvg =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="5 12 10 17 19 7"></polyline></svg>';

function buildMarkersHtml(labels, fields) {
  return labels.map((label, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    const words = labelToWords(label);
    const pos = parseHotspotPos(fields[`Item-${label}-Pos`]);
    return (
      `        <button class="hs-hotspot" type="button" data-hs="${escAttr(label)}" aria-label="${escAttr(words)} — open detail" style="--hs-x: ${pos.x}; --hs-y: ${pos.y};">\n` +
      `          <span class="hs-hotspot-dot">\n` +
      `            <span class="hs-hotspot-number">${num}</span>\n` +
      `            <span class="hs-hotspot-check" aria-hidden="true">${checkSvg}</span>\n` +
      `          </span>\n` +
      `        </button>`
    );
  }).join('\n');
}

function buildPopoversHtml(labels, fields) {
  return labels.map((label, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    const words = labelToWords(label);
    const pos = parseHotspotPos(fields[`Item-${label}-Pos`]);
    const bodyField = fields[`Item-${label}-Body`];
    const body = bodyField
      ? bodyField
      : `<p><!-- Body for ${escHtml(words)}: add Item-${escHtml(label)}-Body to the storyboard. --></p>`;
    const title = fields[`Item-${label}-Title`] || words;
    const eyebrow = fields[`Item-${label}-Eyebrow`] || '';
    const sideOverride = fields[`Item-${label}-Side`];
    const side = sideOverride ? sideOverride : (pos.xNum > 50 ? 'left' : 'right');
    const eyebrowMarkup = eyebrow
      ? `          <div class="hs-popover-eyebrow">${num} &middot; ${escHtml(eyebrow)}</div>\n`
      : `          <div class="hs-popover-eyebrow">${num}</div>\n`;
    return (
      `        <aside class="hs-popover" data-popover="${escAttr(label)}" data-side="${side}" role="dialog" aria-label="${escAttr(words)} — detail" style="--hs-x: ${pos.x}; --hs-y: ${pos.y};" hidden>\n` +
      `          <button class="hs-popover-close" type="button" aria-label="Close">\n` +
      `            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="6" y1="6" x2="18" y2="18"/><line x1="6" y1="18" x2="18" y2="6"/></svg>\n` +
      `          </button>\n` +
      eyebrowMarkup +
      `          <h2 class="hs-popover-title">${escHtml(title)}</h2>\n` +
      `          <div class="hs-popover-body">\n` +
      `            ${body}\n` +
      `          </div>\n` +
      `        </aside>`
    );
  }).join('\n');
}

function build(fields) {
  const labels = parseHotspotOrder(fields['Hotspot-Order']);
  const markersHtml = buildMarkersHtml(labels, fields);
  const popoversHtml = buildPopoversHtml(labels, fields);
  const imageFile = fields['Image-File'];
  const imageHtml = imageFile
    ? `      <img class="hs-bg" src="../assets/images/${escAttr(imageFile)}" alt="" onerror="this.style.display='none'">\n`
    : '';

  const html =
`    <div class="cmp-hotspot is-locked" data-cmp="hotspot" id="hs-stage">
${imageHtml}      <svg class="hs-lines" aria-hidden="true"><line id="hs-line"></line><circle id="hs-line-end" r="4"></circle></svg>
${markersHtml}
${popoversHtml}
    </div>`;

  return { html, data: { labels } };
}

module.exports = { build };
