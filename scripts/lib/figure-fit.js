'use strict';

// The figure-* layouts show a source figure WHOLE, at the largest size the
// 1920×920 canvas allows, and give whatever is left to the slot-1 component.
// Nothing is cropped and type never shrinks, so the only variable is how big
// the slot ends up — and that depends on the image's own aspect ratio.
//
// Two bounds keep "largest size" honest:
//   - the figure is never shown larger than its own pixels (upscaling a
//     600 px sign to 1032 px is blur, not legibility);
//   - the author may cap the shown width with `Figure-Width: <px>` for icons,
//     symbols and small signs that would otherwise dominate the slide. The
//     component then gets the width the smaller figure leaves.
//
// This module is the single place that arithmetic lives. compile.js uses it to
// write the figure box into the slide; lint-storyboard.js uses it to check the
// component against the slot the image leaves behind; layout-capabilities.js
// exposes it through `slotFor(dims, opts)`. Keep the constants in step with the
// CSS in scripts/layouts/figure-*.html (padding, gaps, header block).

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

// The widest the figure may be shown: its own pixel width, further limited by
// an author cap. Infinity when the image could not be read (no cap possible).
function maxShownWidth(dims, opts) {
  let w = dims && dims.w > 0 ? dims.w : Infinity;
  const cap = opts && Number(opts.maxWidth);
  if (cap > 0) w = Math.min(w, cap);
  return w;
}

// Shrink a fitted box so it is no wider than `natW`, keeping the ratio.
function capBox(fig, r, natW) {
  if (fig.w <= natW) return fig;
  const w = Math.round(natW);
  return { w, h: Math.round(w / r) };
}

// figure-media-left / figure-media-right
//   fig: the image box (exact, no letterbox)   col: the figure column width
//   slot: what the component gets in the text column
function fitSide(dims, opts) {
  const r = ratioOf(dims);
  const innerH = CANVAS_H - SIDE.padTop - SIDE.padBottom;               // 800
  let col = Math.round(Math.min(SIDE.colMax, Math.max(SIDE.colMin, r * innerH)));
  const figH = Math.round(Math.min(innerH, col / r));
  const figW = Math.round(Math.min(col, figH * r));
  const fig = capBox({ w: figW, h: figH }, r, maxShownWidth(dims, opts));
  if (fig.w < col) col = Math.max(SIDE.colMin, fig.w);   // a smaller figure gives its width back
  return {
    fig,
    col,
    slot: { w: INNER_W - SIDE.gap - col, h: innerH - SIDE.header },
  };
}

// figure-media-top: the figure is a band under the header, full width if it is
// wide enough, otherwise centred; the slot takes the rest of the height.
function fitTop(dims, opts) {
  const r = ratioOf(dims);
  const figH = Math.round(Math.min(STACK.topBandMax, INNER_W / r));
  const figW = Math.round(Math.min(INNER_W, figH * r));
  const fig = capBox({ w: figW, h: figH }, r, maxShownWidth(dims, opts));
  const used = STACK.padTop + STACK.header + STACK.gapBelowHeader + fig.h + STACK.gapBelowFigure + STACK.padBottom;
  return { fig, slot: { w: INNER_W, h: CANVAS_H - used } };
}

// figure-full: the figure IS the slide (voice carries the explanation). No
// component slot.
function fitFull(dims, opts) {
  const r = ratioOf(dims);
  const areaH = CANVAS_H - STACK.padTop - STACK.header - STACK.gapBelowHeader - STACK.padBottom;   // 682
  const figH = Math.round(Math.min(areaH, INNER_W / r));
  const figW = Math.round(Math.min(INNER_W, figH * r));
  return { fig: capBox({ w: figW, h: figH }, r, maxShownWidth(dims, opts)), slot: null };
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
//   opts.maxWidth — the slide's `Figure-Width` cap in px (optional).
function figureFit(layoutId, dims, opts) {
  const fn = FIT[String(layoutId || '').toLowerCase()];
  return fn ? fn(dims, opts || {}) : null;
}

// Parse the storyboard's `Figure-Width` field → { maxWidth } or {}.
function figureOpts(fields) {
  const n = parseInt(String((fields && fields['Figure-Width']) || '').replace(/[^0-9]/g, ''), 10);
  return n > 0 ? { maxWidth: n } : {};
}

module.exports = { figureFit, figureOpts, isFigureLayout, FIGURE_LAYOUTS: Object.keys(FIT), DEFAULT_RATIO };
