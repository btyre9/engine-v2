# Tasks — engine-v2 figure layouts → HVS01 → HVS-02

State as of 2026-09-08 (afternoon). Sections 1–3 of the morning's list are done;
what remains is HVS01 remotes + production, then HVS-02.

## Done 2026-09-08
- Dashboard **Layout & Component editor** (afternoon): every layout and all 14
  components editable per slide — items (add/remove/reorder), per-item fields
  and narration clips, numbered rows, char counters from the manifest, live
  fit line from `/api/slot-fit`, Figure-Width. Pure half in
  `course/assets/js/slot-editor-core.js`, round-trip test
  `npm run test:slot-editor` (0 failures on demo + HVS01). Apply verified
  headless end to end (save → compile-single → preview).
- engine-v2 `ba8a8e1`: figure-* + canvas-column layouts, figure-fit, image-dims,
  lint/compile/overflow wiring, accordion/tabs/hotspot changes.
- engine-v2 (this commit): figure-fit never upscales past the image's own
  pixels; `Figure-Width: <px>` caps icons/symbols; stepper minWidth 900,
  drag-match 1050 (both verified by render at 918 / 1072); check-overflow
  skips opacity-0 ancestors, opens every item in the slot and measures each
  state, `--shots` saves review/shots/<id>.png.
- HVS01 ported to the new engine and restructured: 20 content slides, all
  source figures on figure-* layouts, per-item narration on every explore
  component and widget option, MC content slides → 2KC01 (EIP scenario) and a
  3-tab slide (arc flash causes), accident response split into figure-full +
  canvas-column stepper. lint 0 findings; check-overflow 35 slides / 66 item
  states / 0 findings. Images renumbered to the new IDs (unused → images/unused/).

## 1. HVS01 remotes
- HVS01 stays local on purpose until engine-v2 settles (Brian, 2026-09-08). No remote yet.

## 2. HVS01 production
- [ ] Reviewer pass on the storyboard copy (VO clips were written 2026-09-08, unreviewed)
- [ ] `npm run generate-vo` (WellSaid) — 20 INTRO + 54 CLICK/STEP clips, `generate-vtt`, `extract-vo-cues`
- [ ] Package (`npm run package`), `preflight-palms.py`, hand off for upload

## 3. HVS-02 (PPE, section 2.9)
- [x] image-pair component (Figs. 2-5, 2-28, 2-32, 2-33) — built 2026-09-08
- [x] figure-gallery component (Figs. 2-34 labels, 2-36 twelve PPE items) — built 2026-09-08
- [ ] Both are verified on the engine demo only (photos); render them with the
      real HVS-02 figures before authoring around them
- [ ] Extract already at `C:\Porsche-WBT\HVS-02-source-extract` (31 images,
      3 widgets: ppe-kit-selector, ppe-label-hotspots, ppe-zones)
- [ ] `npm run new-module`, author storyboard on the finished layout set

## Dashboard follow-ups
- [ ] Layout thumbnails / a visual picker instead of the select (the slot line
      carries the numbers, but a picture would help SMEs)
- [ ] Edit the slide-level fields (Slide-Title, On-Screen-Text, Voiceover-INTRO,
      Image-File) in the same panel so a slide never needs the raw editor
- [ ] video-stage Pause-* fields are still raw-editor only (N-indexed grammar)
- [ ] Editing layout HTML / component CSS+JS from the dashboard — not started;
      confirm with Brian whether that is wanted

## Housekeeping
- [ ] Optional: let the inline-widget stage take more width when the control
      column is short (1S09 current-pathway looks left-heavy)
- [ ] `cards` manifest says maxBullets 4 × 70 chars; the state sweep now proves
      3 × 60 fits on stage-media-bg — re-measure 4 × 70 before relying on it
