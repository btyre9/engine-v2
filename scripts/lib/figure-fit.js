'use strict';

// The figure-* layouts show a source figure WHOLE, at the largest size the
// 1920×920 canvas allows, and give whatever is left to the slot-1 component.
// Nothing is cropped and type never shrinks, so the only variable is how big
// the slot ends up — and that depends on the image's own aspect ratio.
//
// This module is the single place that arithmetic lives. compile.js uses it to
// write the figure box into the slide; lint-storyboard.js uses it to check the
// component against the slot the image leaves behind; layout-capabilities.js
// exposes it through `slotFor(dims)`. Keep the constants in step with the CSS
// in scripts/layouts/figure-*.html (padding, gaps, header block).

const CANVAS_W = 1920;
const CANVAS_H = 920;
const PAD_X = 100;                       // left/right padding on every layout
const INNER_W = CANVAS_W - 2 * PAD_X;    // 1720

// Side-by-side (figure-media-left / -right): 64 top, 56 bottom → 800 px tall
// figure column; header block (accent, title, instruction, gaps) ≈ 150 px
// above the slot in the text column.
const SIDE = { padTop: 64, padBottom: 56, gap: 48, header: 150, colMin: 360, colMax: 1032 };
// Stacked (figure-media-top / figure-full): 56 top, header ≈ 110, 24 gap under
// it, 48 bottom padding.
const STACK = { padTop: 56, header: 110, gapBelowHeader: 24, gapBelowFigure: 24, padBottom: 48, topBandMax: 340 };

const DEFAULT_RATIO = 4 / 3;             // used when the image cannot be read

function ratioOf(dims) {
  return dims && dims.w > 0 && dims.h > 0 ? dims.w / dims.h : DEFAULT_RATIO;
}

// figure-media-left / figure-media-right
//   fig: the image box (exact, no letterbox)   col: the figure column width
//   slot: what the component gets in the text column
function fitSide(dims) {
  const r = ratioOf(dims);
  const innerH = CANVAS_H - SIDE.padTop - SIDE.padBottom;               // 800
  const col = Math.round(Math.min(SIDE.colMax, Math.max(SIDE.colMin, r * innerH)));
  const figH = Math.round(Math.min(innerH, col / r));
  const figW = Math.round(Math.min(col, figH * r));
  return {
    fig: { w: figW, h: figH },
    col,
    slot: { w: INNER_W - SIDE.gap - col, h: innerH - SIDE.header },
  };
}

// figure-media-top: the figure is a band under the header, full width if it is
// wide enough, otherwise centred; the slot takes the rest of the height.
function fitTop(dims) {
  const r = ratioOf(dims);
  const figH = Math.round(Math.min(STACK.topBandMax, INNER_W / r));
  const figW = Math.round(Math.min(INNER_W, figH * r));
  const used = STACK.padTop + STACK.header + STACK.gapBelowHeader + figH + STACK.gapBelowFigure + STACK.padBottom;
  return { fig: { w: figW, h: figH }, slot: { w: INNER_W, h: CANVAS_H - used } };
}

// figure-full: the figure IS the slide (voice carries the explanation). No
// component slot.
function fitFull(dims) {
  const r = ratioOf(dims);
  const areaH = CANVAS_H - STACK.padTop - STACK.header - STACK.gapBelowHeader - STACK.padBottom;   // 682
  const figH = Math.round(Math.min(areaH, INNER_W / r));
  const figW = Math.round(Math.min(INNER_W, figH * r));
  return { fig: { w: figW, h: figH }, slot: null };
}

const FIT = {
  'figure-media-left': fitSide,
  'figure-media-right': fitSide,
  'figure-media-top': fitTop,
  'figure-full': fitFull,
};

function isFigureLayout(layoutId) {
  return Object.prototype.hasOwnProperty.call(FIT, String(layoutId || '').toLowerCase());
}

// → { fig:{w,h}, col?, slot:{w,h}|null } or null for a non-figure layout.
function figureFit(layoutId, dims) {
  const fn = FIT[String(layoutId || '').toLowerCase()];
  return fn ? fn(dims) : null;
}

module.exports = { figureFit, isFigureLayout, FIGURE_LAYOUTS: Object.keys(FIT), DEFAULT_RATIO };
