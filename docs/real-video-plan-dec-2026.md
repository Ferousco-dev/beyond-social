# Real-looking video: the plan (16 Dec 2026)

Research notes behind this plan are in `research_notes/Real video deep dive Dec 2026/` (kept out of git). Nothing here has been tested with a paid render.

## Why our videos look fake today

1. A 60-second video is 4 parts of one uncut 15-second take each. Real videos cut every 2 to 5 seconds, and one slow action stretched over 15 seconds looks floaty.
2. Each part is planned on its own, so light, camera and colour change between parts.
3. The person's look is held in server memory and a failed picture falls back to words alone, so the face can change between parts.
4. An attached picture is the first frame of every part, so each part jumps back to it.
5. When any part has speech, every scene clip is silent: no room sound under the voice.
6. The opening still is drawn from the raw brief ("Objective: ... Target audience: ..."), and talking parts carry "Part 2 of 4" text into the prompt.
7. The clip check is told "when in doubt, do not mark it broken" and looks at 1 frame a second at the lowest detail.
8. Picked items (face, product, place) each start their own clip, never one shot together.

## What the leaders do (Higgsfield, Flow, Kling, Seedance, Arcads, HeyGen)

- Make the person in stills first, then send the same pictures with every clip. Prompts describe movement and camera only, never the face.
- One look for the whole video: camera, lens, one named light, colour, clothes and place, written once and pasted unchanged into every shot.
- Phone words, not film words: "shot on a phone at arm's length", handheld sway, ordinary room, one window light, visible skin texture. Never "cinematic", "8K" or "hyperrealistic".
- Short shots, one simple action each, hands still or out of frame.
- Real room sound under every voice. Logos and label text added in the edit, never drawn by the model.
- The product and outfit are placed into a still first, then animated.
- Draft cheap, finish sharp: upscale and add light grain last.

## Fixes, in order

A reviewer agent checked fixes 1 to 8 against the code before any were built. Built on 16 Dec 2026, each with a test that failed on the old code:

| Fix | Status |
|---|---|
| Shots per clip capped at Kling's documented 5 (was 6), and `@person` written after the shot text as Kling's docs show | Built |
| Still and talking prompts drop brief labels ("Objective:", "Target audience:", "Part 2 of 4") so they never reach a picture | Built |
| The director asks for one named light source, not "mixed colour temperature" | Built |
| Every shot and every part of a video carries the same look line and one named light, picked once per video | Built (a small version of "one look per video") |
| The clip check judges the prompt the model was actually given; a remake's director is told what went wrong, the video model never is | Built |
| Backup Gemini model points at `gemini-3.6-flash` (Google retired `gemini-3.5-flash`) | Built |

Waiting, with the reason:

| Fix | Why it waits |
|---|---|
| Cut each 15-second part into 2 to 4 shots | Multi-shot with a kept person has never run live; build behind an admin switch, then one paid test |
| A Gemini-written shot bible per video | Needs the planner, the site and the parts data to carry it; the shared look line covers most of it for now |
| An attached picture opens part 1 only | Without the identity pack (fix 9) later parts would show a stranger |
| Speech fits the cut (2.5 words a second, never trim a voice) | A tighter limit makes more plans fail; the fallback must stop speaking with random voices first |
| Stricter "AI look" score in the check | A stricter check costs real money in remakes; calibrate on real clips first |

Paid fixes (need one test render each, owner approves the credits first):

| # | Fix | Rough cost |
|---|---|---|
| 9 | Identity pack saved with the video (face, close-up, product, place) and sent as tagged Kling references to every part; stop instead of guessing when a picture fails | +$0.09 to $0.18 |
| 10 | A checked opening still for each part | +$0.36 per 60 s |
| 11 | Chain parts: part N's last frame opens part N+1 | $0, slower |
| 12 | Room sound under voice-over, level loudness, short audio fades at joins | +$2.40 or $0 with a room-tone bed. The $0 version was built on 24 Dec 2026 (see PROGRESS.md); the paid one, real sound from the model, is not |
| 13 | Upscale and light grain as the last step | from $0.0075 a second |
| 14 | "Use my things": one still with person, outfit, product and place, checked by Gemini, then animated with every item as a reference | +6 to 12 credits |

First paid test to run, when approved: HappyWan against Seedance 2.5 against our Kling 3.0, all from the same picture of one person, 30 seconds, talking to a phone. HappyWan and Seedance 2.5 can make 30 to 45 seconds in one go with the same face, which would remove stitched parts.

Built for that test (16 Dec 2026): both models can be switched on from the admin pricing page, alone or as "Gemini picks", once each has a real price. Clips are still at most 15 seconds; making a whole long video in one 30 to 45 second clip is the next step after the test picks a winner.

## Ideas from open source (to fold into the paid fixes)

- When a picture opens the clip, the prompt describes motion and camera only, under about 100 words (Wan's own rewrite rule).
- Every reference image gets one stated job: "image 1 is the face only, image 2 is the product shape and label only".
- Make 2 candidate keyframes and let Gemini pick the more consistent one; only the winner goes to paid video.
- Score each clip from 6 frames plus what was said, and remake only below about 70 out of 100.
- Never pay twice: store the provider task id right after the call, and after a restart check that task instead of starting a new one.
- A cheap ffmpeg pass on every export: slight handheld drift, light grain, slight desaturation, loudness at -14 LUFS, and checks for black, frozen or silent stretches. Needs a paid Render instance for long clips.
- Try-on and relighting models exist on fal.ai, not kie.ai. Adding fal is a new provider and needs the owner's yes.

## Risks to check

- Nano Banana Pro retires in Google Flow on 22 Dec 2026. Check whether kie.ai's endpoint keeps working; Nano Banana 3 is the replacement and costs less.
- Sora and the Veo 3.1 previews are shut down upstream. Check what our kie.ai "Sora" and Veo options now return.
- `gemini-3.8-flash` doubles in price on 1 Jan 2027.
