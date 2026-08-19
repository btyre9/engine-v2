'use strict';

// Node-side builder for the "stepper" component. Field convention mirrors
// buildStepsHtml()/buildStepNavHtml() in engine/scripts/generate-slides.js
// (Step-Title-1..15 / Step-Body-N, pipe "|" separated bullets), just called
// with slot-scoped fields instead of the whole slide.

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildSteps(fields) {
  const steps = [];
  for (let i = 1; i <= 15; i++) {
    const title = fields[`Step-Title-${i}`];
    if (!title) break;
    const bodyRaw = fields[`Step-Body-${i}`] || '';
    const bullets = bodyRaw.split('|').map((s) => s.trim()).filter(Boolean);
    steps.push({ n: i, id: `step-${i}`, title: String(title).trim(), bullets });
  }
  return steps;
}

// (fields, ctx) -> { html, data }
function build(fields) {
  const steps = buildSteps(fields);

  const dots = steps.map((s) =>
    `        <button type="button" class="stp-dot" data-step="${s.n}" aria-label="Step ${s.n}: ${escHtml(s.title)}">` +
    `<span class="stp-dot-num">${s.n}</span></button>`
  ).join('\n');

  const html =
`    <div class="cmp-stepper" data-cmp="stepper">
      <div class="stp-rail" id="stp-rail" role="tablist" aria-label="Steps">
${dots}
      </div>
      <div class="stp-panel" id="stp-panel">
        <div class="stp-panel-head">
          <span class="stp-panel-num" id="stp-panel-num"></span>
          <h3 class="stp-panel-title" id="stp-panel-title"></h3>
        </div>
        <ul class="stp-bullet-list" id="stp-bullet-list"></ul>
        <div class="stp-nav">
          <button type="button" class="stp-nav-btn" id="stp-prev-btn">&larr; Previous step</button>
          <button type="button" class="stp-nav-btn" id="stp-next-btn">Next step &rarr;</button>
        </div>
      </div>
    </div>`;

  return { html, data: { steps } };
}

module.exports = { build };
