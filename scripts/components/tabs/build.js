'use strict';

// Node-side builder for the "tabs" component. Shared Item-Order convention
// (see accordion/build.js and carousel/build.js for the identical siblings):
// a comma-separated Item-Order field lists Labels in display order; each
// Label reads Item-Title-<Label> (optional, falls back to space-cased Label)
// and Item-Body-<Label> (required, raw trusted HTML).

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
// `html` is a static shell; component.js's mount() builds the tab bar and
// panels from `data` at runtime (matches drag-match's pool/target pattern).
function build(fields) {
  const items = parseItems(fields);

  const html =
`    <div class="cmp-tabs" data-cmp="tabs">
      <div class="tb-tabs is-locked" id="tb-tabs" role="tablist"></div>
      <div class="tb-stage" id="tb-stage"></div>
    </div>`;

  return { html, data: { items } };
}

module.exports = { build };
