'use strict';

const { figureFit } = require('./figure-fit');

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

// slot: the measured box the slot-1 component receives at 1920×920 with a
// one-line title (scripts/check-overflow.js --measure). Components declare
// what they need in manifest.json `slot` and lint-storyboard compares the two
// (SHAPE / CAPACITY rules). Re-measure after changing a layout's CSS.
const LAYOUT_CAPABILITIES = {
  'split-media-right': { name: 'Split — Media Right', imageRatio: '3:4', imagePosition: 'right column', slot: { w: 911, h: 655 } },
  'split-media-left': { name: 'Split — Media Left', imageRatio: '3:4', imagePosition: 'left column', slot: { w: 911, h: 655 } },
  'banner-media-top': { name: 'Banner — Media Top', imageRatio: '16:9', imagePosition: 'top band', slot: { w: 1720, h: 460 } },
  'stage-media-bg': { name: 'Stage — Media Background', imageRatio: '16:9', imagePosition: 'full-bleed background', slot: { w: 1720, h: 659 } },
  'rail-media-right': { name: 'Rail — Media Right', imageRatio: '9:16', imagePosition: 'right rail', slot: { w: 1324, h: 643 } },
  'rail-media-left': { name: 'Rail — Media Left', imageRatio: '9:16', imagePosition: 'left rail', slot: { w: 1324, h: 643 } },
  'tile-media-square': { name: 'Tile — Media Square', imageRatio: '1:1', imagePosition: 'inset tile', slot: { w: 1212, h: 659 } },
  'frame-media-square': { name: 'Frame — Media Square', imageRatio: '1:1', imagePosition: 'centered frame', slot: { w: 1720, h: 347 } },
  // No image region: the slot-1 component is the visual (inline-widget
  // animations lifted from eManual HTML, full-stage boards). imageRatio null
  // tells lint IMG0 and the dashboard Adjust-Image tool to leave it alone.
  'canvas-full': { name: 'Canvas — Full Stage (no image)', imageRatio: null, imagePosition: 'none', takesImage: false, slot: { w: 1720, h: 679 } },
  // No image, reading-width column for text-shaped components (tabs, stepper,
  // accordion, text-panel) — canvas-full stretches those to 1720 px.
  'canvas-column': { name: 'Canvas — Column (no image)', imageRatio: null, imagePosition: 'none', takesImage: false, slot: { w: 1100, h: 679 } },
  // figure-* layouts: the source figure is shown WHOLE at the largest size the
  // canvas allows (object-fit: contain, no crop, no Image-Position/Scale). The
  // image's own aspect ratio therefore decides the slot box — `slot` below is
  // the 4:3 default; `slotFor(dims)` gives the real box for a given image
  // (lib/figure-fit.js; `opts.maxWidth` carries the slide's Figure-Width cap).
  // imageRatio 'native' tells the dashboard's
  // Adjust-Image tool there is nothing to reposition.
  'figure-media-right': { name: 'Figure — Media Right (whole image)', imageRatio: 'native', imagePosition: 'right column, sized to the image', fit: 'contain', slot: figureFit('figure-media-right', null).slot, slotFor: (d, o) => figureFit('figure-media-right', d, o).slot },
  'figure-media-left': { name: 'Figure — Media Left (whole image)', imageRatio: 'native', imagePosition: 'left column, sized to the image', fit: 'contain', slot: figureFit('figure-media-left', null).slot, slotFor: (d, o) => figureFit('figure-media-left', d, o).slot },
  'figure-media-top': { name: 'Figure — Media Top (whole image)', imageRatio: 'native', imagePosition: 'top band, sized to the image', fit: 'contain', slot: figureFit('figure-media-top', null).slot, slotFor: (d, o) => figureFit('figure-media-top', d, o).slot },
  'figure-full': { name: 'Figure — Full Stage (image only)', imageRatio: 'native', imagePosition: 'whole stage, sized to the image', fit: 'contain', slot: null, hasSlot: false, slotFor: () => null },
};

const FIXED_SLIDE_TYPES = {
  'hero-title': { name: 'Hero Title' },
  'learning-objectives': { name: 'Learning Objectives' },
  'knowledge-check': { name: 'Knowledge Check' },
  'final-quiz': { name: 'Final Quiz' },
  'quiz-score': { name: 'Quiz Score' },
};

function templateTakesSlideImage(layoutOrTemplateId) {
  return (Object.prototype.hasOwnProperty.call(LAYOUT_CAPABILITIES, layoutOrTemplateId)
      && LAYOUT_CAPABILITIES[layoutOrTemplateId].takesImage !== false)
    || layoutOrTemplateId === 'hero-title'
    || layoutOrTemplateId === 'learning-objectives'
    || layoutOrTemplateId === 'knowledge-check'
    || layoutOrTemplateId === 'final-quiz';
}

module.exports = { LAYOUT_CAPABILITIES, FIXED_SLIDE_TYPES, templateTakesSlideImage };
