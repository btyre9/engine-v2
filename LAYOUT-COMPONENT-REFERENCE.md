# Layout + Component Reference

**This is the authoring reference for engine-v2.** A slide is no longer one
monolithic template. It is a **layout** (the page furniture: title block, image
region, one content slot) plus a **component** dropped into that slot.

Every other authoring doc in this repo — `TEMPLATE-REFERENCE.md`,
`STORYBOARD-AUTHORING-KIT.md`, `storyboard/SLIDE-REFERENCE.md`,
`storyboard/STORYBOARD-FORMAT-v1.md` — describes the **v1** template system.
Their field rules, VO conventions, and image rules still apply; their list of
slide types does not.

---

## The two kinds of slide

Every slide declares **exactly one** of these. Declaring neither aborts the
compile; declaring both compiles the fixed type and silently discards the
layout and every slot on it.

**1. A fixed slide type — `Template-ID`.** Five slides are structural and were
ported from v1 unchanged. They take no slots.

| `Template-ID` | Purpose |
|---|---|
| `hero-title` | Module opener |
| `learning-objectives` | Objectives list |
| `knowledge-check` | Mid-module check |
| `final-quiz` | End-of-module quiz |
| `quiz-score` | Score / pass-fail screen |

**2. A layout slide — `Layout-ID` + `Slot-N-Component`.** Everything else.

---

## Layouts

Each layout owns a **mandatory image region** — it is page chrome, not a
choice. A layout slide with no `Image-File` ships with an empty media region,
so treat the ratio column as a requirement on the art you commission.

| `Layout-ID` | Name | Image ratio | Image position | Slots |
|---|---|---|---|---|
| `split-media-right` | Split — Media Right | 3:4 | right column | 1 |
| `split-media-left` | Split — Media Left | 3:4 | left column | 1 |
| `banner-media-top` | Banner — Media Top | 16:9 | top band | 1 |
| `stage-media-bg` | Stage — Media Background | 16:9 | full-bleed background | 1 |
| `rail-media-right` | Rail — Media Right | 9:16 | right rail | 1 |
| `rail-media-left` | Rail — Media Left | 9:16 | left rail | 1 |
| `tile-media-square` | Tile — Media Square | 1:1 | inset tile | 1 |
| `frame-media-square` | Frame — Media Square | 1:1 | centered frame | 1 |
| `canvas-full` | Canvas — Full Stage | none | no image region | 1 |
| `canvas-column` | Canvas — Column | none | no image region, 1100 px slot | 1 |
| `figure-media-right` | Figure — Media Right | native (whole image) | right column, sized to the image | 1 |
| `figure-media-left` | Figure — Media Left | native (whole image) | left column, sized to the image | 1 |
| `figure-media-top` | Figure — Media Top | native (whole image) | top band, sized to the image | 1 |
| `figure-full` | Figure — Full Stage | native (whole image) | whole stage | 0 |

`canvas-full` is the exception to the mandatory image region: it has none. The
component in slot 1 is the visual — use it for `inline-widget` animations, for
any board that needs the whole stage, and for **content with no image at all**
(a component that follows a `figure-full` slide, for instance). Lint's IMG0
check and the dashboard's Adjust-Image tool skip it (`takesImage: false` in
`lib/layout-capabilities.js`).

`canvas-column` is the same idea for **text-shaped components with no
figure** — tabs, stepper, accordion, text-panel — which look sparse and read
badly stretched to 1720 px. It holds the slot to a 1100 px reading column
under the header. Wide boards (cards, drag-match, inline-widget, video)
stay on `canvas-full`.

**Narrow slots.** Beside a landscape figure on `figure-media-left/right` the
component gets about 640 px. `accordion` and `tabs` accept that (manifest
`minWidth` 600; a container query tightens their padding under 720 px).
`hotspot` carries its own `Image-File` and sizes its stage to that image's
aspect ratio, as large as the slot allows, so the figure is whole and the
`X%,Y%` marker positions land on the image — put it on `canvas-full` or
`canvas-column`, not beside a second figure.

### Figure layouts — the image sets the size

The eight `*-media-*` layouts above were designed for commissioned photography:
a fixed-ratio region filled with `object-fit: cover`, so the art is cropped to
the region and `Image-Position` / `Image-Scale` choose the crop. That is wrong
for **source figures** — diagrams, labelled illustrations, screenshots and
photos lifted from eManual HTML — where every pixel is content. Put those on a
`figure-*` layout instead:

- The image is shown **whole** (`object-fit: contain`, never cropped, never
  repositioned; `Image-Position` and `Image-Scale` are ignored).
- Its box is the **largest size the canvas allows** for the image's own aspect
  ratio, computed from the file's pixel dimensions by `lib/figure-fit.js`
  (`compile.js` reads them with `lib/image-dims.js` and writes `--fig-w`,
  `--fig-h`, `--fig-col` onto the slide) — but **never larger than its own
  pixels**: a 800×534 sign is shown at 800×534, not stretched to the column.
- `Figure-Width: <px>` caps the shown width for icons, symbols and small signs
  that would otherwise dominate the slide (a 800 px pictogram beside five tabs
  → `Figure-Width: 480`). The component gets the width the smaller figure
  leaves. It only ever shrinks; it cannot upscale.
- The component gets **what is left**, and lint says whether that is enough.
  The slot box therefore varies per slide: a 4:3 figure beside the text leaves
  a 640 px column; a portrait figure leaves 900+ px.

| Layout | Figure box | Slot |
|---|---|---|
| `figure-media-right/left` | up to 1032 × 800, column 360–1032 px wide | 1720 − 48 − column, × ~650 |
| `figure-media-top` | up to 1720 wide × 340 tall, centred | 1720 × ~318 |
| `figure-full` | up to 1720 × 682 | none — voice explains the figure |

`npm run check-overflow` prints the figure's shown size against its pixels
(`figure 1200×819 shown 1032×704 (86%)`), so a legibility question has a
number. When lint's SHAPE rule says the leftover slot is too small for the
component you want, **split the slide** — `figure-full` for the figure, then
the component on its own `canvas-full` slide — rather than shrinking either.
Interactive eManual figures (CSS/SVG animations) are not images: they stay on
`canvas-full` + `inline-widget`, which already keeps the SVG stage at its
viewBox ratio.

**All layouts with a slot render exactly one slot today.** `compile.js` reads
`Slot-1-Component` through `Slot-6-Component`, so the pipeline is ready for
multi-slot layouts, but no layout has a second `data-slot` yet. Declaring
`Slot-2-Component` compiles without error and the component is dropped from the
slide — `npm run lint-storyboard` and `npm run audit` both flag it.

### Slide-level fields every layout reads

| Field | Meaning |
|---|---|
| `Slide-ID` | Output filename (`course/slides/<Slide-ID>.html`) and VO/caption stem |
| `Slide-Title` | The `<h1>` |
| `On-Screen-Text` | The instruction line under the title. Omit it and the line collapses |
| `Image-File` | Filename inside `course/assets/images/`. Required in practice — see above |
| `Image-Position` | `object-position` for the image region (default `center`). Ignored by `figure-*` layouts, which never crop |
| `Image-Scale` | Zoom multiplier for the image region (default `1`). Ignored by `figure-*` layouts |
| `Figure-Width` | `figure-*` layouts only. Caps the shown width of the figure in px (icons, symbols, small signs). Never upscales; the slot grows by what the figure gives back |
| `Voiceover-INTRO` | Entry narration. Its presence is what puts `audio_vo` in `course.data.json` |

---

## Components

`Slot-N-Component` names one of these. Every other field for that slot is
written `Slot-N-<Field>` — the compiler strips the `Slot-N-` prefix before
handing the fields to the component, so the field names below are what you
write *after* that prefix.

| Component | Name | Kind | Gating | Fields |
|---|---|---|---|---|
| `accordion` | Accordion | hand-rolled | none | 3 |
| `cards` | Explore Cards | hand-rolled | none | 5 |
| `carousel` | Carousel | hand-rolled | none | 3 |
| `drag-match` | Drag to Match | hand-rolled | checklist | 3 |
| `figure-gallery` | Figure Gallery | hand-rolled | checklist | 4 |
| `h5p` | H5P Content | h5p-wrapped | checklist | 1 |
| `hotspot` | Hotspot Markers | hand-rolled | checklist | 7 |
| `image-pair` | Figure Pair (compare) | hand-rolled | checklist | 4 |
| `inline-widget` | Inline Widget (HTML/CSS fragment) | hand-rolled | checklist | 2 |
| `multiple-choice` | Multiple Choice | hand-rolled | checklist | 2 |
| `stepper` | Stepper (Required Sequence) | hand-rolled | checklist | 2 |
| `tabs` | Tab Deck | hand-rolled | checklist | 3 |
| `text-panel` | Text Panel | hand-rolled | none | 4 |
| `video-stage` | Video Stage | hand-rolled | checklist | 8 |

**Gating** is what the component does to the player's Next button.
`checklist` components register their items with the player and hold Next until
the learner has worked through them; `none` components are
browse-at-your-own-pace and never block. `text-panel` is the only pure-reading
component — a slide carrying nothing but a `text-panel` counts as a *passive*
slide under COURSE-RULES.md's pacing rule, and the linter enforces that.

`<Label>` in a field name is an author-chosen token that ties a set of fields
to one item. Use the same label consistently — `Item-Order: Listen, Confirm`
pairs with `Item-Body-Listen` and `Item-Body-Confirm`. Labels are also how VO
clips attach (`Voiceover-CLICK-Listen`), so keep them short and stable.

---

## The slot contract (fit and legibility)

Any component must drop into any compatible layout and stay legible. Three
rules make that true:

1. **The slot is a box of known size.** Each layout's slot was measured at
   1920×920 with a one-line title and is recorded as `slot: { w, h }` in
   `lib/layout-capabilities.js` (`node scripts/check-overflow.js --measure`
   re-measures after a CSS change).

   | Layout | Slot box |
   |---|---|
   | `canvas-full` | 1720 × 679 |
   | `canvas-column` | 1100 × 679 |
   | `stage-media-bg` | 1720 × 659 |
   | `banner-media-top` | 1720 × 460 |
   | `frame-media-square` | 1720 × 347 |
   | `rail-media-left/right` | 1324 × 643 |
   | `tile-media-square` | 1212 × 659 |
   | `split-media-left/right` | 911 × 655 |
   | `figure-media-left/right` | 1720 − 48 − figure column, × 650 — **depends on the image** |
   | `figure-media-top` | 1720 × 318 (figure band ≤ 340 tall) — **depends on the image** |
   | `figure-full` | no slot |

   For the `figure-*` layouts the box is computed per slide from the image's
   pixel dimensions (`lib/figure-fit.js`, `slotFor(dims)` in
   `lib/layout-capabilities.js`); lint reads the same file `compile.js` does.

2. **Text size is fixed; content flexes.** Body copy uses the `md` token
   (about 21 px on the canvas), every label, badge, eyebrow and button is at
   least **16 px**. A component never shrinks its type to fit a narrow slot.
3. **The component declares what it needs.** `manifest.json` carries
   `slot: { minWidth, minHeight, itemHeight, reservedHeight, maxItems,
   maxTitleChars, maxItemChars, maxBullets, maxBulletChars }`.

`npm run lint-storyboard` compares 1 and 3 per slide: **SHAPE** flags a
component in a slot smaller than its minimum and lists the layouts that fit;
**CAPACITY** flags more items than the slot holds at fixed type size, and
titles, choices, match pairs or bullets over their character limits.

`npm run check-overflow` (or `npm run audit:render`) then measures the real
thing: it renders each compiled slide in headless Chrome and reports
**OVERFLOW** (content taller than its clipped box, or a box past the canvas)
and **TYPE** (visible text under 16 px). It measures the initial state and
then **opens every item** in the slot — accordion rows, tabs, stepper dots,
cards, hotspots, widget option labels — measuring again after each, so a
bullet list that only appears on click is checked where it can overflow; a
finding names the state it came from (`[after opening "Management"]`).
Content hidden by design (collapsed bodies at opacity 0) is skipped. Add
`--shots` to also save `review/shots/<id>.png` for eyeballing. Needs Chrome;
set `CHROME_PATH` if it is not in the default location.

## Per-item narration (modality principle)

Clark & Mayer's modality principle is a hard rule here: a graphic or an
explore item is explained by **voice**, and on-screen text is limited to short
labels. Every item in an explore component therefore carries its own clip,
written as a slide-level field:

| Component | Field per item | Clip file |
|---|---|---|
| `accordion`, `tabs`, `carousel` | `Voiceover-CLICK-<Label>` (or `Voiceover-TAB-<Label>`) | `<SlideID>-CLICK-<Label>.mp3` |
| `cards`, `hotspot`, `image-pair`, `figure-gallery` | `Voiceover-CLICK-<Label>` | `<SlideID>-CLICK-<Label>.mp3` |
| `stepper` | `Voiceover-STEP-<N>` | `<SlideID>-STEP-<N>.mp3` |
| `inline-widget` | `Slot-N-Option-Labels: id=Label, …` then `Voiceover-CLICK-<Label>` | `<SlideID>-CLICK-<Label>.mp3` |

`import-storyboard --md` and `generate-vo` already produce these clips.
`compile.js` resolves them into `data.audio` for every component on the slide.
Behaviour is the same everywhere: the component is locked until entry
narration ends, an item's clip plays the first time it is opened
(`api.playInteraction`, narration paused), every item must be opened before
Next unlocks, and the clip that completes the set holds Next until it finishes
(COURSE-RULES I7). Items already on screen at start (tab 1, step 1, carousel
card 1) count as visited and their clip plays when the entry narration ends.
`accordion`, `cards` and `carousel` gate Next only when at least one item has a
clip; with no clips they remain browse-only.

`npm run lint-storyboard` enforces it: **VO** flags any item without a clip,
**MODALITY** flags an item body over 280 characters of visible text. `npm run
audit` reports missing clip files and captions per item.

## Component field reference

### `accordion` — Accordion

kind: hand-rolled · gating: none

| Field (prefix with `Slot-N-`) | Meaning |
|---|---|
| `Item-Order` | Comma-separated Labels defining which accordion items exist and their order (e.g. 'One, Two, Three') |
| `Item-Title-<Label>` | Accordion header title (optional, defaults to the Label space-cased, e.g. 'MyLabel' -> 'My Label') |
| `Item-Body-<Label>` | Accordion panel body — required, raw HTML allowed (trusted authored content) |

### `cards` — Explore Cards

kind: hand-rolled · gating: none

| Field (prefix with `Slot-N-`) | Meaning |
|---|---|
| `Card-Order` | Required — comma-separated list of Labels defining which cards exist and their order, e.g. 'Alpha, Beta, Gamma' |
| `Card-Title-<Label>` | Card title (required per label) |
| `Card-Sig-<Label>` | Small signature/eyebrow text above the title (optional, falls back to the label) |
| `Card-Bullets-<Label>` | Pipe-separated bullet list shown when the card is expanded (optional) |
| `Card-Image-<Label>` | Background image filename, resolved to ../assets/images/<file> (optional; onerror hides the image if missing) |

### `carousel` — Carousel

kind: hand-rolled · gating: none

| Field (prefix with `Slot-N-`) | Meaning |
|---|---|
| `Item-Order` | Comma-separated Labels defining which cards exist and their order (e.g. 'A, B, C') |
| `Item-Title-<Label>` | Card title (optional, defaults to the Label space-cased, e.g. 'MyLabel' -> 'My Label') |
| `Item-Body-<Label>` | Card body — required, raw HTML allowed (trusted authored content) |

### `drag-match` — Drag to Match

kind: hand-rolled · gating: checklist

| Field (prefix with `Slot-N-`) | Meaning |
|---|---|
| `Match-Col-Left` | Left column header (optional, default 'Term') |
| `Match-Col-Right` | Right column header (optional, default 'Match') |
| `Match-1..12` | Pipe-separated 'left term | right definition' pairs, stop at first gap |

### `figure-gallery` — Figure Gallery

kind: hand-rolled · gating: checklist

A grid of 2–12 source figures (P29 Fig. 2-34 label close-ups, Fig. 2-36 the
twelve PPE items), one row up to six, two rows beyond. Every tile shows its
figure whole; selecting one opens an in-slot viewer (figure large on the left,
caption + Previous / Next on the right) and plays its clip the first time.
Every figure must be opened before Next unlocks. Needs a wide slot —
`canvas-full` (1720 × 679) or `stage-media-bg`.

| Field (prefix with `Slot-N-`) | Meaning |
|---|---|
| `Gallery-Order` | Required — comma-separated Labels, 2 to 12, in display order. Each takes a `Voiceover-CLICK-<Label>` clip |
| `Gallery-Image-<Label>` | Required per label — filename in `course/assets/images/`; whole in the tile and in the viewer |
| `Gallery-Title-<Label>` | Tile and viewer title (optional; falls back to the label words). ≤ 40 chars |
| `Gallery-Body-<Label>` | Caption HTML beside the large figure (optional). A label, not a paragraph — the clip explains the figure |

### `h5p` — H5P Content

kind: h5p-wrapped · gating: checklist · vendor: ../assets/vendor/h5p-standalone/main.bundle.js

| Field (prefix with `Slot-N-`) | Meaning |
|---|---|
| `H5P-Package` | Filename of a .h5p file in course/assets/h5p/, e.g. 'spike-truefalse.h5p' |

### `hotspot` — Hotspot Markers

kind: hand-rolled · gating: checklist

| Field (prefix with `Slot-N-`) | Meaning |
|---|---|
| `Image-File` | Background image filename, resolved to ../assets/images/<file> (optional; onerror hides the image if missing) |
| `Hotspot-Order` | Required — comma-separated list of Labels defining which hotspots exist and their order, e.g. 'Alpha, Beta' |
| `Item-<Label>-Pos` | Required per label — marker position on the background, 'X%,Y%' |
| `Item-<Label>-Body` | Popover body HTML (required per label; placeholder comment emitted if absent) |
| `Item-<Label>-Title` | Popover heading (optional, falls back to the label) |
| `Item-<Label>-Eyebrow` | Small category label above the popover title (optional) |
| `Item-<Label>-Side` | Popover open side, 'left'|'right' (optional; auto-derived from X position when omitted) |

### `image-pair` — Figure Pair (compare)

kind: hand-rolled · gating: checklist (only when a clip exists — with no clips
the pair is browse-only, like accordion / cards)

Two source figures side by side for comparison (P29 Fig. 2-28 400 V kit vs
800 V kit, Fig. 2-32 the two glove checks, Fig. 2-5 HVT / EIP). Each panel
shows its figure whole over a caption; selecting a panel plays its clip the
first time. In a slot under 1000 px wide the panels stack. Needs a wide slot
— `canvas-full`, or `figure-media-top` is too short; use `canvas-full`.

| Field (prefix with `Slot-N-`) | Meaning |
|---|---|
| `Pair-Order` | Required — exactly two Labels, left then right. Each takes a `Voiceover-CLICK-<Label>` clip |
| `Pair-Image-<Label>` | Required per label — filename in `course/assets/images/`; shown whole, never cropped |
| `Pair-Title-<Label>` | Caption title under the figure (optional; falls back to the label words). ≤ 40 chars |
| `Pair-Body-<Label>` | Short caption HTML under the title (optional). A label, not a paragraph |

### `inline-widget` — Inline Widget (HTML/CSS fragment)

kind: hand-rolled · gating: checklist

Hosts an interactive figure lifted verbatim from a PCNA eManual HTML source:
hidden radio inputs, label buttons, an inline SVG, and CSS sibling selectors
plus `@keyframes` that animate it. The fragment needs no JavaScript of its own.
`component.js` adds the player wiring (narration lock, `markInteraction` per
gated radio) and fits the `*-stage` element to the right-hand region at the
SVG's viewBox aspect ratio. Pair it with `canvas-full`.

| Field (prefix with `Slot-N-`) | Meaning |
|---|---|
| `Widget-File` | Required. Fragment in `course/assets/widgets/` — a `<style>` block (the source rules for that widget's class prefix, plus its `@keyframes`) followed by the source `<figure>`. `<figcaption>` and `<?xml ?>` are stripped at build |
| `Gate-Options` | Optional. Comma-separated radio `id`s the learner must select before Next unlocks. Default: every radio with a visible label. Use it to exclude overview/replay controls (e.g. `aff-all`, `afr-play`) |

Building a fragment from a source HTML: extract the `<figure>` that contains
the radios; collect every CSS rule whose selector mentions the widget's class
prefix (e.g. `shp-`, `aff-`) and every `@keyframes <prefix>_*`; write
`<style>…</style>` + figure to one file. The eManual design variables the rules
use (`--canvas`, `--primary`, `--sp-*`, `--t-*`, `--ease`, `--ease-wave`, …)
are re-bound to PDS tokens in `component.css` under `.cmp-widget`. Do not reuse
slide-base's `.is-locked` inside a component — it dims the whole subtree to 40%.

### `multiple-choice` — Multiple Choice

kind: hand-rolled · gating: checklist

| Field (prefix with `Slot-N-`) | Meaning |
|---|---|
| `Choice-1..4` | Answer option text. |
| `Correct-Answer` | 1-4, index of the correct Choice-N (1-based, before shuffle). |

### `stepper` — Stepper (Required Sequence)

kind: hand-rolled · gating: checklist

| Field (prefix with `Slot-N-`) | Meaning |
|---|---|
| `Step-Title-1..15` | Step title, stop at first gap. |
| `Step-Body-1..15` | Optional. Pipe-separated bullet points for that step's detail panel, e.g. 'Do this|Then this'. |

### `tabs` — Tab Deck

kind: hand-rolled · gating: checklist

| Field (prefix with `Slot-N-`) | Meaning |
|---|---|
| `Item-Order` | Comma-separated Labels defining which tabs exist and their order (e.g. 'Verbal, Written, Digital') |
| `Item-Title-<Label>` | Tab button title (optional, defaults to the Label space-cased, e.g. 'MyLabel' -> 'My Label') |
| `Item-Body-<Label>` | Tab panel body — required, raw HTML allowed (trusted authored content) |

### `text-panel` — Text Panel

kind: hand-rolled · gating: none

| Field (prefix with `Slot-N-`) | Meaning |
|---|---|
| `Body-Text` | Required. Plain text body copy; blank-line-separated (\n\s*\n) chunks become separate <p> paragraphs. |
| `Bullet-1..Bullet-10` | Optional. Rendered as a <ul> list, stop at first gap. |
| `Callout-Text` | Optional. Renders a highlighted callout block below the body/bullets. |
| `Callout-Label` | Optional, default 'Key Point'. Bold label shown above/beside Callout-Text. |

### `video-stage` — Video Stage

kind: hand-rolled · gating: checklist

| Field (prefix with `Slot-N-`) | Meaning |
|---|---|
| `Video-File` | Filename in course/assets/video/. If absent, renders a 'Video Coming Soon' placeholder instead of failing the build. |
| `Caption-File` | Optional. Filename in course/assets/video/ for a WebVTT caption track (<track kind=captions default>). |
| `Pause-Question-1..8` | Optional. Question text — stop at first gap. Each shown in an overlay card that pauses the clip. |
| `Pause-Choice-N-A..D` | Up to 4 answer choices for pause question N. |
| `Pause-Correct-N` | Optional, default 'A'. |
| `Pause-Feedback-Correct-N` | Optional text shown after a correct answer. |
| `Pause-Feedback-Incorrect-N` | Optional text shown after an incorrect answer. |
| `Pause-At-N` | Optional. Seconds into the clip to pause and ask; if absent, asks when the clip ends. |
---

## A slide, end to end

```md
## Slide 04 — Three things to check

Slide-ID: 1S04
Layout-ID: split-media-right
Slide-Title: Three Things to Check at Intake
On-Screen-Text: Expand each item.
Image-File: 1S04_advisor_intake.webp
Image-Position: 30% center
Slot-1-Component: accordion
Slot-1-Item-Order: Listen, Confirm, Document
Slot-1-Item-Title-Listen: Let them finish
Slot-1-Item-Body-Listen: <p>Do not diagnose over the customer.</p>
Slot-1-Item-Title-Confirm: Play it back
Slot-1-Item-Body-Confirm: <p>Repeat the concern in their words.</p>
Slot-1-Item-Title-Document: Write it verbatim
Slot-1-Item-Body-Document: <p>The RO carries their words, not yours.</p>
Voiceover-INTRO: Every intake comes down to three things. Expand each one.
Caption-Text: Every intake comes down to three things.
Status: Final
```

Body fields accept raw HTML — the storyboard is trusted authored content, and
`build.js` escapes titles but passes bodies through.

## Pipeline

```bash
npm run import-storyboard -- --docx storyboard/<Module>.docx   # optional, Word → course.md
npm run lint-storyboard                                        # TYPE + SLOT + pacing checks
npm run compile                                                # storyboard/course.md → course/slides/
npm run generate-vo                                            # narration (WellSaid)
npm run generate-vtt                                           # captions
npm run extract-vo-cues
npm run compile -- --force                                      # recompile with cue timings
npm run audit                                                  # LAYOUT + COMPONENT + media checks
npm run package                                                 # SCORM zip
```

`npm run compile` is engine-v2's compiler. `npm run generate-slides` is the v1
compiler and still ships — it reads `Template-ID` against `scripts/templates/`
and knows nothing about layouts or slots. A v2 module uses `compile`.

`compile` refuses to overwrite an existing slide without `--force`, and refuses
to run at all when `storyboard/.no-regen` is present.

## What the checks will tell you

Both `lint-storyboard` and `audit` know the layout+component contract. These are
the failures that are otherwise **silent** — the slide compiles and the content
simply is not on it:

- `TYPE` — neither `Template-ID` nor `Layout-ID`, both at once, an unknown
  layout, or a v1 template name that engine-v2 cannot compile.
- `SLOT` — a component that is not in the registry, slot numbers that do not
  start at 1, a slot the layout does not render, `Slot-N-<Field>` values
  orphaned by a missing `Slot-N-Component`, and field names the component never
  reads (the typo catcher).
- `COMPONENT` (audit) — a compiled slide with no mount call for its component,
  or a missing `course/assets/components/<id>/` file the slide loads by URL.
- `LAYOUT` (audit) — a layout whose `{{TOKENS}}` the compiler cannot fill.

## Adding a component

A component is four files in `scripts/components/<id>/`:

| File | Runs | Contract |
|---|---|---|
| `manifest.json` | build time | `id`, `name`, `kind`, `slotCompatibility`, `defaultGating`, and a `fields` map — the `fields` keys are what the linter validates authored fields against, so document every field you read |
| `build.js` | Node, build time | exports `build(fields, ctx)` → `{ html, data }`. `html` is the static shell; `data` is JSON handed to the browser |
| `component.js` | browser | registers `window.ComponentRegistry['<id>'].mount(container, data, api)` |
| `component.css` | browser | styles, staged to `course/assets/components/<id>/` on every compile |

`api` is `SandboxAPI` from `course/assets/js/sandbox-api.js` — the wrapper over
the player's `sandbox-*` postMessage protocol. Use it instead of posting
messages by hand:

| Call | Effect |
|---|---|
| `api.configureInteractions(ids, opts)` | Register the items that must be completed before Next unlocks |
| `api.markInteraction(id)` | Credit one item |
| `api.lockNext()` / `api.unlockNext()` | Direct control |
| `api.playInteraction(src, id, opts)` | Play a clip on the player's shared interaction channel; `opts.onEnded` fires when it finishes |
| `api.onNarrationEnded(cb)` | Fires once when entry narration has finished — immediately if there was none |
| `api.swapAudio(src)` / `api.stopNarration()` | Narration control |
| `api.next(correct)` / `api.goto(slideId)` | Navigation (final quiz) |

**Never gate on `playing === false`.** The player sends `player-play-state` with
a `state` of `playing` / `paused` / `ended`, and `playing` is false for both a
learner pause and a finished clip. Reading `playing` alone treats the end of
narration as a pause — that bug froze every tween on a slide for the rest of its
life. `api.onNarrationEnded()` keys on `ended` and is the supported way to arm
an interaction at the end of VO.
