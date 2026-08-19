'use strict';

// Node-side builder for the "multiple-choice" component. Renders the
// answer options only — every layout already renders On-Screen-Text as the
// slide's instruction/question line above this slot.
//
// Shuffle happens client-side in component.js (matches drag-match's
// pattern of shuffling at mount so a static HTML dump can't leak position
// bias); build.js just passes the raw choice/correct data through.

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildChoices(fields) {
  const choices = [];
  for (let i = 1; i <= 4; i++) {
    const text = fields[`Choice-${i}`];
    if (!text) continue;
    choices.push({ n: i, text: String(text).trim() });
  }
  return choices;
}

// (fields, ctx) -> { html, data }
function build(fields) {
  const choices = buildChoices(fields);
  const correctAnswer = parseInt(fields['Correct-Answer'], 10) || 1;

  const html =
`    <div class="cmp-multiple-choice" data-cmp="multiple-choice">
      <div class="mc-options" id="mc-options" role="radiogroup" aria-label="Answer options"></div>
      <div class="mc-footer">
        <span class="mc-feedback" id="mc-feedback" aria-live="polite"></span>
        <button type="button" class="mc-submit-btn" id="mc-submit-btn" disabled>Submit</button>
      </div>
    </div>`;

  return { html, data: { choices, correctAnswer } };
}

module.exports = { build };
