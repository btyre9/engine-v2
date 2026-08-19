# WBT-Template-Updating

Session notes on improving storyboard authoring for the Porsche WBT template.
_Captured 2026-06-30 / 2026-07-01._

---

## Objective

Evolve the module-building process so generated storyboards need **near-zero editing** — unless we *choose* to edit further. Three levers were discussed:

1. Smarter template selection (like an instructional designer would choose).
2. Enforce the "no same template back-to-back" rule.
3. Reuse images from previous modules via a shared image repository.

---

## Findings (from investigating the current repo)

### 1. The back-to-back template rule is a *rule*, not *enforced*
- Documented as **S12 — "Never use consecutive matching templates"** in `COURSE-RULES.md:109`
  (also restated as S11 in `STORYBOARD-AUTHOR-PROMPT.md:99`; QA-checklist line at `COURSE-RULES.md:403`).
- `knowledge-check`, `final-quiz`, and `quiz-score` are exempt (assessment banks are inherently sequential).
- **Nothing in code checks it.** `generate-slides.js` will happily compile repeated templates. Today it depends entirely on the authoring model remembering the rule.

### 2. The "Generate Storyboard" button does NOT call Claude directly
- `dashboard-server.js:644` (`POST /api/generate-storyboard`) writes the AI Direction input to
  **`storyboard/prompt_instruction.json`** (`dashboard-server.js:658-660`), then waits for an
  external Claude agent to rewrite `storyboard/course.md`.
- Implication: to "auto-use a skill on click," the *authoring agent* must read the skill —
  do it via (a) a skill in `.claude/skills/` with a trigger description, AND
  (b) a "follow the ID skill" line baked into `prompt_instruction.json`.
- `prompt_instruction.json` is created **at runtime, per module** — so it's absent from the template
  repo and present only where Generate has been used (CC03, CC05, CC07, cc03_2).

### 3. Image handling today
- Auto-image logic in `generate-slides.js:73-110` matches placeholders purely by **aspect ratio**
  (no content awareness), scanning `course/assets/images/placeholders/`.
- No image-reuse-across-modules system exists yet. Reuse is manual.

---

## Decisions made

| Topic | Decision |
|---|---|
| Image repo location | **External shared folder** outside the template git repo (301 MB shouldn't live in git; meant to be shared across modules). Solo use for now. |
| Rule enforcement strictness | **Warn now, hard-fail later** — build with a switch to flip warn→fail once trusted. |
| Image indexing method | **Auto-caption with vision**, written to a **hand-editable** `image-catalog.json`. |
| Image reuse constraint | No **real** image reused within a module. **Placeholders are exempt** — the same placeholder may repeat freely. Placeholder-vs-real decided by resolved file location (`placeholders/` folder or `placeholder.*` names), not the intended filename in `course.md`. |
| Fallback | If no repo image fits, fall back to a placeholder exactly as today. |

---

## Done ✅ — Shared image repository created

Copied all real images from the 8 completed modules into
**`/Users/home/Porsche-WBT/image-repo/`**, namespaced by module (avoids filename collisions,
preserves provenance). Originals untouched (non-destructive copy).

| Module | Images | | Module | Images |
|---|---|---|---|---|
| CC01 | 99 | | CC05 | 55 |
| CC02 | 81 | | CC07 | 55 |
| CC03 | 54 | | CC03_2 | 54 |
| CC04 | 67 | | CC08 | 44 |

**Total: 509 images, ~301 MB.**

- Source per module: `<module>/course/assets/images/` (root + FQ-images).
- Excluded: `placeholders/`, art-direction `reference/` photos, generic `placeholder.*`, and the
  `output/` mirror duplicates. (Reference photos can be added later if wanted.)

---

## Remaining tasks (planned, not yet built)

1. **`npm run lint-storyboard`** — deterministic checks (start with warnings):
   - S12: no two consecutive content slides share a template (KC/quiz exempt).
   - Max 2 passive slides per 12 content slides; no adjacent passive slides.
   - No **real** image reused within a module (placeholders exempt).
   - _Biggest single lever on near-zero editing. Build this first._
2. **Instructional-designer skill** in `.claude/skills/`, plus wiring the "follow the ID skill"
   directive into the Generate flow / `prompt_instruction.json`.
   - Encodes ID reasoning: match template to the cognitive task
     (comparison → tab-panel/bar-chart-modal; process/order → step-sequence;
     categorize → drag-match; explore-a-set → card-explore; single deep concept → content-split;
     scene-with-parts → hotspot), plus pacing and KC placement at topic boundaries.
3. **`image-catalog.json`** — one-time vision auto-caption pass over `image-repo/`
   (caption + tags + aspect ratio per image, hand-editable), so authoring matches images by
   content from a cheap text index; placeholder fallback unchanged. Filenames need not be
   well-named — captions make content searchable.

**Suggested starting point:** task #1 (the linter).

---

## Key file references

- `STORYBOARD-AUTHORING-KIT.md` — canonical authoring guide
- `COURSE-RULES.md` — S-series rules (S12 at L109; QA checklist at L403)
- `STORYBOARD-AUTHOR-PROMPT.md` — S11 restatement (L99)
- `scripts/generate-slides.js` — auto-image / aspect-ratio logic (~L73-110)
- `scripts/dashboard-server.js` — Generate flow + `prompt_instruction.json` (L644-660)
- `/Users/home/Porsche-WBT/image-repo/` — the new shared image repository

---

## Update 2026-07-08 — All three remaining tasks built ✅

1. **`npm run lint-storyboard`** (`scripts/lint-storyboard.js`) — S12 consecutive-template check,
   S11 passive pacing (adjacent + rolling window of 12), real-image reuse (placeholders + KC-set
   backgrounds exempt). Warnings by default; `--strict` exits 1. In template-paths sync list.
2. **Instructional-designer skill** — `skills/instructional-designer/SKILL.md` (move to
   `.claude/skills/` or install via Settings > Capabilities). Distilled from Clark & Mayer 5th ed
   + 3 further ID books (user's Instructional-Design-Skill folder). Generate Storyboard now bakes
   `agent_directives` into `prompt_instruction.json`: apply the skill, search the image catalog
   before writing Image: prompts, run the linter before finishing.
3. **`image-repo/image-catalog.json`** — 483 images vision-captioned (caption, tags, w/h, aspect,
   orientation, module), hand-editable. Per-module source JSONs kept in `image-repo/catalog/`.
   Note: CC05's repo copies were git-LFS pointer stubs; re-copied real files from the module.
