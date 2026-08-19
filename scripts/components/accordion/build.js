'use strict';

// Node-side builder for the "accordion" component. Same Item-Order
// convention as tabs/build.js and carousel/build.js.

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
// Static shell; component.js's mount() builds the item list from `data`.
function build(fields) {
  const items = parseItems(fields);

  const html =
`    <div class="cmp-accordion" data-cmp="accordion">
      <div class="ac-list" id="ac-list" role="list"></div>
    </div>`;

  return { html, data: { items } };
}

module.exports = { build };
