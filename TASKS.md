# Tasks — engine-v2 figure layouts → HVS01 → HVS-02

State as of 2026-09-08. Engine work is done and verified but **uncommitted**
in `C:\Porsche-WBT\engine-v2`. HVS01 (`C:\Porsche-WBT\Porsche-WBT-HVS01`) is
built on the old layouts and also uncommitted.

## 1. Commit engine-v2
- [ ] Review `git status` (11 modified, 7 new files: figure-* + canvas-column
      layouts, lib/figure-fit.js, lib/image-dims.js, lint/compile/overflow wiring,
      accordion/tabs/hotspot changes, LAYOUT-COMPONENT-REFERENCE.md)
- [ ] Commit, push to `origin` (engine-v2 has no `onedrive` mirror yet — add one
      or note it)
- [ ] Delete this file's finished sections as you go, or move them to SESSION-NOTES.md

## 2. Port engine-v2 into HVS01
- [ ] Copy the 7 new files + the modified scripts/components/docs into HVS01
      (HVS01 was already one asset-refresh line behind in `compile.js`)
- [ ] `node scripts/compile.js --force` in HVS01, confirm 0 errors

## 3. Restructure the HVS01 storyboard (`storyboard/course.md`)
- [ ] Move figure slides to `figure-*` layouts: 1S03, 1S04, 1S06, 1S07, 1S09,
      1S11, 1S12, 1S14, 1S18, 1S19, 1S20 (widgets 1S10/13/15/17 stay on canvas-full)
- [ ] Where lint SHAPE says the component won't fit beside the figure, split:
      `figure-full` slide + component on `canvas-column` / `canvas-full`
- [ ] Convert 1S08 and 1S16 (multiple-choice content slides) into knowledge
      checks, or replace with another component (rule: MC lives on KC slides)
- [ ] Clear the 33 older lint findings: per-item narration
      (`Voiceover-CLICK-<Label>`, `Voiceover-STEP-<N>`, widget
      `Slot-1-Option-Labels`), copy over character limits, bodies ≤ 280 chars
      (a ready-made edit script exists from 2026-09-03 but predates the layout
      change — redo against the new structure)
- [ ] `npm run lint-storyboard` → 0 findings; `npm run check-overflow` → 0 findings
- [ ] Review renders (Chrome headless, port 8766 recipe in memory notes)
- [ ] Commit HVS01 (first real commit beyond "Initial commit from template"),
      push to both remotes

## 4. HVS01 production
- [ ] `npm run generate-vo` (WellSaid), `generate-vtt`, `extract-vo-cues`
- [ ] Package (`npm run package`), `preflight-palms.py`, hand off for upload

## 5. HVS-02 (PPE, section 2.9)
- [ ] Build image-pair compare component (Figs. 2-5, 2-28, 2-32, 2-33)
- [ ] Build figure gallery component (Fig. 2-36, 12 PPE images)
- [ ] Extract already at `C:\Porsche-WBT\HVS-02-source-extract` (31 images,
      3 widgets: ppe-kit-selector, ppe-label-hotspots, ppe-zones)
- [ ] `npm run new-module`, author storyboard on the finished layout set

## Housekeeping
- [ ] Stop the two preview servers if still running (ports 8766, 8767)
- [ ] Optional: let the inline-widget stage take more width when the control
      column is short (1S10 current-pathway looks left-heavy)
