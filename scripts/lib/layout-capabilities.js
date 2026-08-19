'use strict';

// One entry per of the 8 new layouts — for the dashboard's Adjust-Image tool
// and any future guardrail validation. Direct analog of the old engine's
// scripts/lib/template-capabilities.js, scoped to what engine-v2 needs today
// (image aspect ratio + position; the old file's card/tile per-item slot
// concept doesn't apply here since every layout has exactly one image region).
//
// The 5 fixed slide types (hero-title, learning-objectives, knowledge-check,
// final-quiz, quiz-score) are intentionally NOT listed here — they're ported
// as-is and use Template-ID, not Layout-ID; their image behavior is whatever
// the original engine/scripts/templates/*.html already does.

const LAYOUT_CAPABILITIES = {
  'split-media-right': { name: 'Split — Media Right', imageRatio: '3:4', imagePosition: 'right column' },
  'split-media-left': { name: 'Split — Media Left', imageRatio: '3:4', imagePosition: 'left column' },
  'banner-media-top': { name: 'Banner — Media Top', imageRatio: '16:9', imagePosition: 'top band' },
  'stage-media-bg': { name: 'Stage — Media Background', imageRatio: '16:9', imagePosition: 'full-bleed background' },
  'rail-media-right': { name: 'Rail — Media Right', imageRatio: '9:16', imagePosition: 'right rail' },
  'rail-media-left': { name: 'Rail — Media Left', imageRatio: '9:16', imagePosition: 'left rail' },
  'tile-media-square': { name: 'Tile — Media Square', imageRatio: '1:1', imagePosition: 'inset tile' },
  'frame-media-square': { name: 'Frame — Media Square', imageRatio: '1:1', imagePosition: 'centered frame' },
};

const FIXED_SLIDE_TYPES = {
  'hero-title': { name: 'Hero Title' },
  'learning-objectives': { name: 'Learning Objectives' },
  'knowledge-check': { name: 'Knowledge Check' },
  'final-quiz': { name: 'Final Quiz' },
  'quiz-score': { name: 'Quiz Score' },
};

function templateTakesSlideImage(layoutOrTemplateId) {
  return Object.prototype.hasOwnProperty.call(LAYOUT_CAPABILITIES, layoutOrTemplateId)
    || layoutOrTemplateId === 'hero-title'
    || layoutOrTemplateId === 'learning-objectives'
    || layoutOrTemplateId === 'knowledge-check'
    || layoutOrTemplateId === 'final-quiz';
}

module.exports = { LAYOUT_CAPABILITIES, FIXED_SLIDE_TYPES, templateTakesSlideImage };
