# Live-Action Video Prompting — Rules & Playbook

Reusable rules for generating **real AI live-action scene videos** for `video-scenario` slides — the
successor to the stills / `render-image-video` approach in `MOTION-COMIC-RULES.md`. Pairs with
`IMAGE-GEN-RULES.md`: every image prompt here must still follow those brand/accuracy rules.

> Per-module shot lists live in that module's `storyboard/video-prompts-LIVE-ACTION.md`. **This file
> is the model-agnostic ruleset** — how to prompt, not the specific shots.

---

## Workflow — two steps per shot
1. **IMAGE PROMPT** → generate the first-frame still in an image model, **then append the
   `IMAGE-GEN-RULES.md` PROMPT-INJECT block** (below).
2. **VIDEO PROMPT** → load that still as the **first frame** in a video model and animate it.

Design each scene as a sequence of **short, single-speaker shots**, then cut them together. Add
non-speaking **reaction/listening cutaways** to keep the other person present.

## Tools (tested)
| Job | Use | Notes |
|---|---|---|
| Stills / first frames | **Gemini (Omni Flash)**, **ChatGPT Image 2**, or **Nano Banana 2** | All good; with Gemini mind the "prominent people" filter (below) |
| Video (animate) | **Grok Imagine 1.5** — *primary* | Follows blocking + gaze, does synced dialogue; set clip length to **8s** (can go higher); outputs ~**1280×704** → **upscale finals to 1080p** (Topaz etc.) |
| Video (alt) | **Veo 3.1** | Native 1080p/8s, but in testing drifted on blocking and produced gibberish/absent dialogue |

**Recommended pipeline — Google Flow (single tool):**
1. Generate the first-frame still with **Nano Banana 2** (append the PROMPT-INJECT block to the image prompt).
2. Add that image as the **Start frame** for an **Omni Flash** video generation, and paste the VIDEO
   PROMPT. *(Optional: also set an **End frame** ≈ the start frame to hard-lock framing and kill
   drift; on **speaking** shots, verify pinning both ends doesn't weaken the dialogue audio — if it
   does, use **Start-frame-only + the CAMERA LOCK text**.)*
3. **Download each clip named with its proper title** (its shot ID / storyboard `Video-File` name) to
   the computer.

Alternative still generators: **ChatGPT Image 2** or **Gemini (Omni Flash)**.

**Real dialogue audio** comes only from an audio-native video model. If a model produces gibberish
(or silence), treat the clip as silent — **mute it and add the VO in the edit** (TTS or recorded), or
a lip-sync pass. Always verify the spoken words per clip before trusting them.

## Core clip rules
- **≤ 8 seconds per clip.** One beat / one idea per shot. Never combine two shots in one generation.
- **One speaker per shot.** Name who speaks and state the others do NOT — only the speaker's mouth
  moves. This is what keeps lip-sync clean.
- **Gaze is explicit in every shot.** People look at whoever they address. Two-shots = mutual eye
  contact; single-person shots look toward the off-frame partner (state frame-left / frame-right),
  **never into the lens, never into the distance.** (Deliberate exceptions — e.g. an *inattentive*
  character — must be stated outright, including in the first-frame still.)
- **No camera motion — EVER.** Fixed on a tripod. The single most effective phrase is *"the shot ENDS
  on the exact same framing as the first frame"* — it tells the model there's nothing new to reveal,
  which is what stops background warp/hallucination. Keep described motion tiny (a nod, breathing).
- **No music.** Dialogue + low ambient room tone only (negate music with synonyms).
- **No rendered text/UI/watermarks/logos** beyond the approved Porsche marks (see IMAGE-GEN-RULES).
- **Vehicles stay soft, blurred, unreadable, and FULLY CLOSED** — no open hood/bonnet, frunk, trunk,
  doors, or any open compartment (AI can't render them accurately). **Any vehicle lift is BLACK.**

## Character consistency
- Generate the scene's **establishing wide first**, then feed it back as the **identity/reference
  image** for every other angle so faces, wardrobe, and the PORSCHE chest patch match.
- Keep a **locked character sheet** (name, age, build, hair, wardrobe, voice) and reuse it verbatim
  across every shot of that character.

## Gemini "prominent people" refusals — avoid & fix
- **Don't name person-categories.** Words like "celebrity, actor, athlete, politician, public
  figure," or even "not a real/recognizable person," *trip* the filter. Describe plainly: **"an
  ordinary, everyday character."**
- **Avoid tight face-filling portraits.** Use **medium framing with the environment visible**, framed
  as a **"film still / scene."**
- **Over-the-shoulder is the reliable fallback** for a single-speaker close-up: frame the speaker
  **past another person's shoulder** (back of shoulder/hair only, no second face). It reads as a
  scene, clears the filter, and still shows only the speaker's mouth for clean lip-sync.

## CAMERA LOCK block — paste into any video prompt whose background drifts
```
CAMERA IS COMPLETELY LOCKED — fixed on a tripod. It does NOT move, pan, tilt, zoom, dolly, track, orbit, roll, or push in at any point; zero camera movement, no parallax, no cinematic drift. The shot must END on the EXACT same framing as the provided first frame. The background stays frozen and identical — do NOT reframe, reveal new areas, warp, morph, slide, drift, wobble, or regenerate any part of the scene. ONLY the person's face, mouth, and small head/shoulder motion change; every other pixel stays still.
```

## PROMPT-INJECT block — append to every IMAGE prompt (verbatim from IMAGE-GEN-RULES.md)
```
HARD CONSTRAINTS — Render NO incidental or random text, captions, watermarks, UI, or invented signage anywhere in the image; the ONLY lettering allowed is correct Porsche brand marking as described here, spelled exactly "Porsche" (never "Porsha"). VEHICLE BADGING — Any Porsche vehicle MUST carry its correct factory badging: the PORSCHE wordmark and the correct model lettering (e.g. 911, Taycan, Macan, Cayenne, Panamera) in their correct factory positions (typically across the rear), correctly spelled and accurately shaped, sized, and placed as on the real current production model; and WHEN THE FRONT of the vehicle is shown, the round Porsche crest on the nose/hood, accurately sized and placed. Never invent, misspell, or garble a badge, crest, or model name. UNIFORM BADGING — A technician in the bib-overall uniform wears a single PORSCHE wordmark in Porsche Racing Red on a black rectangular chest patch; a technician in the all-gray uniform wears no logo. A single Porsche wordmark may also appear once on a background wall. Render no other logos, sponsor patches, numbers, or non-Porsche marks. ACCURACY — If a Porsche vehicle appears, its proportions, body panels, panel gaps, lighting signature, wheels, brakes, badging, and part placement must be accurate to a real current production model; never invent trim or bodywork. Show every vehicle FULLY CLOSED — no open hood/bonnet, frunk, trunk/tailgate, doors, fuel flap, or any open compartment (AI cannot render open compartments accurately). If a dealership, showroom, service reception, or workshop appears, it must look like a real, correctly-equipped current Porsche facility: bright and spotless, large-format light-gray tile floors, white walls, slim round brushed-metal columns, recessed/linear lighting, vehicles spaced apart. ANY vehicle lift, lift post, or overhead service column is BLACK (never red, yellow, or blue); retractable hose/cable reels may be red. People wear clean, appropriate workwear and PPE; a Porsche technician wears one of the two approved technician uniforms and any service advisor wears the advisor business attire, exactly as described in the prompt. Photorealistic, physically plausible, professional editorial quality.
```

## Reusable shot templates (fill in the brackets)

**IMAGE PROMPT** (single-speaker / reaction shot; append PROMPT-INJECT after):
```
A photorealistic cinematic film still, 16:9, from a training video scene in [SETTING — e.g. a bright, spotless Porsche service bay: light-gray tile, white walls, slim brushed-metal columns, a black two-post lift with a red hose reel], all softly out of focus. Natural lighting, shallow depth of field, muted cool grays and charcoal with a single Porsche Racing Red #D5001C accent. Medium shot, from a short distance, of [CHARACTER — ordinary, everyday description + wardrobe; technician = red crew shirt under gray bib overalls with the PORSCHE wordmark in Racing Red on a black chest patch as the only logo], at a slight three-quarter angle toward frame-[LEFT/RIGHT]. [EXPRESSION / ACTION]. Looking toward [the off-frame person] at frame-[LEFT/RIGHT] with steady eye contact (not into the lens, not into the distance). Mouth [closed if listening / slightly open mid-sentence if speaking]. Background heavily blurred; any vehicles soft, dark, unreadable; any lift black. No words, numbers, captions, watermarks, UI or logos other than the PORSCHE chest wordmark. Ordinary, everyday character; photorealistic, professional editorial quality.
```
*(For a close-up that Gemini refuses: reframe over-the-shoulder — "Over-the-shoulder framing from just behind [other person] at the [left/right] foreground, only the back of their shoulder and hair, no face visible, looking across to [speaker] …")*

**VIDEO PROMPT** (load the still as first frame):
```
Use the provided image as the EXACT first frame and animate it as a single 8-second photorealistic live-action shot (about 8 seconds, no longer). Keep the SAME [character] — identical face, wardrobe, framing, lighting and heavily-blurred background. Do not change the style or make it animated, cartoon or 3D; do not sharpen the background; keep any vehicles soft and unreadable and any lift black.
[ONLY ONE PERSON is in this shot — X; he/she does NOT speak]  — OR —  [ONLY X speaks, out loud and lip-synced: "…LINE (fits in ~8s)…". The other person does NOT speak, mouth closed.]
Motion (subtle): [small beat — nod / brow lift / gesture], steady eye contact toward [off-frame person / frame-side].
CAMERA IS COMPLETELY LOCKED — fixed on a tripod: no pan, tilt, zoom, dolly, track, orbit, or push-in, no parallax or drift; the shot ENDS on the exact same framing as the first frame; the background stays frozen and identical — do NOT reframe, reveal new areas, warp, morph, slide, or regenerate any part of it. Only [X] moves.
AUDIO: [X's voice, clear and lip-synced / room tone only] over low ambient room tone. NO music — no music, no score, no soundtrack. 16:9. Photorealistic, professional editorial quality.
```

## Assembly & wire-up
- Cut single-speaker shots in sequence; trim heads/tails so each line lands cleanly.
- Export finals to `course/assets/video/` under the **storyboard's `Video-File` names**; the
  `video-scenario` slide picks them up with no code change (dual-clip = `data-file-a` / `data-file-b`).
- **Upscale to 1080p** if the model output is smaller than the 1920×920 slide canvas.
- Video-scenario slide behavior (pause-questions, feedback VO) lives in
  `scripts/templates/video-scenario.html`.

## Closed captions
The `video-scenario` player supports **toggleable CC**: it auto-loads a `.vtt` sitting **next to the
video with the same basename** (e.g. `Active-Listening-Full.mp4` → `Active-Listening-Full.vtt`) as an
HTML5 `<track>`, and shows a **CC** button in the controls (off by default; persists across clips;
switches per clip on dual-clip slides). No per-slide wiring — just drop the matching `.vtt` beside
the video.

Generate captions locally (no data leaves the machine) with **whisper.cpp**:
```
ffmpeg -y -i VIDEO -ar 16000 -ac 1 -c:a pcm_s16le /tmp/a.wav
whisper-cli -m ~/.cache/whisper.cpp/ggml-base.en.bin -f /tmp/a.wav -ovtt -of "<video-basename-no-ext>" -ml 64 -sow
# then strip whisper's leading space per cue line:  perl -i -pe 's/^ //' <basename>.vtt
```
`-ml 64 -sow` gives clean line-by-line cues. Save the `.vtt` next to the video (CC04 uses
`assets/video/`, CC05 uses `assets/vid/`).

## Troubleshooting
| Symptom | Fix |
|---|---|
| Dialogue is **gibberish** or silent | Video model isn't scripted-audio-capable → mute + add VO in edit (or use an audio-native model). Verify words per clip. |
| **Background drifts/warps** | Camera movement — paste the CAMERA LOCK block; add "ends on the exact same framing as the first frame"; shrink the described motion. |
| Gemini **"prominent people"** refusal | Remove person-category words; use medium framing / "film still"; reframe **over-the-shoulder**. |
| Character **won't stay disengaged / wrong pose** | The **first frame is the lever** — bake the pose/gaze into the still; prompt negatives alone are weak. |
| **Feedback VO overlaps** next clip / persists after pause | Slide-template issue — the video-scenario template stops feedback audio on play/pause/continue. |
| Face **doesn't match** other shots | Feed the scene's establishing-wide still as the identity/reference image. |
