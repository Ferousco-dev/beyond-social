# One path for video

Decided 23 Dec 2026. The app had about nine ways to make a video, each with its own rules, and the output drifted: faces changed, each long part was one 15 second take, and every brand got the same messy look. A business ad and a short drama are the same job at different lengths, so both go through one path.

**Cast, Script, Shots, Clips, Edit**

| Step | What it is | State |
|---|---|---|
| 1. Saved cast | Drawn people and places are saved, so they stay the same | done, not yet tried with a paid render. Saved across restarts, copied into our own storage, shown on the Assets page to rename or remove |
| 2. One shot planner | Shots of 2 to 5 seconds, planned together | done, not yet tried with a paid render. One set of shot rules; each part of a long video is filmed as 2 to 5 short cuts. The unused storyboard planner is deleted in step 8 |
| 3. Review screen | The cast and every shot are shown before credits are spent | done for long videos, not yet tried signed in. Pick a saved cast member, read and change each shot and line, then confirm |
| 4. Clips from the cast | Clips made from the saved cast pictures, short clean prompts | done for Kling 3.0, not yet tried with a paid render. A cast shot says only what happens and the light; no prompt asks for flaws |
| 5. Stricter check | A bad clip is caught and only that part is made again | done, not yet tried with a paid render. The check compares each clip with the cast photo and no longer passes on doubt |
| 6. One sound track | One voice take runs across the cuts | voice done, not yet heard on a paid render. A quiet room made in the browser now runs under any video with a voice, with fades at joins and one voice level in the export (24 Dec). Real room sound from the model still waits on the owner (it costs more credits) |
| 7. Series | Episodes share one cast. This is the drama feature | built, not yet tried signed in. Needs migration 072 on the live database |
| 8. Retire the old paths | Move each onto this path, then delete it | started: the unused storyboard planner is deleted. The rest waits on the owner, see "Step 8" below |

## What was wrong (read of the code, 23 Dec 2026)

- The drawn face lived in server memory. A restart, a failed drawing, or 12 drawings in an hour meant a new face or words only.
- Each long part is one uncut take of up to 15 seconds.
- Each shot is rewritten by Gemini alone, without seeing the other shots.
- The rewrite uses one recipe for every brand: clutter, blemishes, unreadable branded objects, people glancing away.
- Form labels such as "Objective:" and "Part 2 of 4" reach the video model.
- Each part has its own voice call; if any part speaks, the other clips are silent.
- Changed 24 Dec 2026: a planned part with words is now filmed speaking by the video model, with the picked person's saved voice sent along when there is one. No separate voice call for those parts. Not yet seen on a paid render.
- The clip check is told to pass when in doubt and never compares faces across parts.
- Three shot planners, two long-video planners and two prompt rewriters disagree on limits.
- Routes with no caller in the app: `/storyboard`, `/compose/rewrite`, `/compose/edit`, `/workflows`, `/conversations`.

## Limits of step 1

- A cast member is tied to the exact words of its look. Changing the words draws a new person. Steps 2 to 4 fix this by letting a shot name a cast member.
- People cannot yet pick a cast member when starting a video, or draw one on purpose. That comes with the review screen (step 3).
- Removing a cast member forgets them but leaves the two picture files in the person's storage until their account is erased.
- The 12 drawings an hour cap and the 15 minute wait after a failed drawing are unchanged.
- Not tested with a paid render, and no end to end test yet.

## Limits of step 2

- The cuts are planned by the same model call as before, with one more field. A plan with bad cuts falls back to one take for that part, as it did before.
- A part said to the camera stays one take, because lip sync needs one. So does the person's own footage.
- Each cut is still rewritten on its own by the prompt writer before it is filmed. Step 4 replaces that with short, clean prompts.
- Parts are still up to 15 seconds and are still joined in the editor. Only what is inside a part changed.
- Not tested with a paid render, so how the model handles the cuts has not been watched.

## Limits of step 3

- Only videos made in parts (over 15 seconds, with a look) have a plan to review. A single short clip, a talking video and a conversation confirm as before.
- The cast row shows only when no picture or footage is attached, because an attached picture decides the look instead.
- Shot lengths cannot be changed on the review, only what each shot shows and says.
- If the planner has no answer, the video is still made, cut evenly, with nothing to review.
- A cast member cannot be drawn on purpose yet; they are still saved as a side effect of a video.

## Limits of step 4

- The short shot is used where the cast pictures are sent, which today is Kling 3.0. Kling 4.0, Seedance and HappyWan still use the long recipe.
- A short clip on its own (15 seconds or less) has no saved cast yet, so it still uses the long recipe, now without the list of flaws.
- Not tested with a paid render, so the look has not been watched.

## Voice (23 Dec 2026)

- The words are cleaned into speech, and the voice is sent a delivery that moves (stability 0.4, style 0.25) where it was sent nothing. The script writer is told to write the way people talk.
- The field names come from KIE's documentation for both voice models. They have not been tried with a real request; do one voice test before relying on it.
- Still to do, in step 6 (one sound track): one voice take for the whole video, so the tone does not reset at each part, and room sound under the voice. KIE's voice has no way to carry tone from one request to the next.
- The newer voice model (Eleven v4) is already a switch in Admin, Video settings. It usually sounds more natural and acts tags like [laughs].

## Limits of step 5

- Only the bad part is made again, not one cut inside it: the video model makes a part's cuts as one clip.
- A part is still made again once at most. If the second try is also bad, the better of the two is kept and its credits returned.
- A stricter check means more parts made twice, which costs us more and takes longer.
- Not tested with a real clip, so how often the check now fails a clip is unknown.

## The long video that stopped (23 Dec 2026)

A 39 second video on the live site ended with two of three parts missing and the line "The video could not be finished." The live database cannot be read from this machine, so the exact cause was not confirmed. From the code, a part is dropped only after its job fails three times, and a job fails when KIE fails the task, or when it is still not finished after 30 minutes. KIE's log showed two 13 second tasks still running, which fits the 30 minute limit. Nothing was kept about why, and the message did not say which parts. Both are fixed: the message now names the parts and the reason, and each failed try is logged ("long video: clip failed", with the job and reason) so the next one can be read in the server logs.

Still open: a part that runs out of time is made again from nothing while KIE may still be making the first one, which pays KIE twice. Decide after the next failure shows the real reason.

## Limits of step 6

- One take covers a run of parts heard over the pictures. A part said to the camera still has its own take, because its lips are synced to it, so the voice can still change a little going into and out of those parts.
- The take is laid from the first part of its run to the last. The words are planned to fit, but nothing stretches the voice, so a take that runs long is cut at the end of its run.
- Real room sound from the model is not built; a quiet room made in the browser stands in for it (24 Dec, see PROGRESS.md). Kling 3.0 only makes sound when asked, that costs more credits per clip, and it may add speech of its own. Kling 4.0 clips already carry quiet room sound.
- Videos started before this change keep their voice per part.
- Not heard on a real video.

## Series (step 7)

A series is a name, the look of its cast, and a short note for each episode. On Configure video there is a Series row: pick a series, or name a new one.

- Picking a series sets the video's look and shape to the series' own, so the saved cast is used again. When Generate is pressed the script is written again as the next episode, from the notes of the last six episodes.
- A new series is saved when its first video starts, with that video's look.
- Each started video leaves a note (what it was about) and gets the next episode number.

## Limits of step 7

- Needs migration `072_series.sql` on the live database. Until it runs, the Series row shows only "New series" and saving one does nothing; videos are made as before.
- There is no screen yet to rename or remove a series, or to see its episodes. The server can remove one.
- An episode's note is the idea the person typed, not a summary of the finished script.
- Changing the shape (9:16, 16:9, 1:1) after picking a series draws a new cast, because a cast is saved per shape.
- A series only keeps the face the same for videos made from a look. A video started from a photo or an avatar is recorded as an episode but brings its own face.
- Not tried signed in, and the next episode's script has not been read from the real writer.

## Step 8: what is retired and what is left

Done (23 Dec 2026): the storyboard planner (`server/internal/storyboard`, `POST /api/v1/storyboard`, its credit action) is deleted. Nothing in the app called it. Its price row stays in the database, unused, until the owner says to remove it.

Done (23 Dec 2026, on the owner's word): the routes nothing in the app called are deleted with their handlers and server wiring: `/compose/rewrite`, `/compose/edit`, `/workflows` and `/conversations` (14 routes). The workflow worker and the chat's job observer no longer run.

Left:

- The code behind those routes is still in the repository, unused: `server/internal/orchestrator`, most of `server/internal/chat` (its script writer is still used by Live Avatar), and `server/internal/videoedit`. Their database tables and price rows are untouched. Deleting them is a follow-up.
- The browser's own long-video cutter (`planLongVideo` in `client/src/features/generate-form/long-video.ts`). It is the fallback when the server planner fails, and the only planner for a long video with no look.
- The two other kinds of video, talking (avatar) and conversation, still have their own start code and do not use the saved cast, the shot review or series.

## A person you pick (23 Dec 2026)

A person picked from your own photos now takes the same route as a saved cast: their photo and one scene drawn from it are sent with every part, so they are in every shot, and the finished clip is checked against the photo. See RULE.md CAST-28 to CAST-30. Not yet proven on a paid render.

## Property tours on Seedance (24 Dec 2026)

The product is narrowed to property agents. The road for a home from photos:

1. On Assets the agent files a face, a voice and the places in one group, and presses "Make a video" on it.
2. They answer "What do you want?". The places are named to the planner in order, by the label each was saved under.
3. Each place is its own part. On a Seedance model the part is sent the agent's real photo, that place's real picture and the agent's voice.
4. Gemini picks the Seedance model per shot when Admin is set to "Gemini picks".

A real video of the home is not remade: it plays as it is with the agent over it.

Pictures of one room (same name before the comma) share one part. In the editor chat a scene can be made again in another picture.

Limits: untested with real money, and no reference video (see PROGRESS).
