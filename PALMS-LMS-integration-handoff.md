# PALMS / PeopleFluent LMS — Integration + SCORM Checker (handoff)

**Started:** 2026-07-29 (work laptop, user `ALIBI8I`)
**Goal:** (1) determine whether Porsche's PALMS LMS exposes an API we can read from and write to, (2) build a local SCORM package checker that replicates how PALMS runs modules, so WBT builds can be validated without the upload-and-wait-for-someone-else loop.

## To resume

Paste this into Claude Code at home:

> Read `Claude-Information-Docs/PALMS-LMS-integration-handoff.md` in my PCNA OneDrive and pick up where we left off.

> **Read the [2026-08-03 session](#session-2026-08-03--08-04-windows-laptop) at the end of this file first** — it
> is the current state. It answers two of the three open questions below, adds a
> working preflight checker, and corrects the "SCORM checker needs building from
> scratch" assumption (a harness already existed and nobody knew).

---

## Confirmed findings

**The platform is NetDimensions, not "PeopleFluent" generically.**
- Entry URL: `https://ppn.porsche.com/palms_nts/servlet/ekp?TX=WIDGETCONTAINERPAGE`
- `ekp` = Enterprise Knowledge Platform (NetDimensions). NetDimensions was acquired by PeopleFluent / Learning Technologies Group in 2017 and rebranded **PeopleFluent Learning**.
- **Version: 25.02.5** — confirmed from cache-busting query strings on every asset (`.../nd/fresco/javascript/...?25.02.5`). Quote this exact version when requesting documentation.
- Front end: server-rendered pages, transaction-based routing via `TX=` params, jQuery 3.5.1 + jQuery UI 1.13.3. Asset root: `/palms_nts/nd/fresco/`.
- Auth: PPN SSO → PingOne / PingID (`authenticator.pingone.eu/pingid/ppm/auth`), username-first flow.

**Why the lineage matters:** the API surface and the SCORM player internals are NetDimensions', so search NetDimensions/EKP docs as well as PeopleFluent Learning docs. Generic "PeopleFluent" guidance may point at the wrong product.

**`TX=` transactions observed linked from the home page:**
`WIDGETCONTAINERPAGE`, `TABLISTSESSIONS`, `LISTUSERCERT`, `FramelessCatalogSearch`, `STRUCTUREDCATALOG`, `SESSIONCAL`, `LISTREPORT`, `DISPLAY`, `LOGOFF`

**Account context (Brian Tyre, Porsche Academy):** overall training status "Behind". Enrollments: PCNA Learning Path 2026 Q3 (`USLP-000033`), Customer Communications WBT Pre-Reqs (`USPTZA213-2021-001`), PRMS Ticket Assistant "Ticky" (`AGWAZZXX1-2026-004`), Porsche Macan 2024 Model Launch (`AGWAMH241-2024-001`), P000 WBT Package (`USPTSAXX1-2024-001`).

**Minor note:** timestamps render in `GMT+01:00`, so the account timezone is set to Europe rather than US. Due dates may read a few hours off.

---

## Blocker hit

Two read-only DOM inspections were **blocked by Claude Code's safety classifier**, not by Porsche:
1. Reading the Launch button's form `action` + hidden params (this is what reveals the SCORM launch URL)
2. Enumerating `TX=` transaction names

Reason: running arbitrary JS inside an authenticated corporate session is the shape of thing the sandbox blocks. No workaround was attempted.

**Three ways past it — pick one:**
- **a.** Add a Bash permission rule for `wmux browser eval` (`/permissions`, or the `update-config` skill)
- **b.** Run the inspections manually — type `! wmux browser eval "..."` in the session so output lands in the transcript
- **c.** Skip live inspection; build the harness against the SCORM spec, add PALMS-specific fidelity later

Option **c** loses nothing essential — it's slower to reach exact fidelity but has zero access questions.

---

## Assessment: the two halves have very different difficulty

### API integration — a permissions problem, not a technical one
Almost certainly **yes, an API exists** (NetDimensions has long shipped SOAP web services, with REST in later releases, plus batch data-import for bulk user/enrollment/completion records). But using it needs:
1. A **service account** with web-service privileges — PPN SSO session will *not* authenticate API calls
2. Possibly IP allowlisting on Porsche's side
3. The API guide for **v25.02**

As an external contractor Brian likely cannot self-provision any of this. **This is the gate.** Endpoint paths were deliberately *not* guessed from memory — get the real doc.

### SCORM checker — buildable now, needs nothing from the LMS
A local harness is:
- A page hosting the module in an iframe
- A JS object exposing the API the content looks for — `API` (SCORM 1.2) or `API_1484_11` (SCORM 2004) — with `Initialize / GetValue / SetValue / Commit / Terminate / GetLastError`
- A strict data model behind it that rejects out-of-spec calls, logs every call, and enforces the limits that actually bite: `cmi.suspend_data` length caps, sequencing/completion rules, whether `lesson_status` is set before exit

Catches most "it broke in the LMS" failures — bad manifests, wrong SCORM version, missing status commits, suspend_data overflow — with zero uploads.

---

## Open questions

1. **Which SCORM version do the modules target?** 1.2 or 2004 (which edition)? Determines the whole harness shape. Checkable offline from `imsmanifest.xml` in the WBT template — no permissions needed.
2. **Is there a route to a PALMS administrator?** One email confirming "are web services enabled on our instance, and can we get a service account" saves weeks.
3. **Which live-inspection option (a/b/c) above?**

**Parked until Q2 resolves:** the data gathering/pushing app. If web services are disabled, the design changes completely — scheduled file-based imports instead of live calls — and building the wrong thing is the risk.

---

## Environment notes

- Work laptop: `G:\My Drive\...` and `C:\Users\ALIABI8I\Documents\Porsche-WBT-Template\` were **not mounted/present** this session. Only `C:` exists. The Claude working-dir list has accumulated paths across several machines (incl. some macOS-style `C:\Users\home\Library\CloudStorage\...` entries) — don't assume they resolve.
- Real and present: `C:\Projects\Porsche-WBT-CC08` — git repo, remote `https://gitlab.com/digimotion/porsche-wbt-cc08.git`. Pushing there is the other cross-machine channel if OneDrive lags.
- **Same machine at home?** Just run `claude --resume` from `C:\Users\ALIBI8I` and pick this session — full context, this doc unnecessary.

---

# Session 2026-08-03 → 08-04 (Windows laptop)

Current state. Supersedes the sections above where they disagree.

## First thing to do on the Mac

```bash
cd <engine>          && git pull                 # brings preflight-palms.py (commit f26e738)
python3 scripts/preflight-palms.py --max-mb 100  # run it; expect CC04 FAIL, CC05 stale-zip FAIL
```

`engine` `main` is at **f26e738**, confirmed present on **both** `origin` and `onedrive`.
Nothing else in any repo is dirty or unpushed.

**Every module repo is on a feature branch, not `main`** — check out before comparing:

| Repo | Branch |
|---|---|
| CC01 | `fix/track-storyboard` |
| CC02, CC11 | `fix/tab-switch-lockout` |
| CC03 | `feature/review-comments` |
| CC04 | `feat/dashboard-compat` |
| CC05 | `fix/step-sequence-image-capability` |
| CC06 | `fix/audit-and-storyboard-tracking` |
| CC07, CC08, CC10, CC12 | `fix/audit-sync` |
| CC09 | `wip/cc09-2026-07-28` |

## Answered since 07-29

**Q1 — which SCORM version? `1.2`, all twelve modules plus Template and engine.**
Verified from every `course/imsmanifest.xml`: `<schema>ADL SCORM</schema>`,
`<schemaversion>1.2</schemaversion>`, single SCO, `adlcp:masteryscore` 80,
`href="player/index.html"`. So the harness needs `window.API`, **not**
`API_1484_11`, and the binding constraint is SCORM 1.2's **4096-character
`cmi.suspend_data` cap** — 16× smaller than 2004's.

**Q3 — live inspection? Moot, and the API thread is blocked harder than we thought.**
Logged into PALMS successfully (PPN `alibi8i` → PingID). The account's menubar is
only `My Home | My Learning | Reports` — **no content-management menu at all.**
Brian cannot upload packages; they go to another employee who has the rights. So:
- The content-import form, and the max-upload-size printed on it, are **unreachable** from this account.
- Every packaging question costs a round trip through a person. Local checks are the only fast feedback.
- `wmux browser click` is broken in this build (`@e21` → "Invalid parameters", `e21` → "ref_not_found"). `open`, `snapshot`, `get-text`, `screenshot` work.

**Q2 — route to a PALMS admin: still open, and now the highest-value question.**
Two things to ask, both one-liners: *what is the max upload size on the import
form*, and *are web services enabled / can we get a service account*.

## Built: engine/scripts/preflight-palms.py

Checks a zip against the gates PALMS actually enforces. Takes any path, needs no
repo beside it, exit 1 on any reject — so it can gate a build later.

```bash
python3 scripts/preflight-palms.py                      # every module zip
python3 scripts/preflight-palms.py path/to/one.zip       # the exact file you're about to send
python3 scripts/preflight-palms.py --max-mb 100          # flag oversize
```

**There are two distinct PALMS rejection gates, and they are easy to confuse:**

1. **Container gate** → *"The specified file is not a valid SCORM, AICC, IMS or Tincan content package."* The importer wants `imsmanifest.xml` **at the zip root**, then sniffs for a zip-of-zips, an AICC quad, and `tincan.xml`. Usual cause: zipping `output/` instead of `output/course/`. A truncated upload looks identical.
2. **Extension blocklist** → *"…filename is suspicious, or the type of file extension is configured by your administrator as a security risk."* `.svg` trips this; `inline-svgs.js` exists to inline and strip them. **This is the message in the screenshot's twin, NOT the screenshot itself** — the 08-03 screenshot was gate 1.

**`verify-packages.py` cannot catch gate 1.** It does `n.endswith('imsmanifest.xml')`
then computes a `prefix` and adapts to whatever depth it found. A package with
`course/imsmanifest.xml` passes it and gets rejected by PALMS. Not changed — worth
adding a root check there, one line.

## Findings

- **CC04 has no zip at all** — only a staged `output/course/`, whose 23 `.svg` files are still present, so `inline-svgs` has never run on it. It would fail *both* gates.
- **CC05 has a stale second zip**: `output/porsche-wbt-cc05-scorm.zip` (26 MB, 280 files, 23 `.svg`s) sitting beside the good `porsche-cc05-scorm.zip` (151 MB). Easy to attach the wrong one.
- **Naming trap**: `porsche-wbt-cc03_2\output\porsche-cc01-scorm.zip` — two different files on disk are named `porsche-cc01-scorm.zip`.
- **Four packages exceed 100 MB**: CC05 151.2, CC01 149.8, CC06 110.5, CC02 103.1.
- **CC04's `gitlab` remote points at `porsche-wbt-cc03.git`** — wrong repo. Left alone; `origin` + `onedrive` are both correct, so it's a dormant footgun, not an active break.
- All twelve current, correctly-named zips **pass both gates**, SCORM 1.2, launch resolves, no LFS stubs, no junk.

## Unresolved: why CC04/CC06/CC07 were rejected

Rejected so far: **CC04, CC06, CC07** (user's report; "4 to 5" total expected).
Their *current* packages are clean — CC07 passes at 93 MB — so **the file that was
sent differed from what is on disk now**. CC06/CC07's local zips are July-7 builds;
CC04's does not exist.

The size theory does not hold: CC07 was rejected at 93 MB while CC08 (87 MB) and
CC02 (103 MB) went through.

**To close it, run the checker on the exact zip that was emailed** — not the one in
`output/`. If ACCEPT, the damage is in transfer or upload; if REJECT, the reason
prints in one line.

**Transfer hypothesis worth testing:** if packages are shared as a OneDrive/Teams
*folder* and the uploader clicks Download, they receive a zip **containing** the
zip → manifest one level down → gate 1, exactly the screenshot. Tell them to
download the file, not the folder.

## Correction to the 07-29 assessment

The SCORM harness is **not** unbuilt. `engine/scripts/scorm-test-harness.html`
(17.8 KB) has existed since the initial commit, 2026-06-02, and is substantially
complete: exposes `window.API`, implements all eight SCORM 1.2 methods, error codes
101/301/403/404, read-only (403) and write-only (404) enforcement, `suspend_data`
persistence, and resume detection.

**Its gap: no 4096-character `suspend_data` cap.** Nothing in the file mentions
4096. That is the highest-value single addition — it is the limit that silently
truncates bookmarks in a real LMS and is invisible locally.

## Next steps, in order

1. **Run the checker on an actually-rejected zip.** Ends the guessing.
2. **Ask the uploader** for the max upload size, and warn them about folder-download wrapping.
3. ~~**Add the 4096 `suspend_data` cap** to `scorm-test-harness.html`~~ — still open, harness UI wiring not done yet (see 2026-08-04 session).
4. **Add a root-manifest check to `verify-packages.py`** so the two tools can't disagree.
5. ~~**CC04**: run `npm run package`~~ — done; CC04 now has a package (242 MB), see below.
6. Parked until an admin answers: the API/data-exchange app. **Now higher-confidence — see API research below.**

---

# Session 2026-08-04 (Mac)

## Package state has moved past the 08-03 snapshot

Re-ran the checker (`f26e738`, no code changes needed): **all 12 modules now have a
zip and all 12 pass both PALMS gates.** CC04 is no longer missing a package (242 MB,
built since 08-03). Most module repos are back on `main` with commits like "Stamp
packages with their build" — the branch table earlier in this doc is stale for
everything except CC03, CC04, CC09.

**Found and fixed a real bug**: `preflight-palms.py`'s directory glob
(`Porsche-WBT-CC*`) is case-sensitive, and `porsche-wbt-cc08` — a sibling repo,
same shape, just lowercase — was silently excluded from every "check everything"
run. So the "12 modules" summary the tool printed was actually only checking 11.
Fixed with a case-insensitive `find_module_dirs()`; CC08 now shows up (122 MB,
passes both gates). This means past runs of the checker never actually validated
CC08 — worth knowing if CC08 was ever one of the rejected packages.

## Built: PALMS upload/install simulation, not just the runtime API

The gap this closes: the harness tested the loose `course/` dev tree via
`/index.html`, and `preflight-palms.py` tested the zip's *shape*, but nothing
tested *the actual zip, running*. A package could pass the gate check and still
differ from what gets launched in the harness, because the harness was never
looking at the same bytes.

- **`preflight-palms.py --json`** — new flag, structured output
  (`verdict`/`fails`/`warns`/`meta.{size_bytes,file_count,scorm_version,launch}`)
  per target. Text mode is unchanged. This is now the single source of truth for
  "would PALMS accept this zip," called by both the CLI and the dashboard (so the
  two can't disagree — the thing note 4 above worried about, solved by reuse
  instead of a second implementation).
- **`dashboard-server.js`: `GET /api/palms-import`** — finds the module's actual
  built zip (`output/<slug>-scorm.zip`, the same naming `package-scorm.js` uses),
  runs it through `preflight-palms.py --json`. If PALMS would reject it, returns
  the reasons and stops there. If it would accept it, **extracts the zip** into
  `output/.palms-install-sim/` (gitignored, wiped and rebuilt every call so a
  stale extraction can never linger) and serves it at `GET /palms-sim/*`.
- **`template-paths.js`**: added `preflight-palms.py` to `SYNC_PATHS` so it
  propagates to every module repo via the existing `sync-from-template.js`
  mechanism — no manual per-repo copying needed.
- Tested end-to-end against CC05's real 157 MB zip (temporarily copied the three
  changed files into `Porsche-WBT-CC05/scripts/`, ran the server, hit both
  endpoints, reverted). Import → ACCEPT → extract → `/palms-sim/player/index.html`
  serves 200 with the right content type, path traversal attempts fall through to
  404 (blocked, not served).

**Update, same session**: harness UI wired up. `scorm-test-harness.html` now
defaults to a "PALMS zip" mode — on load (and on Reload/Reset) it calls
`/api/palms-import`, shows a full-width verdict banner (ACCEPT/WARN/REJECT with
size/file-count/SCORM-version, and every FAIL/warn line PALMS's gates produced),
and if accepted launches the iframe from `/palms-sim/<launch>` instead of
`/index.html`. A REJECT blocks the iframe entirely and shows the rejection reason
over the stage instead of silently loading stale content. A "Dev tree" toggle
next to it skips the simulation for fast iteration before packaging. Also added
the 4096-char `cmi.suspend_data` cap to `LMSSetValue` — PALMS-fidelity means
**rejecting** the write (error 405) past 4096 chars, not truncating, so an
overflow is loud locally instead of silently eating the last few hundred
characters of a bookmark in production. A live "Suspend Data" chip shows
current length / 4096, ambering at 80%.

Tested end-to-end against CC05 again (same copy-in/copy-out method): verdict
banner renders, `/palms-sim/player/index.html` loads in the iframe on ACCEPT;
manually corrupted the zip (manifest one level deep) to confirm the REJECT path
shows the exact gate-1 reason and blocks the stage; restored the real zip,
confirmed it flips back to ACCEPT immediately on next Reload.

## API research: Q2 upgraded from "probably exists" to "confirmed, here's where"

Web search against `learning-help.peoplefluent.net` (blocked direct fetch — 403,
likely bot-gated) and `support.peoplefluent.com` (same) turned up real detail via
search snippets and two fetchable third-party sources:

- **The API is real, documented, and versioned per-release.** Version-specific
  online help exists at `onlinehelp.netdimensions.com/<version>/system_administration/developer_tools/about_the_peoplefluent_lms_api.htm`
  — a 23.11 copy was found; a 25.02 copy (our confirmed version) almost certainly
  exists at the same path pattern but was not fetched (direct requests to that
  host reset the connection; don't guess the URL, search for it instead).
- **In-app location**: logged in as an admin, the interactive API docs live at
  **Manage Center > System > PeopleFluent LMS API**. Brian's account has no
  Manage Center menu (confirmed 08-03: only My Home / My Learning / Reports), so
  this needs the same admin contact as everything else — but now the exact menu
  path can go in the ask.
- **Full spec**: "PeopleFluent LMS API Implementation Guide," downloadable from
  the **Customer Community** (a support portal, presumably needs Porsche's own
  support login — not something Brian can self-serve as a contractor).
- **Auth has three modes**: user auth (username+password, HTTP Basic), system
  auth (a global **system key**, configured via `authentication.key` in
  `WEB-INF/conf/ekp.properties` — note `ekp`, matching the confirmed Enterprise
  Knowledge Platform lineage exactly), and no-auth for public endpoints. Source:
  a third-party open-source client, [NetDimensionsApiWrapper](https://github.com/alonrotem/NetDimensionsApiWrapper)
  (.NET), which implements user/organization CRUD (`CreateUsers`, `GetUser`,
  `CreateOrganization`, `AddUsersToOrganization`, etc.) against endpoints shaped
  like `https://<lms-root>/api/organization?id=_ROOT_&recursive=true&format=json`
  — REST-ish, JSON responses. It does **not** implement anything content/SCORM/
  completion-related, which is not proof those endpoints don't exist, just that
  this particular wrapper never needed them.
- **Web services are admin-toggled per instance, default off.** SAP
  SuccessFactors Learning (a rebadge of the same NetDimensions core — same
  vendor lineage) has a support article titled "Enable API Webservices LMS data
  in LMS instance" confirming this is an opt-in instance setting, not something
  live by default. Full article is behind an SAP login; exact property name
  unconfirmed for the PeopleFluent-branded product, but the shape of the ask is
  now concrete: *"is web services enabled on our instance, and if not can it be
  turned on."*

**Net effect on the open questions**: Q2's email to a PALMS admin can now be far
more specific than "does an API exist" — it can name the menu path
(Manage Center > System > PeopleFluent LMS API), the guide (PeopleFluent LMS API
Implementation Guide, Customer Community), and the toggle (web services
enabled/disabled on our instance). Still unconfirmed: max content-upload size,
and whether content/SCORM import specifically is exposed via the API (the
`contentHandler` importer mentioned in passing during search suggests yes, but
wasn't independently verified — worth asking directly).
