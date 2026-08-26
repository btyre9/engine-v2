# PALMS Modules Notes

Running status of where the Customer Communications modules stand for PALMS.

**Last updated: 2026-08-10**

---

## Where we are right now

All twelve packages are **built, current, and passing preflight**. Nothing is blocked on
our side. The open question is entirely on the PALMS side: what has actually been accepted.

| | Count |
|---|---|
| Modules | 12 |
| Packages built | 12 |
| Passing preflight | **12 of 12** |
| Stale vs source | 0 |
| Confirmed accepted in PALMS | *unknown — needs filling in* |

Preflight was last run across all packages on **2026-08-10**: *"PALMS would accept every
package checked."*

---

## Tasks

- [ ] **Re-upload CC12** — *Your Action Plan*, `Porsche-WBT-CC12/output/porsche-cc12-scorm.zip`,
      53.7 MB, built 08-04, preflight ✅ as of 08-10. Send the zip from `output/` directly;
      do not share the containing folder.

### CC10 — De-escalating Difficult Situations

**"misled" mispronounced as "missile'd"** — reported 2026-08-10.

Cause: the storyboard VO text had been hand-edited to `miss led` (two words) as a
pronunciation workaround. WellSaid ran the two words together, producing "missile'd". The
caption inherited it too, rendering as "missled".

This affects **two clips**, not just the reported one:

| Clip | Slide |
|---|---|
| `1S04-CLICK-Wronged.mp3` | 1S04 — Recognizing the Boiling Point |
| `1S07-TAB-Overcharged.mp3` | 1S07 |

- [x] Restore correct spelling `misled` in `storyboard/course.md` (both lines)
- [x] Add `"misled": "miss-led"` to `storyboard/pronunciation-map.json`
- [x] Verify split: caption text reads `misled`, TTS text reads `miss-led`
- [ ] Regenerate the two mp3s — `node scripts/generate-vo.js --clip <name> --force`
- [ ] Restore word-level captions for those two clips (see hazard below)
- [ ] Rebuild package — `npm run package`
- [ ] Re-run preflight, then re-send

**Hazard — do not run `npm run import-storyboard` to refresh the manifest.** Its VTT step
(`generateVtts`) overwrites unconditionally and writes *placeholder* single-cue VTTs. CC10's
39 captions are word-timed from Whisper; a full import would flatten all of them. Update the
two manifest rows directly, or re-run Whisper captioning afterwards.

The right fix is the pronunciation map, not respelling the storyboard. The map applies to
the TTS text only — captions keep the correct spelling. Respelling in `course.md` corrupts
both.

---

## Module status

Preflight column is the 2026-08-10 run. Sent / Accepted columns need filling in from your
records — I have no visibility into what's actually in PALMS.

| Code | Title | Size | Built | Preflight | Sent | Accepted |
|---|---|---|---|---|---|---|
| CC01 | Expert Technician as Brand Ambassador | 57.7 MB | 08-04 | ✅ | | |
| CC02 | Understanding Today's Porsche Customer | 52.7 MB | 08-04 | ✅ | | |
| CC03 | Behavioral Styles: Reading Your Customer | 68.5 MB | 08-03 | ✅ | | |
| CC04 | Listening Skills That Build Trust | 63.5 MB | 08-04 | ✅ | 08-03 | ❌ rejected |
| CC05 | Asking the Right Questions | 23.6 MB | 08-04 | ✅ | | |
| CC06 | In Person and Phone Communications | 25.1 MB | 08-04 | ✅ | 08-03 | ❌ rejected |
| CC07 | Digital Communication Excellence | 28.9 MB | 08-04 | ✅ | 08-03 | ❌ rejected |
| CC08 | Explaining Technical Issues to Non-Technical Customers | 46.2 MB | 08-04 | ✅ | | |
| CC09 | Addressing Customer Concerns and Objections | 60.6 MB | 08-04 | ✅ | | |
| CC10 | De-escalating Difficult Situations | 32.2 MB | 08-04 | ✅ | | |
| CC11 | Working as a Team — Internal Communication | 30.7 MB | 08-04 | ✅ | | |
| CC12 | Your Action Plan | 53.7 MB | 08-04 | ✅ | | |

Packages live at `<module>/output/porsche-ccNN-scorm.zip`. All are SCORM 1.2, single SCO,
launch `player/index.html`, mastery score 80.

---

## Open items

**The three rejections are unexplained.** CC04, CC06 and CC07 came back rejected on
2026-08-03, but every package on disk passed preflight then and passes now. That points at
the *sent artifact differing from the built one* rather than a packaging fault. Before
rebuilding anything, confirm what was actually attached and how it was transferred.

**Max upload size is still unknown.** It's printed on the content-import form, which isn't
reachable from Brian's account. Needs to be asked for. CC03 at 68.5 MB is the largest
package and the first candidate to hit a cap.

**API access is still blocked.** Needs a service account with web-service privileges
provisioned by a PALMS admin. A PPN SSO session does not authenticate API calls, and an
external contractor cannot self-provision. This is the gate — nothing moves until an admin
does it.

**A local SCORM harness could be built now.** It needs nothing from the LMS. Note it must
expose an `API` object (SCORM 1.2), not `API_1484_11` (SCORM 2004).

---

## Log

Newest first. Add an entry whenever something is sent, accepted, or rejected.

### 2026-08-10
- **Interaction gating — reviewed and deliberately left as is.** Starting from CC10 1S04,
  confirmed learners can click through explore-style cards without listening: only the
  last clip has to play. A stricter version (credit each item on its own clip) was built
  across all seven explore templates, then **reverted** — the final quiz draws 5 random
  questions from a pool of 10 with shuffled answers at an 80% bar, which is a real check,
  and forcing expert technicians through narration they do not need is padding. The rule
  is now documented as intentional in `COURSE-RULES.md` I7, including the conditions for
  revisiting it. **Revisit only if a compliance requirement demands demonstrable content
  exposure independent of assessment.**
- **CC10** — found "misled" mispronounced as "missile'd" in 1S04. Traced to `miss led`
  hand-edited into the storyboard VO text; also present in 1S07. Fixed the source text and
  added a pronunciation-map entry. Audio and captions not yet regenerated.
- Ran preflight across all 12 packages: **all ACCEPT**.
- Confirmed all packages current vs source. (CC12 shows a newer `review/slide-notes.json`,
  but review notes don't ship in the package — not a rebuild trigger.)
- No packages sent this session.

### 2026-08-04
- Rebuilt 11 packages (CC01, CC02, CC04–CC12).

### 2026-08-03
- CC04, CC06, CC07 sent → **all three rejected**. Cause never established; packages on disk
  passed preflight.
- CC03 package built.
- Confirmed Brian's PALMS account has no content-management menu — uploads must go through
  a colleague.

---

## Reference — the things that keep biting

### Upload constraint

Brian's account (PPN login `alibi8i`, TYRE Brian / Porsche Academy) shows only
**My Home | My Learning | Reports**. No upload rights. Packages go to a colleague who has
them, so every test is a round trip and rejections arrive as forwarded screenshots rather
than logs. **Anything checkable locally must be checked locally, before the handoff.**

Before every handoff:

```
python engine/scripts/preflight-palms.py <zip>
```

Paste the output into the handoff mail.

Two warnings that have each already cost a cycle:

- **Verify the exact file being sent**, not the one sitting in `output/`. That's the
  leading theory for the 08-03 rejections.
- **Tell the uploader not to download a shared *folder*** from OneDrive or Teams. That
  wraps the zip inside another zip and reproduces the "not a valid SCORM" error.

### Rejection causes

| Cause | Symptom |
|---|---|
| `imsmanifest.xml` not at the **zip root** | "not a valid SCORM, AICC, IMS or Tincan content package" |
| Blocked extensions (`.svg` and others) | A *different* message about suspicious filenames / security risk |
| Nested zip (folder downloaded from OneDrive/Teams) | Identical to the manifest error |
| Git LFS pointer stubs instead of real files | Package builds but assets are missing |

Two separate gates, two different messages, easily confused. Read the screenshot carefully
before assuming which fired.

### Platform

NetDimensions EKP, rebranded **PeopleFluent Learning**, version **25.02.5**, at
`https://ppn.porsche.com/palms_nts/servlet/ekp?TX=...`, auth via PPN SSO → PingOne/PingID.

When searching docs, search **NetDimensions / EKP** alongside PeopleFluent Learning and
quote v25.02 — searching "PeopleFluent" alone lands on the wrong product.

`cmi.suspend_data` is capped at **4096 characters** in SCORM 1.2, not the 64 KB of SCORM
2004. Real failure mode for bookmark data on longer modules.

Fuller background: `Claude-Information-Docs/PALMS-LMS-integration-handoff.md` in the PCNA
OneDrive.
