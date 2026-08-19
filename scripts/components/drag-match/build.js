'use strict';

// Node-side builder for the "drag-match" component. Direct port of
// buildMatchData() from engine/scripts/generate-slides.js — same storyboard
// field convention (Match-1..12, "item | target", or split Match-N-Item /
// Match-N-Target for back-compat), just called with slot-scoped fields
// instead of the whole slide.
function buildMatchData(fields) {
  const pairs = [];
  for (let i = 1; i <= 12; i++) {
    const raw = fields[`Match-${i}`];
    let item, target;
    if (raw) {
      const parts = String(raw).split('|').map(s => s.trim());
      item = parts[0] || '';
      target = parts.slice(1).join(' | ').trim();
    } else {
      item = String(fields[`Match-${i}-Item`] || '').trim();
      target = String(fields[`Match-${i}-Target`] || '').trim();
    }
    if (!item && !target) break;
    if (!item || !target) continue;
    pairs.push({ id: `m${i}`, item, target });
  }
  return pairs;
}

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// (fields, ctx) -> { html, data }
// `fields` are already de-prefixed of the "Slot-N-" the storyboard used.
// `html` is a static shell the compiler places inside the slot div;
// component.js's mount() builds the actual pool/target rows from `data` at
// runtime (matches how drag-match.html always worked — items shuffle client-side).
function build(fields) {
  const pairs = buildMatchData(fields);
  const colLeft = fields['Match-Col-Left'] || 'Term';
  const colRight = fields['Match-Col-Right'] || 'Match';

  const html =
`    <div class="cmp-drag-match" data-cmp="drag-match">
      <div class="dm-zone is-locked" id="dm-zone">
        <div class="dm-items-col">
          <p class="dm-col-label">${escHtml(colLeft)}</p>
          <div class="dm-items-pool" id="dm-items-pool" role="list" aria-label="Terms to match"></div>
        </div>
        <div class="dm-divider" aria-hidden="true"></div>
        <div class="dm-targets-col">
          <p class="dm-col-label">${escHtml(colRight)}</p>
          <div class="dm-targets-list" id="dm-targets-list" role="list" aria-label="Drop targets"></div>
        </div>
      </div>
      <div class="dm-footer">
        <div class="dm-progress-track">
          <div class="dm-progress-fill" id="dm-progress-fill"></div>
        </div>
        <span class="dm-progress-label" id="dm-progress-label">0 of ${pairs.length} matched</span>
      </div>
    </div>`;

  return { html, data: { pairs } };
}

module.exports = { build };
