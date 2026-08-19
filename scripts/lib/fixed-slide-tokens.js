'use strict';

// Small, scoped port of the relevant parts of engine/scripts/generate-slides.js's
// buildTokens() — only what hero-title, learning-objectives, knowledge-check,
// final-quiz, and quiz-score actually reference. These 5 templates are copied
// byte-for-byte into scripts/fixed-slides/ from the original engine; this file
// exists purely to keep producing the same token values for them, without
// pulling in the other ~1600 lines of the original generator that serve the
// 17 other (now-retired-in-engine-v2) templates.

const fs = require('fs');
const path = require('path');

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function escAttr(str) {
  return String(str || '').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Plain image resolution — no image-catalog auto-pick (engine-v2 doesn't have
// that system; matches the scoping decision already made for the Layout-ID path).
function resolveImagePath(slide) {
  const imageFile = slide['Image-File'];
  if (!imageFile) return '';
  return `../assets/images/${imageFile}`;
}

// ---- learning-objectives -----------------------------------------------

function collectObjectives(slide) {
  const items = [];
  for (let i = 1; i <= 10; i++) {
    const text = slide[`Objective-${i}`];
    if (!text) break;
    items.push({ n: i, text });
  }
  return items;
}
function objectiveElementId(slideId, n) {
  return `obj-${slideId}-${String(n).padStart(2, '0')}`;
}
function buildLearningObjectivesHtml(slide, slideId) {
  const items = collectObjectives(slide);
  if (!items.length) return '        <!-- No Objective-N fields found in storyboard for this slide. -->';
  return items.map(({ n, text }) => {
    const id = objectiveElementId(slideId, n);
    const num = String(n).padStart(2, '0');
    return (
      `        <div class="obj-row" id="${id}" data-text="${escAttr(text)}"\n` +
      `          style="display: flex; align-items: flex-start; gap: 20px; color: white;">\n` +
      `          <span class="obj-num" style="flex-shrink: 0; width: 40px; height: 40px; display: flex; align-items: center; justify-content: center; border-radius: 50%; border: 2px solid #D5001C; font-size: 18px; font-weight: 700; color: #D5001C;">${num}</span>\n` +
      `          <span class="obj-type" style="font-size: 22px; line-height: 32px; font-weight: 400;"><span class="obj-body"></span><span class="kt-caret is-hidden" aria-hidden="true"></span></span>\n` +
      `        </div>`
    );
  }).join('\n');
}
function buildObjectivesIdsJs(slide, slideId) {
  const items = collectObjectives(slide);
  if (!items.length) return '[]';
  return '[' + items.map(({ n }) => `'${objectiveElementId(slideId, n)}'`).join(', ') + ']';
}
function buildVoCueTimesJs(slide) {
  const items = collectObjectives(slide);
  if (!items.length) return '[]';
  const values = items.map(({ n }) => {
    const raw = slide[`VO-Cue-${n}`];
    if (raw === undefined || raw === '' || raw === 'null') return 'Infinity';
    const num = parseFloat(raw);
    return Number.isFinite(num) ? num.toFixed(2) : 'Infinity';
  });
  return '[' + values.join(', ') + ']';
}

// ---- knowledge-check / final-quiz choices --------------------------------

function buildKCChoicesHtml(slide) {
  const letters = ['A', 'B', 'C', 'D'];
  const correctIdx = (parseInt(slide['Correct-Answer'], 10) || 1) - 1;
  const items = [];
  for (let i = 0; i < 4; i++) {
    const text = slide[`Choice-${i + 1}`] || `Choice ${i + 1}`;
    const correct = i === correctIdx ? ' data-correct="true"' : '';
    items.push(
      `      <div class="option-row"${correct} data-value="${letters[i]}" role="radio" aria-checked="false" tabindex="0">\n` +
      `        <div class="option-row__letter">${letters[i]}</div>\n` +
      `        <span class="option-row__text">${escHtml(text)}</span>\n` +
      `      </div>`
    );
  }
  return items.join('\n');
}
function buildFQChoicesHtml(slide) {
  const letters = ['A', 'B', 'C', 'D'];
  const items = [];
  for (let i = 1; i <= 4; i++) {
    const text = slide[`Choice-${i}`] || `Choice ${i}`;
    items.push(
      `      <div class="fq-choice" data-choice="${i}" role="button" tabindex="0">\n` +
      `        <span class="fq-choice-letter">${letters[i - 1]}</span>\n` +
      `        <span class="fq-choice-text">${escHtml(text)}</span>\n` +
      `      </div>`
    );
  }
  return items.join('\n');
}

// ---- final-quiz question numbering + random background photo ------------

function fqQuestionNumber(allSlides, currentSlideId) {
  let count = 0;
  for (const s of allSlides) {
    if (s['Template-ID'] !== 'final-quiz') continue;
    count++;
    if (s['Slide-ID'] === currentSlideId) break;
  }
  return count;
}

// Shuffled, no-adjacent-repeat picker over course/assets/images/FQ-images.
function makeFqBgPicker() {
  const fqImagesDir = path.resolve('course', 'assets', 'images', 'FQ-images');
  const isImg = (f) => /\.(jpe?g|png|webp)$/i.test(f);
  const files = fs.existsSync(fqImagesDir) ? fs.readdirSync(fqImagesDir).filter(isImg) : [];
  let pool = [];
  let last = null;
  return function next() {
    if (!files.length) return '';
    if (!pool.length) {
      pool = files.slice();
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      if (pool.length > 1 && pool[0] === last) pool.push(pool.shift());
    }
    last = pool.shift();
    return last;
  };
}

// ---- top-level: build the token map for one Template-ID slide ------------

function buildFixedSlideTokens(slide, allSlides, fqBgPicker) {
  const slideId = slide['Slide-ID'];
  const templateId = slide['Template-ID'];
  const slideTitle = slide['Slide-Title'] || slideId;
  const onScreen = slide['On-Screen-Text'] || slideTitle;

  const tokens = {
    SLIDE_ID: slideId,
    SLIDE_TITLE: escHtml(slideTitle),
    IMAGE_PATH: resolveImagePath(slide),
    IMG_POS: String(slide['Image-Position'] || 'center').replace(/[";{}<>]/g, '').trim(),
    IMG_SCALE: String(slide['Image-Scale'] || '1').replace(/[^0-9.]/g, '') || '1',
    HERO_SUBTITLE: escHtml(slide['Hero-Subtitle'] || slide['Caption-Text'] || ''),
    INTRO_TEXT: escHtml(slide['Intro-Text'] || onScreen),
    OBJECTIVES_HTML: buildLearningObjectivesHtml(slide, slideId),
    OBJECTIVES_IDS_JS: buildObjectivesIdsJs(slide, slideId),
    VO_CUE_TIMES_JS: buildVoCueTimesJs(slide),
    QUESTION_TEXT: escHtml(slide['Question'] || ''),
    CORRECT_ANSWER: String(parseInt(slide['Correct-Answer'], 10) || 1),
    REVIEW_SLIDE: slide['Review-Slide'] || '',
  };

  if (templateId === 'knowledge-check') {
    tokens.CHOICES_HTML = buildKCChoicesHtml(slide);
  } else if (templateId === 'final-quiz') {
    tokens.CHOICES_HTML = buildFQChoicesHtml(slide);
    tokens.QUESTION_NUMBER = String(fqQuestionNumber(allSlides, slideId));
    const bg = fqBgPicker ? fqBgPicker() : '';
    tokens.FQ_BG_IMAGE = bg ? `../assets/images/FQ-images/${bg}` : '';
  }

  return tokens;
}

module.exports = { buildFixedSlideTokens, makeFqBgPicker, escHtml, escAttr };
