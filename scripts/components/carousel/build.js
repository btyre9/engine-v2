'use strict';

// Node-side builder for the "carousel" component. Same Item-Order
// convention as tabs/build.js and accordion/build.js.

function camelToWords(str) {
  return String(str).replace(/([a-z])([A-Z])/g, '$1 $2').trim();
}

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function parseItems(fields) {
  const order = String(fields['Item-Order'] || '').split(',').map((s) => s.trim()).filter(Boolean);
  return order.map((label) => ({
    id: label,
    title: escHtml(fields[`Item-Title-${label}`] || camelToWords(label)),
    body: String(fields[`Item-Body-${label}`] || ''),
  }));
}

// (fields, ctx) -> { html, data }
// Static shell; component.js's mount() builds the card track + dots from
// `data` at runtime.
function build(fields) {
  const items = parseItems(fields);

  const html =
`    <div class="cmp-carousel" data-cmp="carousel">
      <div class="cr-row">
        <button type="button" class="cr-arrow cr-arrow-prev" id="cr-prev" aria-label="Previous card">
          <svg viewBox="0 0 16 16" fill="none"><path d="M10 3L5 8L10 13" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <div class="cr-track" id="cr-track"></div>
        <button type="button" class="cr-arrow cr-arrow-next" id="cr-next" aria-label="Next card">
          <svg viewBox="0 0 16 16" fill="none"><path d="M6 3L11 8L6 13" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      </div>
      <div class="cr-dots" id="cr-dots"></div>
    </div>`;

  return { html, data: { items } };
}

module.exports = { build };
