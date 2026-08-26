# Porsche WBT — engine-v2

engine-v2 is the layout + component rewrite of the WBT slide engine. A slide is
authored as a **layout** plus a **component** in its slot, instead of as one
monolithic template:

```md
Layout-ID: split-media-right      # page furniture: title, image region, one slot
Slot-1-Component: accordion       # what goes in the slot
Slot-1-Item-Order: Listen, Confirm, Document
```

Start with **[LAYOUT-COMPONENT-REFERENCE.md](LAYOUT-COMPONENT-REFERENCE.md)** —
the 8 layouts, the 11 components, every field each one reads, and the component
contract for adding a twelfth.

## Clone

```bash
git clone -c core.longpaths=true https://github.com/btyre9/engine-v2.git
```

The `core.longpaths` flag is not optional on Windows. The vendored Open Sans
filenames under `course/assets/vendor/h5p-standalone/fonts/` exceed `MAX_PATH`,
and a plain `git clone` reports success while leaving the working tree
half-checked-out.

## What is different from `engine/`

| | `engine` (v1) | engine-v2 |
|---|---|---|
| Slide declaration | `Template-ID` — one of ~20 templates | `Layout-ID` + `Slot-N-Component` |
| Compiler | `scripts/generate-slides.js` | `scripts/compile.js` |
| Slide sources | `scripts/templates/*.html` | `scripts/layouts/*.html` + `scripts/components/*/` |
| Structural slides | templates | `scripts/fixed-slides/*.html`, still keyed by `Template-ID` |
| Player messaging | hand-written postMessage in each template | `course/assets/js/sandbox-api.js` |
| Authored interactives | — | H5P packages via the `h5p` component |

The five structural slide types — `hero-title`, `learning-objectives`,
`knowledge-check`, `final-quiz`, `quiz-score` — were ported unchanged and are
still selected with `Template-ID`. `runtime.js` and the player are unchanged:
engine-v2 changes how slides are *built*, not how they are *played*.

`generate-slides.js` and `scripts/templates/` still ship, so a v1 module keeps
compiling. A v2 module uses `npm run compile`.

## Pipeline

```bash
npm install
npm run lint-storyboard     # TYPE + SLOT + pacing checks — run this first
npm run compile             # storyboard/course.md → course/slides/
npm run start-player        # preview at :8080
npm run audit               # LAYOUT + COMPONENT + media + SCORM readiness
npm run package             # SCORM 1.2 zip
```

`npm run hub` launches the hub, which starts each module's
`scripts/dashboard-server.js` on its own port. The dashboard's Layout &
Component picker reads `/api/layouts` and `/api/components` straight off
`lib/layout-capabilities.js` and the component registry, so a component becomes
authorable in the dashboard the moment its `manifest.json` lands.

## Relationship to `engine`

**engine-v2 is a fork, not a successor.** Its initial commit was taken from
`engine` at `7a0db49` (2026-08-18) with no shared history, so nothing merges
automatically and every fix landing in `engine` has to be ported by hand.
Engine remains canonical for the shared `scripts/*.js` — on any conflict, take
engine's copy.

Ported so far: `bd1b23f` (VO-end handling, final-quiz scoring, SUMMARY clip
generation) and the `7d9b739` merge. Before starting work here, diff the shared
files against `engine` HEAD and port anything newer.

## Status

Working end to end: the compiler, all 8 layouts, all 11 components, the 5 fixed
slide types, the dashboard picker, lint, audit, and SCORM packaging.

Known limits:

- **One slot per layout.** `compile.js` reads `Slot-1` … `Slot-6`, but no layout
  declares a second `data-slot` yet. A `Slot-2-Component` is built and then
  dropped; lint and audit both flag it.
- **No default layout.** A slide that declares neither `Template-ID` nor
  `Layout-ID` is a hard compile error by design — the compiler will not guess.
- **No module has been migrated.** CC01–CC12 are all v1 storyboards. Re-authoring
  one is the next real test of this engine.
