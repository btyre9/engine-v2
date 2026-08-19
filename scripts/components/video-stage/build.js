'use strict';

// Node-side builder for the "video-stage" component. Ported from
// engine/scripts/templates/video-scenario.html + the buildVideoClipsJson /
// buildPauseQuestionsJson field convention in engine/scripts/generate-slides.js,
// simplified to a SINGLE clip (no dual A/B, no numbered Video-File-1..8
// multi-clip chain — engine-v2's video-stage handles one Video-File only).

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function escAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Pause-Question-1..8 / Pause-Choice-N-A..D / Pause-Correct-N /
// Pause-Feedback-Correct-N / Pause-Feedback-Incorrect-N / Pause-At-N.
// Direct port of buildPauseQuestionsJson()'s field-by-field convention, minus
// the audioCorrect/audioIncorrect clip paths (no authored feedback-audio
// field convention in engine-v2 yet — feedback is text-only here).
function buildPauseQuestions(fields) {
  const questions = [];
  for (let i = 1; i <= 8; i++) {
    const q = fields[`Pause-Question-${i}`];
    if (!q) break;
    const atRaw = fields[`Pause-At-${i}`];
    const at = atRaw !== undefined && atRaw !== '' ? Number(atRaw) : null;
    questions.push({
      n: i,
      id: `pause-${i}`,
      question: String(q),
      at: isFinite(at) ? at : null,
      choices: [
        fields[`Pause-Choice-${i}-A`] || '',
        fields[`Pause-Choice-${i}-B`] || '',
        fields[`Pause-Choice-${i}-C`] || '',
        fields[`Pause-Choice-${i}-D`] || '',
      ],
      correct: String(fields[`Pause-Correct-${i}`] || 'A').toUpperCase(),
      feedbackCorrect: fields[`Pause-Feedback-Correct-${i}`] || '',
      feedbackIncorrect: fields[`Pause-Feedback-Incorrect-${i}`] || '',
    });
  }
  return questions;
}

// (fields, ctx) -> { html, data }
function build(fields) {
  const videoFile = fields['Video-File'] ? String(fields['Video-File']).trim() : '';
  const captionFile = fields['Caption-File'] ? String(fields['Caption-File']).trim() : '';
  const videoSrc = videoFile ? `../assets/video/${videoFile}` : '';
  const questions = buildPauseQuestions(fields);

  const trackHtml = captionFile
    ? `<track kind="captions" srclang="en" label="English" src="../assets/video/${escAttr(captionFile)}" default>`
    : '';

  const html =
`    <div class="cmp-video-stage" data-cmp="video-stage">
      <div class="vs-area" id="vs-area">
        <video class="vs-video" id="vs-video" preload="metadata" playsinline>${trackHtml}</video>
        <div class="vs-placeholder" id="vs-placeholder">
          <div class="vs-placeholder-icon" aria-hidden="true">&#9654;</div>
          <div class="vs-placeholder-label">Video Coming Soon</div>
          <div class="vs-placeholder-filename" id="vs-placeholder-filename">${escHtml(videoFile || 'Video file not yet available')}</div>
        </div>
        <div class="vs-cta is-locked" id="vs-cta" role="button" tabindex="0" aria-label="Play video" aria-disabled="true">
          <span class="vs-cta-btn" aria-hidden="true"><span class="vs-cta-icon">&#9654;</span></span>
          <span class="vs-cta-label" id="vs-cta-label">Select play to begin</span>
        </div>
        <div class="vs-mc-overlay" id="vs-mc-overlay" role="dialog" aria-modal="true" aria-labelledby="vs-mc-title">
          <div class="vs-mc-card">
            <div class="vs-mc-header">
              <h3 class="vs-mc-title" id="vs-mc-title">Check Your Understanding</h3>
              <span class="vs-mc-counter" id="vs-mc-counter"></span>
            </div>
            <div class="vs-mc-body">
              <p class="vs-mc-question" id="vs-mc-question"></p>
              <div class="vs-mc-choices" id="vs-mc-choices" role="radiogroup" aria-label="Answer options"></div>
              <div class="vs-mc-feedback" id="vs-mc-feedback" aria-live="polite"></div>
            </div>
            <div class="vs-mc-footer">
              <button class="vs-mc-submit" id="vs-mc-submit" disabled aria-disabled="true">Submit Answer</button>
              <button class="vs-mc-continue" id="vs-mc-continue" style="display:none">
                <span>Continue</span>
                <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="m15.121 11.997-5.477-6.497-.769.642 4.94 5.858-4.94 5.858.768.642 5.476-6.494.006-.005v-.001z"/></svg>
              </button>
            </div>
          </div>
        </div>
      </div>
      <div class="vs-controls" id="vs-controls">
        <button class="vs-play-btn" id="vs-play-btn" aria-label="Play / Pause">&#9654;</button>
        <div class="vs-progress" id="vs-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
          <div class="vs-progress-fill" id="vs-progress-fill"></div>
        </div>
        <span class="vs-time" id="vs-time">0:00 / 0:00</span>
      </div>
    </div>`;

  return { html, data: { videoSrc, videoFile, questions } };
}

module.exports = { build };
