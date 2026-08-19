# Session notes — 2026-07-25/26

What changed across all twelve WBT modules, why, and what is still open. Written
so a fresh session (or a different machine) can pick up without the chat history.

Companion doc: [WORK-LAPTOP-SETUP.md](WORK-LAPTOP-SETUP.md) — how to build and
upload from another computer.

> **Two later sessions followed this one. Read
> [Session 2026-07-28](#session-2026-07-28) at the end of this file first** — it is
> the current state: 11 packages uploaded to PALMS, CC09 mid-rework on a WIP branch,
> and two learner-visible score-slide bugs fixed. The
> [2026-07-27](#session-2026-07-27) section sits between them and corrects two
> claims below (the `sync-output` SVG note and the audit-status table).

---

## Current state

- **12 module repos**, all clean and pushed. Branches vary: `main` for most,
  `master` for CC05/CC06, `feature/review-comments` for CC03,
  `feat/dashboard-compat` for CC04.
- **12 SCORM packages** built and verified — zip integrity, launch path resolves
  from the manifest, `audio-governor.js` bundled, no raw SVGs, no LFS pointer
  stubs, and byte-identical to the staged `output/course` tree.
- **Full mirror on an external drive** at `Porsche-WBT/` — 32,285 files, 8.73 GB,
  verified against source with zero missing files and zero size mismatches.

Package sizes: CC11 49 MB · CC10 51 MB · CC09 57 MB · CC03 68 MB · CC12 72 MB ·
CC07 93 MB · CC02 103 MB · CC06 111 MB · cc08 122 MB · CC05 157 MB · CC01 168 MB ·
**CC04 242 MB**.

### Audit status

Seven modules audit clean: **CC01, CC06, CC07, CC09, CC10, CC11, CC12**.

Remaining: CC02 (42), CC03 (2), CC04 (1), CC05 (2), cc08 (2). See *Open items*.

---

## CC01 narration — fixed

`course.data.json` pointed every slide at `<Slide-ID>-INTRO.mp3` while the files
on disk were bare `<Slide-ID>.mp3`. All 13 references resolved to nothing, so the
module played silent.

Fixed by renaming the clips to the `-INTRO` convention that
`resolveAudioPaths()` generates (`SLD-CC01-008-1.mp3` became the intro, since the
slide plays `-2` inline). The existing `-INTRO.vtt` captions turned out to be
from an older, longer VO take — up to **19.7 s** past the end of their audio on
slide 010 — and the runtime prefers `-INTRO.vtt` over the plain name, so renaming
alone would have shipped badly drifted captions. All 13 were regenerated from the
actual audio with local whisper and their trailing cues clamped to the clip
length.

**Correction worth carrying forward:** this was *not* a long-standing shipped
defect. Git history shows the committed `audio_vo` values were bare names on
2026-07-14 and 2026-07-23, and only became `-INTRO` in the 07-25 commit. The
mismatch existed only in the local working copy — something had rewritten
`course.data.json` locally without renaming the audio. The CC01 package uploaded
to the LMS ~2026-07-12 most likely had working narration.

---

## Audit tool — five false-positive bugs fixed

The audit was reporting defects that did not exist, which is worse than reporting
nothing. All five fixed across the 12 modules, `engine/`, and
`Porsche-WBT-Template/`:

| Bug | Symptom |
|---|---|
| `SLIDEJS` parsed `<script type="application/json">` as JavaScript | "every interaction on this slide is dead" on healthy slides |
| LMS `.svg` scan counted `._*` AppleDouble sidecars | flagged an LMS rejection that could not happen — the zip already excludes them |
| Unfilled-token check did not strip comments | slides' own `PLACEHOLDER REFERENCE` doc block read as broken markup |
| `findAsset` never searched `assets/audio/*` | **every** `Audio-VO-File` reference reported missing |
| `findAsset` never searched the `assets/` root or `assets/vid/` | CC12 1S16 reported as having no image while playing a looping hero video that works |

Also fixed: the `VIDEO` check now skips `Source: hand-built` slides (a hand-built
slide's HTML is the source of truth, so its stale `Template-ID` says nothing
about video wiring), and `sync-output.js` no longer copies `._*` / `.DS_Store`
into the build.

`Porsche-WBT-Template/scripts/audit-module.js` had been stuck at the old
218-line version, so new modules would have started with a blind audit. Synced
from engine.

**Lesson:** roughly four of five "errors" reported that morning were audit bugs,
not defects. Check a finding against the actual slide before acting on it.

---

## Module lock — `storyboard/.no-regen`

The file already existed in CC01 but **no script read it**, so it protected
nothing. Both `generate-slides.js` and `clean-generated.js` now refuse to run
when it is present, exiting non-zero before anything is written or deleted.
`--unlock` overrides.

`clean-generated.js` was the dangerous one: it deletes every slide, VO clip and
caption, and the dashboard's full-compile path runs it **before**
`generate-slides`, so a locked module would have been gutted before the compile
step could refuse. Verified on CC01 — a full clean+compile chain now leaves its
28 slides, 36 clips and 55 captions untouched.

**Locked: CC01, CC02, CC09, CC12.** Each `.no-regen` states its reason.

### CC02 is the serious one

Its storyboard uses `SLD-CC02-001…` while the 34 live slides are `1S01…`.
Verified by running the generator with output redirected: it rewrites
`course.data.json` to the `SLD-CC02-*` ids and emits 28 new slide files,
orphaning every live slide. The module plays correctly as-is.

`Source: hand-built` does **not** protect it — that only skips slide-HTML
writes, while `course.data.json` is rewritten regardless. Only the `.no-regen`
lock stops it.

### Hand-built slides

`Source: hand-built` marks slides whose HTML is the source of truth;
`generate-slides` skips them and reports `PROTECT`. Added to 23 slides in cc08
and CC06 1S02 — all were hand-authored against templates the generator cannot
fill, and all were previously unprotected.

---

## Repos are now self-sufficient

`.gitignore` had been excluding narration and captions in five modules, so a
clone on another machine was missing them entirely — rebuilding there would have
produced **four silent modules** (CC06, CC10, CC11, CC12) and **two without
captions** (CC03, CC06). The audio existed on exactly one laptop. 274 files /
60 MB now tracked.

Verified: a fresh clone of CC11 plus `npm run package` reproduces a
**byte-identical** zip (224 entries, zero differences).

---

## LMS

CC01 and CC02 were uploaded successfully ~2026-07-12, which confirms the SCORM
wiring works in a real Porsche LMS, not just on paper. The runtime is
version-adaptive, writing both 1.2 and 2004 keys: `LMSInitialize` / `Commit` /
`Finish`, `lesson_status` + `completion_status` + `success_status`, score
`raw`/`min`/`max`/`scaled`, learner name, and bookmarking via
`cmi.core.lesson_location`. `cmi.suspend_data` is not used; resume relies on
`lesson_location`.

All 12 manifests sit at the zip root, are valid XML, declare SCORM 1.2, and have
unique identifiers and unique `meta.id`s — no cross-module progress collisions.

**Both LMS copies are stale** and should be re-uploaded: CC02's predates the SVG
fix and caption corrections, CC01's predates the narration realignment.

Suggested order: smallest first (CC11) to confirm the LMS is happy, **CC04 last**
— at 242 MB it is 2.3× the largest package known to have uploaded successfully.

---

## Pipeline facts that were not obvious

- `meta.id` is the localStorage key for **reviewer comments**, not learner
  progress. (An earlier claim in this work that it was the progress key was
  wrong.) Renaming it orphans review comments.
- The completion certificate resolves the course code from `meta.course_code`,
  falling back to `codeFromId(meta.id)` which matches `/cc(\d+)/i`. **CC01's id
  is `porsche-safety-001`**, which that regex cannot parse — so its explicit
  `course_code: "CC01"` must not be removed. `generate-slides` preserves `meta`,
  so it survives recompiles.
- `npm run package` is `sync-output.js && package-scorm.js`. No module runs
  `inline-svgs` from that script, yet output stays SVG-free because
  `sync-output` handles it. CC02 once shipped 282 raw SVGs only because its
  `output/` was a stale restored copy.
- Packaging needs **node and python3** only — `package-scorm.js` falls back to
  python3 when `adm-zip` is absent, so `npm install` is not required.
- CC05 stores video under `assets/vid/`, not `assets/video/`.
- Only CC02's SCORM zip is tracked in git; every other machine builds its own.

---

## Open items

1. **CC03 (2), CC04 (1), CC05 (2), cc08 (2) audit errors.** Likely the same dead-
   field pattern cleared in CC06: `Image-File` set on a template with no
   slide-level image slot, so it can never display. CC04 1S05 and cc08
   SLD_CC08_012 look like that; **cc08 SLD_CC08_006 sits on a template that does
   have an image slot**, so it may be a genuine gap. CC03/CC05 not yet triaged.
2. **CC02 storyboard reconciliation** — 28 storyboard entries against 34 live
   slides, so not a 1:1 rename. Needs a human decision on the mapping. Until
   then CC02 is build-only.
3. **CC06 1S09** displays a shared stock placeholder
   (`placeholders/911-GT3-S-C.jpg`) rather than purpose-made art. Not an error;
   check whether that was intended.
4. **Eight modules are unlocked** — CC03, CC04, CC05, CC06, CC07, cc08, CC10,
   CC11. Their `clean-generated` is still live. Consider locking any that are
   finished.
5. **Verifier location** — `engine/scripts/verify-packages.py` compares each zip
   against its staged tree by content hash. Not wired into `npm run audit` yet.

---

# Session 2026-07-27

Six fixes, all verified in a real packaged SCORM build rather than only the dev
shell — which mattered, because the biggest bug was invisible in the dev shell.

## Corrections to the notes above

- **`sync-output` does not handle SVGs.** It contains no SVG code at all. What
  keeps zips SVG-free is `package-scorm.js`, which runs `inline-svgs.js` itself
  (line ~124). So `npm run package` was always safe; a bare `node
  scripts/sync-output.js` leaves 23 raw `.svg` files in `output/course` and the
  audit will (correctly) flag it. Run the full package, not just the sync.
- **CC07 was not audit-clean at 0 errors for the reason assumed** — it is clean,
  but only after a full package. See above.

## 1. Narration clipped its first syllable on Bluetooth — fixed

Every VO clip carries only 60–376 ms of lead-in silence (median ~105 ms, measured
across all 746 clips; none below 50 ms, so no file is truncated). Bluetooth A2DP
renegotiates its output stream on every start and can swallow 200–500 ms, eating
the first syllable.

The clips and the player are both innocent: an instrumented element reports
`readyState 4`, fully buffered, starting at `currentTime 0`, `playing` 1 ms later.
**A pre-`play()` delay therefore cannot help** — `state.voStartDelayMs` already
waits 1000 ms — because it changes *when* playback starts, not *where in the clip*
sound becomes audible.

Fix: `audio-governor.js` keeps the output device warm for the whole session with a
looping clip of true digital silence (a 1 s mono 8-bit WAV built in memory, no
asset), started on the first user gesture. Excluded from `adopt()` via
`__govWarm`. Confirmed by the user on Bluetooth. Known limit: the very first clip
after the very first gesture may still clip, since the stream opens on that
same gesture.

## 2. Every governor-rendered caption 404'd in every SCORM package — fixed

**This is the one to remember.** `sync-output.js` rewrites `"./"` → `"../"` in
`runtime.js` when it stages the player, because the SCORM shell lives at
`course/player/index.html`, not `course/index.html`. But `audio-governor.js` is
copied verbatim, and its `CAPTION_DIR` was `"./assets/captions/"`.

Result, in every package ever shipped: narration captions worked (rewritten path),
and **every card / hotspot / tab / KC-feedback caption 404'd**. Invisible locally,
because `npm run start-player` serves the shell from `course/` where `./assets/`
is correct. Mute and speed kept working because they need no fetch.

Fix: `captionUrlFor()` now anchors on the clip's own resolved URL (`lastIndexOf
'/assets/'`) instead of the document, so it is correct from any mount point and
needs no build-time rewriting. Proven in a packaged build: old path 404, new 200.

**Lesson:** any asset-relative path in a file `sync-output` copies verbatim is a
trap. Only `runtime.js` gets the `../` rewrite.

## 3. Play/pause ignored interaction audio — fixed

Two separate defects:

- `togglePlayPause()` only ever touched `state.audio`. Worse, `updateAudioUi()`
  *disabled* the button once narration ended — exactly when a card clip is
  talking — so a learner had no way to stop it. Interaction audio now owns the
  button while it is live.
- The runtime only ever sent `{playing}`, but **226 slides across all 12 modules**
  check `e.data.state === 'paused'`. Every one of those handlers was dead. A
  `postPlayState()` helper now sends both fields.

`state` distinguishes `"ended"` from `"paused"` deliberately. Slides gate their
VO-finished detection on *not* being paused (so a learner hitting pause is not
mistaken for the VO finishing); reporting a real end as `"paused"` suppresses that
and leaves cards/hotspots locked forever. No slide styles `.is-paused` — its only
consumer is that guard.

## 4. KC pairs — intro VO on the first question of each pair only

`generate-slides.js` **de-duplicates intro audio by VO text**, so four KC slides
sharing one generic line all resolve to the first one's mp3 by design. The
durable fix is removing `Voiceover-INTRO` from the storyboard, not patching
`course.data.json` — do both or a recompile undoes it. (Verified: a real
`--slide` regeneration reproduced the hand-edits byte-identically.)

Applied to CC03, CC05, CC07, cc08, CC09, CC12. CC06/CC10/CC11 already correct.
CC01/CC02/CC04 have no KC intro audio at all.

CC03 was special: its four KC intros **read the whole question stem aloud**. Its
kept intros now use the generic line, clip copied from CC07 (all modules use
WellSaid speaker **122**, so voices match). The three question-reading clips are
left on disk and will show up as audit ORPHANs.

### The regression this caused, and the fix

KC slides disable their options until the intro VO ends, and the only unlock paths
were the fake VO's `ended` event and a blind `setTimeout(…, 15000)`. With no
narration the fake VO can never fire `ended`, so removing the audio left options
dead for **15 seconds** with nothing playing to explain why.

Fixed on all **18** slides carrying the lock (CC03/CC05/CC06/CC07 ×4, CC09 ×2) by
posting `sandbox-request-narration` and unlocking on an `ended:true` reply — the
mechanism runtime.js already provided for exactly this question. Verified: 2KC02
(no audio) unlocks in 733 ms instead of 15 000; 2KC01 (3.0 s audio) still waits
for the VO.

## 5. CC07 1S08 tab bodies were empty — fixed, and why

The storyboard had `Tab-Body-*` for all four tabs and the current generator
handles that key. The live slide didn't, because it was built by an **older
generator**: its placeholders named `Tab-Bullets-` / `Item-…-Body`.

**The per-module `generate-slides.js` copies have drifted into six different
versions.** Only CC04 matched engine. CC02, CC03, CC06, CC07, cc08, CC09 and the
Template were on a version with no `Tab-Body-*` support at all. Same class of
drift as the `audit-module.js` problem noted earlier in this file.

CC07 and CC11 were upgraded from engine (needed to regenerate their slides).
**Ten modules plus the Template are still stale.**

Use `--slide <id> --force` — a full regenerate of CC07 would replace 1S05's art
with a placeholder (the audit warns about it). Verified only `1S08.html` changed
and `course.data.json` stayed byte-identical.

## 6. Hotspot templates now enforce numbered order

Only two hotspot slides exist: **CC07 1S06** and **CC11 1S11** (CC09's
`SLD_TEST_002` has the markup but is not in `course.data.json`).

Sequence comes from **DOM order**, not the `data-hs` label — CC07 uses
`Hotspot1…5` while CC11 uses `Ring1…5`, and DOM order is what the printed 01–05
numbers are generated from. Only the next marker is live (`is-next`, keeps the
pulse); later ones get `is-pending` (dimmed, inert) plus `aria-disabled`.
Keyboard is gated separately, since `pointer-events: none` does not stop Enter.

Design choices: visited markers stay clickable so a learner can re-read; an
out-of-order click is silently refused. This is now the default for every hotspot
slide, not opt-in.

## Pronunciation — validated respellings

`generate-vo.js` pipes script text through `storyboard/pronunciation-map.json` on
the way to WellSaid but keeps the original spelling for captions. **Multi-word
keys work** (`\b`-bounded regex per key, case-sensitive), which matters because
"record" appears as both noun and verb — a bare `"record"` entry would break the
four correct noun readings.

Confirmed correct by ear (2026-07-27):

| word | respelling | note |
|---|---|---|
| record (verb) | `rih-cord` | as phrases: `hit record`, `hitting record`, `you record`, `record a video`, `Record your` |
| Cayenne | `Kai-enn` | `/kaɪˈɛn/` |

Rejected along the way: `ruh-cord` → heard as "roo-CORD"; `kai-EN` → "CHI EN"
(caps/hyphen force a hard break); `Kai-yen` → "Kaiyin". Transcribing the rendered
audio with local whisper is a fast objective proxy — if whisper returns the real
word, it is intelligible. Stress still needs a human ear.

Re-rendered and confirmed good: CC07 `1S06-INTRO`, `1S06-CLICK-Hotspot4`,
`1S07-INTRO`, `1S08-TAB-Scope`. Rendered but **not yet heard**: CC11
`1S09-CLICK-Findings`.

### `generate-vo` writes a BROKEN placeholder caption

It emits **one cue, `0.000 → 5.000`, containing the entire script**, whatever the
clip's real length. A 12 s clip therefore dumps the whole paragraph on screen then
goes blank for 7 s. **Any clip regenerated with `generate-vo` ships broken
captions unless they are rebuilt.**

`--whisper-local` needs whisper.cpp's `whisper-cli` plus a ggml model — not the
OpenAI Python `whisper` CLI that is installed. What worked: transcribe with
`whisper --model small.en --word_timestamps True --output_format json`, then align
the **script's exact wording** to whisper's **word timings** (whisper's own text
is not script-faithful — "at 2" for "at two", quotes dropped, and it writes the
respelling phonetically). Clamp the last cue to the measured duration — the CC01
drift lesson. Result: 5 clips, 96–100% aligned, 0.00 s drift.

## The Hub crash (localhost:8084)

Opening any module killed the Hub process:

```
EPERM: operation not permitted, open 'D:\Porsche-WBT\.wbt-hub-state.json'
  at writeJson (hub-server.js:39) ← touchRecent (:66) ← /api/open (:209)
```

On Windows, `fs.writeFileSync` on an **existing hidden file** fails with EPERM,
and dotfiles pick up the Hidden attribute on an exFAT drive that has also been
mounted on a Mac. The throw was in an async callback, so it was uncaught and took
the whole server down — `/api/state` worked fine, which made it look like a UI bug.

`writeJson()` is now non-fatal and retries via `openSync(file, 'r+')` + truncate,
which succeeds on a hidden file. Verified by re-hiding the file: `/api/open`
returns 200, the hub survives, and the state file still updates.

## Working on an exFAT drive — real costs

- **`git status` reports nothing on 11 of 12 repos** ("dubious ownership"), so
  uncommitted work looks like a clean tree. Only CC10 was registered in
  `safe.directory`. This is the dangerous one.
- **39,088 `._*` AppleDouble files and 62 `.DS_Store`** on the drive — more Mac
  metadata files than project files. Already caused one false audit failure.
- **Line endings are not normalised**: only CC05 and CC06 carry
  `* text=auto eol=lf`; CC02/CC09 have a `.gitattributes` with no eol rule; the
  other eight have none. CC03/CC06 slide files are CRLF while CC05/CC07/CC09 are
  LF, and some files are internally mixed.
- No `core.excludesfile`, and `core.fileMode` unset.
- exFAT is not journaled. `Get-ChildItem -Force` already lists three files twice
  in the projects root, which suggests directory inconsistency — worth a `chkdsk`.

Recommended: work from native storage on each machine and move code by git
push/pull (the 12 repos already have remotes, and LFS covers CC02/CC05/CC09).
The drive as a live working tree is the source of all of the above.

## CC11 1S10 "Closing the Loop" — diagnosed, NOT YET FIXED

**Reported symptom:** the arrow button never pulsed, so the learner could not
start stepping through. Confirmed as the root cause below — the pulse is set in
the same block that flips the gate:

```js
function unlockSteps() {
  if (introDone) return;
  introDone = true;
  if (btnNext) { btnNext.disabled = total < 1; btnNext.classList.add('pulse-attention'); }
}
```

No pulse ⇒ `unlockSteps()` never ran ⇒ `introDone` false ⇒ `goToStep()` returns
immediately, so no step ever renders and the player's Next stays locked.

Everything static on that slide is correct: five step clips
(`1S10-STEP-01`…`05`), matching captions, image present, pipe-separated
`Step-Body-*` split into proper bullets, no unfilled tokens, no console errors.

**Root cause — rAF-gated interactivity.** In the player, the only path to
`unlockSteps()` is a `requestAnimationFrame` poll watching
`CR.isAudioPlaying()` go from playing to stopped (1S10.html ~L553). rAF is
throttled or suspended while the tab is in the background, so a learner who
switches tabs during the intro VO can miss the transition permanently. It also
needs to *catch* playback in progress (`!started && playing`), which a short
intro plus a throttled tick can miss.

**This pattern is in 74 slides across 11 modules** (slides that gate on the intro
VO via an rAF poll and do not ask the player):

| CC02 | CC03 | CC04 | CC05 | CC06 | CC07 | cc08 | CC09 | CC10 | CC11 | CC12 |
|---|---|---|---|---|---|---|---|---|---|---|
| 3 | 5 | 5 | 5 | 8 | 4 | 4 | 16 | 5 | 8 | 11 |

CC01 has none. Gate function names vary by template: `unlockSteps`,
`unlockCards`, `unlockHotspots`, `unlockInteraction` (KC — already fixed, see
above), and the engine templates need the same treatment or a regeneration
reintroduces it.

**The fix**, proven on the 18 KC slides: add a second, reliable path alongside
the poll. All gate functions are idempotent (`if (already) return;`), so whichever
fires first wins and the poll can stay.

```js
window.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'player-play-state' && e.data.ended) unlockSteps();
});
try { window.parent.postMessage({ type: 'sandbox-request-narration' }, '*'); } catch (_) {}
```

Insert immediately after the gate function's declaration, substituting that
slide's gate name. `sandbox-request-narration` is safe to post on load: the
runtime replies `ended:false` while narration is still to come, and broadcasts
`ended:true` when it finishes (or immediately if the slide has no narration).

Also spotted while reading 1S10, unverified and minor: its pause guard checks
`document.documentElement.classList.contains('slide-paused')`, but nothing
appears to set that class — likely dead, same shape as the `.is-paused` /
`data.state` mismatch fixed above.

## Open items — as of 2026-07-27

1. **NOTHING IS COMMITTED.** Every change from this session sits uncommitted on
   the exFAT drive. All 13 repos are now registered in `safe.directory`, so git
   can see them again — but **do not `git add -A`**: most "dirty" files are
   macOS `._*` sidecars, not real changes (CC05 505 dirty / 494 junk; CC07 377 /
   338; CC02 155 / 152; CC11 82 / 72; CC12 51 / 44). They are not gitignored.
   Add `._*` and `.DS_Store` to ignores, stage only real changes, then commit per
   repo on its current branch (`master` on CC05/CC06, `feature/review-comments`
   on CC03, `feat/dashboard-compat` on CC04, `main` elsewhere). All 13 have an
   `origin`.
2. **The 74 rAF-gated slides are NOT fixed** — see the CC11 1S10 section above
   for the confirmed symptom, root cause and the exact patch. This is a learner-
   blocking bug, not cosmetic.
2. **Eleven modules need repackaging** — only CC07 is current.
3. **CC11 `1S09-CLICK-Findings` needs a listen** — re-rendered, never heard.
4. **Pronunciation shortlist not yet re-rendered.** Clips predating their module's
   last map edit and containing a mapped word, excluding "Porsche" (which was
   almost certainly always mapped): CC03 `DiSC` ×5, CC06 `WEAR` ×2, CC11 `VIN` ×2,
   CC12 `911` ×2, **CC02 `Cayenne` ×4**. Each needs the caption rebuild above.
5. **`meta.palms_id` is unset in all 12 modules.** The certificate already renders
   "PALMS Course No. …" from it ([3FQ-SCORE.html] `setCourseMeta`); 11 of 12
   modules have the `#cert-palms` element and wiring. **cc08's SCORE slide lacks
   the hook entirely.** PeopleFluent's *Launch Interface Properties* says the
   launch URL "can contain parameters", so a `?palms=` query param read at runtime
   would let PALMS own the value instead of hardcoding it per package. Not built.
6. **Generator drift** — ten modules plus the Template still run older
   `generate-slides.js` versions. Nothing propagates it; the copies are identical
   only by hand.
7. **`Porsche-WBT-Template` has no `audio-governor.js` at all**, so new modules
   start without captions/speed/mute on interaction audio, and without this
   session's fixes.
8. **`C:\Projects` holds stale May-2026 copies** of CC02, CC03, CC08 and the
   Template — CC08 there is at commit `070c2df` (2026-05-12) with no
   `audio-governor.js` and ~100 dirty files. Do not build from them.
9. Carried over: CC02 storyboard reconciliation; CC03/CC05/cc08 audit errors (2/2/2,
   unchanged); CC06 1S09 stock placeholder art; unlocked modules.

---

## Session 2026-07-28

Supersedes the 07-27 section where they disagree. **11 SCORM packages rebuilt and
uploaded to PALMS (everything except CC09).** CC09 is mid-rework on a WIP branch.

### Two learner-visible bugs fixed, and they shipped

1. **The score slide was silent in four modules.** `quiz-score.html` hardcodes
   `../assets/audio/vo/Congratulations.mp3` and `FailResponse.mp3` — `vo/` root,
   never `vo/pre-made/`. CC03, CC06 and CC07 kept those files only under
   `pre-made/`, and CC12 had them nowhere. The files now exist at `vo/` root in
   every module.
   **Why it went unnoticed:** `audit-module.js` `findAsset()` searches a candidate
   list that *includes* `vo/pre-made/`, so the audit reported the asset present
   while the browser 404'd. A clean audit report is not evidence the audio plays.
2. **Pass and fail panels rendered simultaneously.** CC05/CC07/CC08/CC09's compiled
   score slides carried an inline `style="display:contents;"` on *both*
   `.score-panel--pass` and `--fail`, which beat the stylesheet's
   `.score-panel { display: none }`. Learners saw "Congratulations! You have passed"
   directly followed by "Practice makes perfect… try the Final Quiz again". The
   templates were always correct — this was drift in the compiled slides.

Verified inside the uploaded zips: both mp3s present in all 11, every score slide's
reference resolves, and zero packages still contain the inline-style bug. CC01 and
CC05 reference `vo/pre-made/` and those files are in their zips, so they play.

### Dashboard

- **Adjust Image saves never reached the slide on locked modules.** It saved
  `Card-Image-Position-<Label>` correctly, then called `/api/compile`, which runs an
  unscoped `generate-slides --force` — refused outright by `storyboard/.no-regen`.
  So framing sat in the storyboard while the slide kept `--img-pos: center`. Fixed
  two ways: the three **slide-scoped** compiles now pass `--unlock`, and Adjust
  Image calls `/api/compile-single` with its own slideId. The three **global**
  force-compile paths were deliberately left locked.
- **Set Image wrote a field the template never reads.** `card-explore` reads
  `Card-Image-<Label>`; `tile-explore` reads `Image-<Label>`. Both emit
  `data-card`, so the dashboard couldn't tell them apart. `cardFromEl()` now
  detects the grid container (`#tile-row` vs `#card-grid`).
- **Test Pass / Test Fail** buttons on the preview toolbar, shown only on a score
  slide.

> **A running `dashboard-server.js` holds the old code.** Restart it after pulling
> or none of the server-side fixes apply. This cost hours of confusion today.

### Player

`?score=` fakes a final-quiz result: `80`, `80%` or `4/5`. Percentages are
**floored** — most modules serve 5 of 10 questions, so scores land on 20% steps and
rounding made `?score=79` pass. Inert without the param. `?dev=1` and
`?slide=<id>` already existed, undocumented.

### Templates

- **step-sequence**: step copy is now wrapped in `.step-panel` so the frosted-glass
  CSS applies — the styles were there, the wrapper was not. Step audio path
  zero-padded so `STEP-01`…`STEP-NN` resolve (CC02/CC03/CC06/CC08/CC09/Template were
  unpadded, so step narration had never played there). Attention pulse on the Next
  arrow after the intro VO, ported from `engine`.
- **drag-match** (all three variants): interaction stays locked until the intro
  narration actually ends. It previously unlocked **300ms after load**, waiting on a
  `player-intro-state` message the player never sends. Also
  `.match-zone.is-locked` had `pointer-events: auto` — a rule named "locked" that
  enabled interaction.

### Linter — three new/changed rules

- **BODY** — tab/accordion/hotspot panels with no `Item-<Label>-Body`, plus the
  legacy `Tab-Body-<Label>` spelling the parser ignores. Does **not** apply to
  card-explore/tile-explore, which carry copy in `*-Bullets-*`.
- **STEP** — step-sequence slides with VO but no `Step-Title-<N>`, which compile to
  "Step 1 of 0".
- **S12** now aliases `tile-explore` → `card-explore`, so alternating the two no
  longer evades the no-repeat rule.

45 legacy `Tab-Body-<Label>` fields renamed to `Item-<Label>-Body` across 8 modules.
Their slides already carried the right copy, so no recompile was needed.

### The docs contradict the parser — trust the parser

| Doc says | Parser actually reads |
|---|---|
| §4.12 `Step-NN-Title` / `-Sig` / `-Bullets` | **`Step-Title-<N>`**, **`Step-Body-<N>`**, no Sig field |
| §4.8 tab body | **`Item-<Label>-Body`** |

Every other module already used the correct spellings; CC09 was the outlier.

### Image aspects — three were wrong. Measure, don't trust.

| Template | Was declared | Measured in the player at 1920×920 |
|---|---|---|
| `tab-panel` stage | 16:9 | **1920×691 ≈ 2.78:1** |
| `accordion-content` rail | 16:9 / 4:5 | **680×920 = 3:4** |
| `drag-match-left/right` | 4:5 | **690×920 = 3:4** |

Also measured: card-explore cards are 576×635 (3 cards) or 428×635 (4), both
`object-fit: cover`, centre crop. Method: load the slide in the player, read
`getBoundingClientRect()` on the image's container.

**`image-repo/image-catalog.json` has 483 captioned images** with dimensions,
aspect and tags. Search it before generating — three CC09 images came from it today.
Note `image-repo/` is **not a git repo** and does not sync between machines.

### CC09 — on branch `wip/cc09-2026-07-28`, do not merge blind

The module contains **two versions of the same course**. `1S01–1S15` is a complete,
well-formed module. `1S16–1S23` is the RECOVERED STUB block — the originals,
reverse-engineered after the overwrite incident and appended to the *end* of the
storyboard, which is why **8 content slides sit after the final quiz and score
slide**. No other module has any. 23 content slides vs 11–16 elsewhere.

Fixed: narration re-matched to slides for 1S06–1S14 (all were 2–3 positions out —
the storyboard was consolidated and VO regenerated, but the slides were never
rebuilt); 1S07/1S10 step content authored; final-quiz slides rebuilt (they were from
06-01, built by an older modal-style template); 1S09 → `accordion-content`,
1S13 → `accordion-content` (S12), 1S11 → `drag-match-right`, 1S15 → `closing`;
captions corrected for Whisper mis-transcriptions (`France` → `Franz's`,
`our ACE` → `RACE`, `Porsha` → `Porsche`, 16 fixes across 13 files, timing preserved).

**Open:** whether to cut the redundant `1S16–1S23` block — recommendation is cut
six and relocate 1S16/1S19, the module's only `scenario-branch` slides and its only
branching decision practice. Also: four orphaned 1S09 tile images; `1S21` has no
`Template-ID`; 1S17/1S23 aspect mismatches; the Next-arrow pulse unconfirmed
visually in Safari.

### Not in the uploaded packages

Tonight's template work only reached CC09's compiled slides. The 11 uploaded modules
still lack the frosted step panel, the arrow pulse, and the drag-match intro gate.
None break content or block completion; each needs a recompile + repackage.

### Carried over

CC03 1S05/1S08 have no tab body copy at all — the only genuine BODY findings left.
`placeholders/placeholder.jpg` does not exist in **any** module, so a missing image
renders broken rather than showing a placeholder. CC02 remains the compile hazard;
`npm run package` is safe because `sync-output.js` only copies and never compiles.
CC02 (33), CC04 (3) and CC08 (3) packages carry unreferenced leftover slides —
invisible to learners, worth pruning by clearing `output/course/slides/` and
re-packaging.
