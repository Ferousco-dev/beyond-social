# Beyond Social — Build Progress

Source of truth: `BEYOND SOCIAL — FULL PROJECT REQUIREMENTS` (PDF, 9 sections).
Stack (confirmed): Next.js + TypeScript frontend, Go backend, Supabase Postgres,
Supabase Storage, Go worker pools, Stripe billing with card and PayNow (Singapore).
Chat-first creation is retired; structured forms are the interface.

## Client's OVERALL list, started 1 Jan 2027 (live 1 Jan 2027)

- Done, 2 Jan 2027: plans changed so each keeps him at least S$80: Starter S$135 for 2,000 credits, Creator S$205 for 4,700, Studio S$319 for 9,400 (`079_plans_keep_80.sql`, reasons in `client-comments-dec-2026/pricing-jan-2027.md`). Next: prices for the extra packs, which are now far dearer per credit than the plans.
- Done: editor. Deleting, shortening or moving a scene closes the gap and takes its words along; scenes are reordered by dragging, lengthened, copied and cut by time. The chat can also reorder, cut out, copy, close gaps, add fades, captions and ready music (RULE UI-41, UI-42).
- Done: editor review fixes. An edit could save a scene a hair before zero, which dropped it on reopening. The speed slider cut voices at every step. Captions now stay on their own voice.
- Done: the reference video's camera. Each shot is now read as one plain order (distance, height, tilt, movement) and sent as the clip's camera. Before, our own "eye level, chest up" was sent beside it. The script page shows it, with "Like the video" to go back to it (RULE VIDEO-85).
- Done: realism without cost. AI clips get slightly quieter colour with the grain, skin is asked for matte with pores, and the sound is of the place shown, not always a home (RULE VIDEO-86).
- Done: a page each for property agents and corporate gifts, linked from the footer and listed for search engines; the pricing page has a main heading (RULE SEO-1). Discover search and Schedule rows no longer squeeze on a phone.
- Done: pricing proposal in `docs/client-comments-dec-2026/pricing-jan-2027.md`. No price was changed.
- Done: a tester who knew nothing of the work followed the client's PDF on practice data. Fixed from it: opening a video no longer saves it again and loses its tick, the homepage video no longer shows a price on captions, the credit history says what credits were spent on, "1 video" reads right, the message when an example cannot play can be read, and the cookie notice no longer covers buttons in the app.
- Found, not fixed: no homepage picture has a person walking through a home since the user's face was taken out; planning a week for a second industry replaces the first; the editor chat keeps its 2 credits when none of its changes could be made.
- The website and the server must go out together: the chat's new edits and the camera reading need both.
- Not checked: a real video from a real reference with the new camera words (it costs credits), the real chat AI choosing the new edits, dragging scenes on a real phone.
- Next: one paid test clip on the owner's word, the client's answer on pricing, a real domain for search.

## Client comments 2, one at a time, started 30 Dec 2026 (live 1 Jan 2027)

- Source: the client's PDF "Beyond Social comments 2": 7 homepage, 13 dashboard, 2 assets page, and overall notes.
- Done: homepage 1, a moving strip of the businesses we suit, under "Free to try. No card needed" (RULE UI-31).
- Done: homepage 2, a new hero video: a property agent goes from one sentence to a captioned home tour, the schedule and the views. Same 51.8 seconds, 1920 wide instead of 1280. Recorded on the practice stack, no credits spent.
- Before it goes live: the client's yes to showing the test agent's face, and to the faint watermark letters on the living room curtain.
- Done: homepage 3, the headline is now the client's: "Real-looking videos, from just a prompt."
- Done: homepage 4, the name under "Why we built Beyond Social" is now "Beyond Web Solutions (Singapore)".
- Done: homepage 5, both Solution cards play a home walkthrough with a person in it, with a fuller text under each, the same length (RULE UI-32). Same clips as the hero, no credits spent, and the same yes needed from the client.
- Done: homepage 6, a section after "Why Beyond Social" with the usual way beside ours: time, money, camera nerves, knowing what works, and posting every week (RULE UI-33). Written for every kind of business.
- Done: homepage 7, every picture in "How it works" and the feature cards has a person showing a home or talking to camera, from our own clips (RULE UI-34). Two pictures are new stills of today's app. Results wording now says YouTube, the only platform that shares numbers today.
- Homepage list finished.
- Done: dashboard 1 and 2. The question is now "What industry are you in?". "Your week" is written from the most watched TikTok videos in that industry and country, and each idea shows the real video it follows with its views, to watch before making (RULE UI-35). Changing industry plans again. Tried with stand-in videos only: a real search and TikTok playing have not been seen. Needs credit on the Apify account; without it the week is still planned, free.
- Done: dashboard 3 and 4. A reference video only shows when the person adds it to that video. "Import your own" keeps it for that video and sends only the files to Assets. References saved on assets before are kept in the database but no longer used or shown.
- Done: dashboard 5 and 6. The words and the shot on the script page are boxes with a pencil. "Camera and AI instructions" opens six camera angles and boxes for the camera and the way the person talks, on every line, and shows the full text the AI gets (RULE VIDEO-75, VIDEO-76). Tried on the practice stack, desktop and phone. Not checked: how the video AI follows a typed camera, since that costs credits.
- Done: dashboard 7. "Make it shorter" works in the app (12, 9, 8, then 6 seconds, price with it). Other ways of asking, such as "make it short", "reduce the length" and "cut it down", did nothing and now work. At the shortest length, or with the person's own footage, the page says why nothing changed.
- Done: dashboard 8. "Like the video" now tells the video AI who filmed the reference (RULE VIDEO-77), the spoken language is English by default and can be picked (VIDEO-78), and AI clips get light camera grain (VIDEO-79). Not checked: a real clip with any of these, since that costs credits; and a real reference being watched with the new question.
- Done: dashboard 9. The editor chat makes a clip of someone talking with words, sound, their face and their voice; before, it could not say what the words were and always asked for no sound (RULE VIDEO-80). It also knows which clip is selected and what AI clips show and say. Seen working in the practice editor. Not checked: the real chat AI writing the words, since the practice one gives fixed replies.
- Done: review fixes on dashboard 6 (RULE VIDEO-81, UI-36).
- Done: dashboard 10, 11 and 12. The caption look is shown before captions are made and is kept for them; captions are free with an hourly limit; captions and text are typed, moved and restyled on the video (RULE VIDEO-82, VIDEO-83, UI-37). Text clips were invisible on the timeline and now show. Seen working in the practice app with stand-in speech; the free price needs the server deploy.
- Done: 13, six ready-made songs in the Music tool (public domain, about 9 MB in all), and the industry box and Save now share one pill.
- Done: review faults in 6 to 9: one person holds the phone, more ways to ask for a length, the picked language goes with every clip, grain only on AI clips, and the chat card's price comes back down.
- Done: second review round: typing on the script page is never lost, more length wordings, captions sample matches the real ones, words stay inside the video, new text never covers old text, a tried song stops when the video plays.
- Not checked: how the real video AI follows the camera, the language and who holds the phone. Malay is not offered because it has not been tried.
- Checked: a full build, every website and server test, and a strict review of 6 to 13, all passed (31 Dec 2026).
- Homepage: no user's face any more. Licensed stock people and one kitchen clip made here stand in until there is a new agent video.
- The dashboard needs the server of the same day: an older server refuses the new fields (language, camera, manner). Deploy the server first, or both together.
- Done: Assets page. Imports no longer leave a card each; their photos sit on one shelf, the same picture once. People, voices, properties and photos are each added there, and ticking any of them opens New Video with them in the box (RULE UI-39).
- Done: review fixes on Assets. A half-failed delete brings back only what is still there, a deleted picture takes its hidden copies, a hidden import never holds a property's name, and an import's photo menu can make it a property again with its notes.
- Done: second review fixes. Copies of one picture count as one pick in Assets and New Video, a file is never deleted twice, and every import a photo came with can be made a property.
- Migration 078 runs when the server is deployed: cards made before it step aside, since nothing says which came from an import. A card with notes and no photo stays, because nothing could bring it back. Photos, names and notes are kept. The card from setup stays.
- Checked: in the browser on practice data, desktop and phone: upload, tick, make a video, import, and duplicates. Not checked: Alvin's real account.
- Done: Discover finds videos for the person's business. The business was never sent with the search, and one shared word was enough to be shown, so "cup" brought back the Cup Song. Now a typed business is searched with, and each result's caption is checked before it is shown (RULE UI-40). If the check is down, the words in the captions decide.
- Checked with one real TikTok search ("cup", corporate gifting, 31 Dec): 24 of 30 kept, none of them songs, and the check took 2.5 seconds. Videos that name the business now come first. Not checked for real: Instagram and YouTube.
- Done: "Make this" on a week idea also puts the card's video in the box as the reference. The X takes it out. Tried on practice data, desktop and phone. Not checked: a real video made this way, since that costs credits.
- Next: the OVERALL list, above.

## "Make it shorter" shortens the video, 30 Dec 2026 (live)

- Why: the client asked for a shorter video twice. Each time only the words were rewritten; the seconds and the price stayed the same.
- Done: a typed change about length now sets the video's seconds, and the length and price on the page follow (RULE VIDEO-74). Undo puts the old length back.
- Not changed: a video made of the person's own footage plays whole, so its length still cannot be changed there.
- Not checked: not clicked through in a signed-in browser.

## English stays English, no half videos, ideas by industry, 28 Dec 2026 (live)

- Why: the client's living room clip said our English line in Chinese; the request never named a language. The same video lost part 1 because kie.ai ran out of credits half way.
- Done: every clip with words now says which language they are spoken in (RULE VIDEO-70).
- Done: the kie.ai balance is checked against the whole video before its first part starts (RULE VIDEO-71).
- Done: New Video asks what the person does and gives four full briefs for that industry; scripts and captions follow it (RULE VIDEO-72).
- Checked: the client's clip was heard saying it in Chinese; new tests, server and client tests, typecheck and guards pass.
- Not checked: no clip has been made with the new language line, and the industry question has not been clicked through in a browser.
- Done: a saved voice no longer goes to whoever is picked (RULE VIDEO-73). His test put Alvin's voice on a woman: she was heard as a woman on camera and as a man over the kitchen.
- Not done: two people's recordings are not compared with their photos, so a wrong voice picked by hand is still used.

## Who is filming, and ideas to start from, 28 Dec 2026 (live)

- Done: the check page asks who is filming (Selfie, Friend filming, or Like the video when one is copied). The choice goes to every line the person is seen in, through both server routes, and is kept when a clip is made again in the editor. A selfie now holds for the whole clip too (RULE VIDEO-68).
- Done: six ideas under the New Video box (Home tour, One room, New listing, For families, First-time buyers, Open house). One press writes a full request with the property's name (RULE VIDEO-69). Later the same day the six became full briefs, because the owner found them too short.
- Changed: a video that copies nothing is now asked for as a selfie by default; before, the framing was left to the shot.
- Checked: new tests failed first and pass now; all server and client tests, typecheck, lint and guards pass. Both controls were pressed in a browser on a test page, desktop and phone width.
- Not checked: the controls inside the signed-in app, and any clip made with either wording.
- Next: sharper clips (client says 720p looks a little blurry); needs the owner's decision on cost.

## Filmed by someone else, 27 Dec 2026 (live)

- Why: the client asked for a clip that looks filmed by another person. A first try put that in the shot text only; the clip started wide and cut to a close selfie when he spoke.
- Done: the server takes `filmed_by: other` on a clip that shows the person and writes its own framing and talking lines (RULE VIDEO-68). With nothing set, clips are filmed as before.
- Checked: the new test failed on the old wording and passes now; gofmt, vet and all server tests pass; a dry run with the client's own files built the new prompt.
- Not checked: no clip has been made with the new wording. Lips may be harder to read from three metres.
- Not done: the choice on the New Video screen and in the editor (Selfie or Someone else filming); the long-video and editor routes do not pass the field yet. Ready-made prompt ideas so nobody starts from an empty box.

## Caption fonts, key words and animations in the editor, 27 Dec 2026 (live)

- Done: ten caption fonts (rounded, heavy, tall, poster, comic, cartoon, marker, script, hand, serif), six arrival animations (pop, bounce, slide, fade, type, none), an outline colour, capitals, and key words with their own font, size and capitals. Captions panel sets them for every caption; the inspector sets the font and picks key words for one caption by pressing its words (RULE VIDEO-67).
- Fonts: 256 KB in all, latin letters only, SIL Open Font Licence, from the Fontsource copies of Google Fonts.
- Checked: unit tests, typecheck, lint, guards. The real drawing code was run in a browser on a test page: all ten fonts loaded and eight looks drew as meant.
- Not checked: the new controls inside the signed-in editor, and an export with the new fonts. Letters outside latin (Chinese, Tamil) fall back to the system font.
- Not done: a saved template of looks, the drawn arrow, the title pill.

## The room lights the person, 27 Dec 2026 (live, no clip made)

- Done: a person filmed in a room is asked for with one job per picture. Their photo gives only their looks, the room's photo lights them, and skin is asked for unretouched (RULE VIDEO-66).
- Why: guides for the video model name a selfie's own light as a cause of a shiny, pasted-in face. Our wording said "the light of the picture" with two pictures sent.
- Not checked: no clip was made with the new wording, so whether it looks better is unknown.
- Not done: asking for three photos of the person (front, three-quarter, waist up) and refusing small or filtered photos at upload. Both change screens and saved data and wait for the owner.

## Daily credit limit off (27 Dec 2026, live setting changed, code not deployed)

- A member with over 12,000 credits had a 51 second video stop for 54 minutes at the 1,000 credits a day limit. The owner turned the limit off: `daily_user_limit` is 0 on the live database (changed by hand, 12:32 UTC) and in `077_daily_limit_off.sql`.
- Next: a number of videos a day for each plan, once the client names it. A check of the kie.ai balance before a video starts. Credit packs sized to whole videos.
- Still open: a part that cannot be paid for makes a new failed job every minute (52 in one hour that day). It will happen again when someone runs out of credits.
- Checked: `go test ./internal/credits ./migrations`, and the new test shown failing with "0 means off" removed. Not run: the full Go suite and the client checks (no client file changed).

## One box for New Video (25 Dec 2026, local only, not tested on screen)

- Setup, Assets and New Video are being rebuilt on `feat/onboarding`. Assets is one card per asset, each with a face, voice, photos, videos and notes.
- New Video is one box: the words, + for assets or a reference video, the length, and send. The four starting options and the saved-person screen are gone. Discover keeps the trending search.
- The length picked in the box is now the length the script is written for.
- Next: one paid test of a room clip and a talking clip, asked for first.
- Still to do before a pull request: `client/e2e` presses the old buttons and the old sign-up.

## People and Properties, every file usable, photos as a guide, 26 Dec 2026 (local only)

- Seetoh could not add assets to a video. His faces, voice and five photos sat under "Other files", and New Video only offered files inside an asset. An empty asset was offered with nothing to tick.
- Assets now has two sections. People holds every face and voice. Properties holds one card each. "Other files" is gone; a photo no property holds shows under "Not in a property" and can be moved.
- New Video offers every asset with a photo, plus "More photos" for the rest. With one property saved it is already in the box, with the person and their voice. Tapping the face opens the choice of who is in it.
- Make video goes straight to the script. The "Copy a video you like?" step after it is gone (owner, 26 Dec 2026); a video to copy is added in the box with "Copy a video". "Pick another video" still shows when watching a copied video fails.
- Approving faces and voices is one small box in People, "I have permission to use these", just above Add a voice. One tick approves every face and voice, and while it is ticked a new one is approved as it saves. The link under each file is gone.
- In "Add your property", a new photo's name box says "Name it" while empty (it showed a grey "Living room" that looked like a name), and the "Name each photo" message clears as soon as a name is typed. Guard: `empty-name-says-name-it`.
- Bug hunt, 26 Dec (five read-only reviews). Fixed, each with a test: a video paused for credits no longer wears out its tries while it waits for a top-up; the permission box unticks while any face or voice waits, and a phone voice is approved when it is ticked; a failed approval shows a message; "Add new" in Use assets keeps the photos already picked; Done in Import your own asks for the tick on a new voice; the tour words match People and Properties; setup only offers JPG and PNG for a face; out of credits on the script page shows Get credits (`out-of-credits.test.ts`); the server refuses a video that uses a face or voice with no permission (`TestALongVideoCannotUseAFaceNobodyGavePermissionFor`); with several people and several voices saved the box never guesses whose voice is whose; a finished clip that cannot be saved stops the part after 30 tries and tells us (`TestAClipThatCanNeverBeSavedStopsTheVideoAndNeverSaysItWasFree`); a part that kept a charge no longer says its credits came back; a reload while a video starts is the same purchase (`kept-start.test.ts`); a big upload gets time to finish on a slow connection; the account row shows the live credit number; the code banner says "Confirm your email".
- Deleting a face or voice now erases its stored file for good (owner, 26 Dec), unless another saved asset shows the same file. The file goes first, so one that cannot be erased keeps its asset to try again. Photos of a property keep their files. Check: `TestDeletingAFaceOrVoiceErasesItsFileAndNothingElseDoes`.
- Real clip, 26 Dec: one 5-second video made locally with a saved face, voice and lounge photo; the person walks through the real room, so the photo is used as a guide. The sound was not listened to. The first ask for the script failed after 30 seconds and the second worked, so the script page now asks once more by itself (`second-try.test.ts`); the cause of the first failure is not known, the log was lost. A 5-second clip has room for about 10 spoken words, so the closing line is left out of clips that short.
- New Video pop-ups, 26 Dec: the Reference video pop-up has a "Use this video" button; Add your property and Add yourself are pop-ups that follow dark mode; Import your own now asks for your photo next to your voice. Seen working locally in light and dark at desktop width. Phone width was not checked. Not committed or deployed.
- Bug hunt, still open: credits kept by a half-failed or unsaved part are not returned by themselves (the message asks the person to tell us); a timed-out upload keeps sending in the background; with two people the voice must be picked by hand until a voice can be tied to a person; redirect loop after signing out on another device and welcome credits keyed on the first email both depend on Supabase settings not yet checked.
- From Assets to a video and back: every property with a photo has "Make a video", and so do photos in no property. Someone with no person saved is asked for one in New Video. The Use assets sheet has an "Add new" tile that opens Import your own, so nobody leaves the video to add a photo.
- Import your own has a Voice step with its own clean screen: the words to read with the person's first name in them, then record, phone or upload. The voice is named for them, then consent is confirmed. A photo's name box says "Name it", so "Living room" no longer looks like a saved name.
- The video model was told to keep each photo "exactly as it is" as "what the clip shows", so every scene opened on the photo. It is now told the photo is a guide to the place and never the first frame.
- Checked: types, lint, guards, 593 client tests, server generate tests; each new test fails on the old code. Seen on the local site with files in no group: Assets, the filled box, and the voice panel.
- Not checked: a real clip with the new wording (it costs credits), recording a voice end to end, the phone width, the live site.
- Known: deleting a property keeps its photos, which then show under "Not in a property".

## No way to pick the person in New Video, 26 Dec 2026

- Seetoh saw "Pick the person who is in the video" with no button for it. It happens when the photos come from an asset with no person in it.
- The box now shows "Pick a person" while nobody is in the video. Make video opens the same choice, and one tap carries on to the video.
- With one person saved, they are put in by themselves. Swapping to an asset with nobody in it no longer drops the person already picked.
- Checked on screen on the local site: the button at desktop width; the choice and the step after it at phone width.

## Failure alerts, an MCP for Muse, and the video that did not start, 26 Dec 2026

- After the property page, a video someone had asked for now carries on by itself. Before, they landed back on New Video and had to press Make video again.
- Every failed job now messages the alert webhook and alert email at once. Before, only low provider credit, broken keys and crashes did.
- `/mcp` on the API answers an assistant such as Meta's Muse with two read-only tools: what failed or got stuck, and what is being made. It is off until an Assistant key is saved under Admin, Provider keys. No new dependency and no database change.
- Checked on this machine: a real connection with the right and a wrong key, and sign-up to property to video at phone width. Not checked: Muse itself, a real webhook or alert email, the live site.

## Simple sign-up, property asked for with the video, 26 Dec 2026 (local only)

- Creating an account asks for a name, email, phone and password, then opens New Video. Seetoh asked for this.
- "Add your property" is now part of making a video. New Video's first button says it until they have one, then "Use assets".
- Make video asks for the face and voice first, then the property, and only what is missing. Their words stay in the box. The property can be skipped.
- Accounts with no name or phone get one short page for those. No database change.
- Checked on this machine: sign-up, face, voice and property, then back to the box with everything picked. Tests, guards and types pass. Not checked: the live site, real phones, and `client/e2e` (its sign-up steps were updated but not run).

## New Video start, plan my week, stick figure, safe deploys, 26 Dec 2026 (local only)

- New Video shows "Use assets", "Reference video" and "Import your own" as three clear buttons under the box. The ready-made ideas are gone. Shapes are Portrait, Landscape and Square.
- "Plan my week" is back and redesigned: seven days with today marked, then one idea per row. It opens for everyone from day one (it needed three finished videos before) and is written from the places and products they saved, using only what the photos can show. 2 credits a week.
- The movement piece sent from a reference is now a stick figure on black instead of a blurred picture. It is read in the browser, drawn on our server and kept. People never see it. On the local confirm page one 77 second TikTok took about 27 seconds to read and 1.4 to draw.
- Script lines no longer stop halfway through a sentence when the planner gives no answer. The planner is asked again first.
- Deploys: a migration may only add, a page left open on an old version reopens itself, and requests get the whole shutdown time. Vercel Skew Protection (needs Vercel Pro) still has to be switched on for old tabs to keep working fully.
- The costs PDF says Stripe keys are set in the admin dashboard, and no longer says "agent".
- Checked: tests, guards, types, a production build, and the pages on desktop and phone width. Not checked: phones and Safari for the movement reader, its speed on Render, the live site.
- One paid 4 second clip was made with the stick figure (owner's word): 175 kie credits ($0.88), 5 minutes 21 seconds. The face and room held, every word was said, and no part of the figure showed. There is a half second pause after "place", and the voice was called slightly mechanical by the automatic listener.
- That clip did not copy the reference's movement: the presenter there stands and gestures, ours walks. The shot planner is told never to copy standing still and to make people walk, so the words fought the figure. A seated or still video has the same problem. Waiting for the owner's word before changing it.
- The finished clip got stuck outside the editor on a slow connection: each copy had 45 seconds and started again from zero. A download now carries on from where it stopped, with the same size limit and address checks. The stuck clip then arrived by itself, at no cost.

## Setup first, a piece of the reference, clearer voice, 26 Dec 2026 (local only)

- Setup is forced for every account. Admins used to skip it, which is how a new admin account reached New Video with no face, voice or property. Admin pages still open before it.
- A clip where a person moves now gets a short piece of the reference video (3 seconds for a 4 second clip, 5 at most), cut where its line follows it, silent, blurred and grey. The confirm page shows it as Video 1.
- Cost, from the published prices and minimum charges: a 4 second clip goes from 164 to 175 credits, an 8 second clip from 328 to 350. Never over 10%. People are charged the same as before; the extra is recorded in our spend.
- If the piece is refused or cannot be cut, the clip is made from the written moves instead.
- Scene times past one minute were wrong (1:05 read as 105), so later lines followed the wrong moment. Fixed.
- Voice: the video model is asked for the timbre of the recording and told not to repeat its words. New recordings no longer pass through the browser's echo filter, which thins a voice. Talking shots stay close with a steady head, for the lips.
- The piece is cut one at a time in about 45 MB of memory instead of 300, so it fits the 512 MB server we are staying on.
- The time left on a clip counts from real clips (about 5 minutes for each three), not from a percent that stands still.
- Hosting stays on Supabase and Render without its Pro workspace, plus Vercel Pro for the website (owner, 26 Dec 2026).
- Not checked: any real clip made this way. How well the model follows a blurred piece, and how much the voice and lips improve, needs a paid test.

### Gemini directs the movement, 26 Dec 2026 (local only)

- Gemini now sees the person's photo and every room photo, and writes what the body and the camera do with the words. Photos are made small first, so a plan takes 7 to 10 seconds.
- How the reference feels (mood, pace, camera, how the person moves) goes to it too.
- A plan it gets wrong is asked for again once. Before, one bad answer gave a chopped script ("you get a kitchen with") and no movement.
- Checked: tests, and real Gemini on the real photos and reference. Not checked: a new real clip.

### Scripts that sound human, 26 Dec 2026

- The first real 8-second video was made: two clips of 4 seconds, 328 kie credits ($1.64), about 5 minutes, both made at the same time. The WAV voice was accepted.
- The words heard in the reference now reach the script writer, which follows how that person talks. Before, they were heard and thrown away.
- Rooms are shown with "Here is the kitchen", never "step into". The humanizer rules are written into every prompt for spoken lines.
- Each line is given its word limit, and one that is too long is written again once. Before, it fell back to the script cut evenly.
- A room with nobody in it gets one small, slow camera move inside its photo.
- Checked: tests, and real Gemini on the real reference and asset. Not checked: a new real clip.
- Next: lip-sync and voice (own recorded lines, closer talking shots, better recording), and the page's time estimate, which is far too short.

### Auto length, real cuts, and the exact text sent, 26 Dec 2026 (local only)

- The length starts on Auto, the first stop on the slider, with a slow light in the bar. Picking a length keeps it exactly, from 5 seconds to 3 minutes.
- The video is cut where Gemini saw cuts in the reference. Clips are 4 to 15 seconds, because the video model makes nothing shorter than 4. With no reference a clip runs about 6 seconds.
- A video of 3 minutes holds 24 clips at most, so its clips run about 8 seconds.
- Each line on the confirm page opens to show its pictures, voice and the whole prompt, as they are sent. It updates as the line is edited.
- Editing a line, changing its picture or removing it sends the video to Gemini, which makes the rest fit. Undo brings back what was typed. It is free, up to 120 edits an hour.
- The New Video box shows how much of its 1,200 characters is used.
- Checked: tests and guards, and the slider, Auto, the panel and an edit on the local site with practice services. The practice Gemini hands edits back unchanged. Not checked: real Gemini cuts or edits, or a real clip.
- Next: the owner tries it locally, then one paid test of about 8 seconds.

### You inside the rooms, and no waiting for our check, 26 Dec 2026 (local only)

- When the reference shows someone on camera, the person is filmed inside the property's room: the face photo and the room photo go to Seedance together. The face photo no longer takes a line of its own then. The confirm page shows a small face on those pictures.
- A finished clip is handed over at once. Our check watches it afterwards and only keeps the faults it saw. It no longer holds the clip up to 75 seconds, makes it a second time or gives credits back.
- A clip that was being made a second time when this goes live keeps its first version.
- Checked: all tests and guards, database tests, and the confirm page on the local site. Not checked: a real clip, so how well Seedance keeps the room around the person is unknown.
- Next: one small paid test clip, when the owner says so.

### The video follows the reference, not the face, 26 Dec 2026 (local only)

- "Import your own" and the property step of setup ask for a reference video. It is optional. At setup it goes on the person, so every asset follows it.
- Gemini watches a link or file once per person. The result stays in our database, so pasting the same link again does not watch or charge again.
- The lines follow the reference: the person where it shows someone on camera, the rooms everywhere else. A reference with nobody on camera keeps the person's line for the end.
- The clip prompt no longer says "opens as in Picture 1". The photo is only who the person is. Pictures are named "Image 1" and the voice "Audio 1", spoken words are in double quotes, and subtitles, logos and invented things are ruled out, as Seedance's own guide advises.
- The script writer now reads up to 4,000 characters (was 2,000), so a long prompt no longer cuts off the reference.
- Checked: all tests and guards, the Import sheet on screen, and adding and removing a reference at setup on the local site. Not checked: a real clip from kie, and saving a reference from the Import sheet.
- Next: agree the rules Gemini follows from the box to the finished video.

### A reference video and a note for each asset, 26 Dec 2026 (local only)

- A reference video is saved on the asset (migration 076). The first one added is in every asset. The x takes it off that asset only, "Add a reference" gives it another, and "Use my reference" puts the shared one back.
- New Video brings the asset's reference into the box, and the "Copy a video you like?" step is skipped. Removing it in the box is for that video only.
- Gemini watches it once and writes the moves into each line. Seedance gets those words, never the video, so the price per second does not change.
- A watch that failed can be tried again. Before, the same video failed for good.
- Copies of other people's videos are deleted after a day. One saved on an asset is kept until it is taken off.
- Fixed: the script writer was given the notes of every asset. It now gets only the notes of the assets in the video.
- Tried in the app with a fake TikTok link: add, shown on two assets, off on one, reload, and in the New Video box. Not tried: a real link, the real Gemini, or a real clip.

### A voice for each asset, 26 Dec 2026 (local only)

- Every asset starts with the voice saved at setup. The x takes it off that asset only (`library_groups.shared_voice`, migration 075). "Add a voice" gives it another, and "Use my voice" puts the first one back.
- An asset's own voice takes over once its consent is given. Until then the person's voice stays.
- A video speaks in the voice of the asset it starts with. Picking another asset brings that asset's voice, or none.
- A voice recorded on the phone goes into the asset it was recorded for. Before, it landed in "Other files".
- Fixed: Seedance 2.0 takes a voice of up to 15 seconds and our reading script is about a minute, so a recording made with it was dropped and the model made up a voice. It is now cut to fit.
- With no voice on an asset, Seedance makes one up for each clip, so it can change between clips.
- Tried in the app: take off, reload, open the add form, put back. Not tried: recording a new voice, the phone, or a real clip.

### Confirm page and video maker, 25 Dec 2026 (local only, no paid clip made yet)

- The confirm page shows the person and their voice once at the top, with the shape and length beside them. Each line has its photo in the chosen shape, the words, what happens on screen, and its seconds. Closing the length slider rewrites the words for the new length, with Undo.
- What is read is what is sent: no model rewrites the shot (`generate/checked.go`).
- A line on the person's photo is them talking. A line on any other photo is that photo alone, with their voice over it (`on_screen`: `person` or `place`).
- No light is made up and no picture is drawn, on every video model. The light and the room come from the photo.
- All clips are handed to the server when Make video is pressed. Before, that waited for the editor page, so leaving early made only the first clip. The editor asks again with the same key, so it is one purchase.
- Tried with the fake providers: 4 of 4 clips started, each from its own photo.
- A refresh keeps the script. A refresh while it is being written gets the same script back and is charged once (`brief_replays.go`). An API restart or 15 minutes forgets it.
- Weekly ideas are switched off (`WEEKLY_IDEAS`), code kept.
- Not known: how the room clips and the voice over them look from the real Seedance. That needs one paid test, asked for first. Kling opens on the real photo but does not take the recorded voice this way.

### Reference step, 25 Dec 2026 (local only)

- After Make video in the box, one step asks "Copy a video you like?" with Skip. One field takes a pasted link or words to search on TikTok, Instagram or YouTube. A link added from the + menu skips the step, and so do the person's own videos.
- Gemini watches the picked video and writes its camera moves into each line. The confirm page plays the matching piece beside the person's own photo. Tapping the photo swaps it.
- The reference is never sent to kie and the price does not change.
- Tried with the fake providers: search, pick, watch, confirm page. Not known: how closely a real clip follows the written moves. That needs the paid test.

### Speed pass, 25 Dec 2026 (local only)

- Code sent on first open, in kB: sign in 278 to 192, sign up 278 to 192, onboarding 256 to 190, New Video 327 to 242, confirm page 340 to 275, Assets 333 to 247, Discover 288 to 223, editor 370 to 298, Projects 206 to 186.
- The project list no longer opens every project's document. With 60 large projects the query went from 23 ms to 0.2 ms. The sidebar and the page share one read.
- Files are looked up with one query and signed with one call, however many there are. A link is reused for ten minutes, so pictures come from the browser's saved copy after a reload.
- The confirm page takes the credit balance from the account read and no longer asks for it twice.
- Held by the guard `no-heavy-first-load`, `view_links_test.go`, `storage_test.go` and `media_test.go`.
- Not measured on the live site. A few small tables have foreign keys without an index; adding them needs a migration and the owner's yes.

### Faster local site, 25 Dec 2026 (local only)

- Every page in development loaded about 14,000 modules, because the whole icon pack and the whole logo pack came along. `next.config.ts` now loads only the icons in use, and the five platform logos live in `components/brand/platform-marks.ts`.
- Held by the guard `no-whole-logo-pack` and `platform-marks.test.ts`.

### Seedance by default, 25 Dec 2026 (local only)

- With no model picked in admin, clips are made by Seedance 2.0. It was Kling 3.0. A clip under 4 seconds still goes to Kling 3.0.
- The pricing page's "about N videos" uses the Seedance price, so it shows fewer than before.
- At deploy: check the saved model in admin. A saved choice wins over this default.

### New Video page, 25 Dec 2026 (local only)

- Picked assets: the person and their voice share one pill, and the photos are a numbered stack in the order they play. The assets popup uses the same numbers.
- The + menu has Use assets, Reference video (links only) and Import your own. Import asks for what setup asks for: a name, 3 or more named photos, videos if any, and notes.
- Ideas play short films from the person's own photos. Each one fills the box with a full brief: opening, middle, ending, voice and true facts only. The box takes 1,200 characters.
- Length is a slider from 15 seconds to 3 minutes. Beside it is the shape: tall, wide or square, each shown on the person's own photo. Tall to start with.
- The saved video bar is gone from New Video and Assets. The unfinished video is in the sidebar.
- Light opens in a circle from the switch and closes back into it for dark, in 480ms (`client/src/lib/theme-wave.ts`).
- Text fields have one thin border and no glow (guard `no-field-glow`). Picture links renew before they expire.
- The email code notice is a small floating pill with one button, not a bar across the page. Send again is in the box it opens.
- The saved assets are read with the page, so the box is filled straight after a reload. A placeholder shows while they arrive, and Try again if they fail.
- No outline around the length slider (guard `no-slider-outline`).
- Small round icon buttons go grey on focus instead of a blue ring (guard `no-icon-button-ring`).
- Opening a page shows a small light sliding across the top, not a bar that pretends to know how much is left.
- The Assets loading shapes match the page: one card with a face, photos, the add square, a voice and notes.
- WhatsApp help button at the bottom right. The menu under the Beyond Social name is gone.

- `e2e/local.sh real` runs the same local data with the real video AI. It reads
  only the kie.ai, Gemini and Apify keys from `server/.env`, asks for any that
  is missing, and saves none. Every video made there spends kie credits. `e2e/local.sh up`
  goes back to practice. Real download, watching and script writing work with it.
- A person's voice is sent to the video model as WAV. It was sent as AAC, which
  the model refuses, so every clip with a saved voice failed. **Live has the same
  bug until the next deploy.** Not yet seen working in a real clip.
- A refused clip stops at once instead of being tried three times. The editor
  says which part failed while the rest is still being made, and a button opens
  Assets at the voice, face or room photo to change. Try again then uses the new
  file. Seen on screen up to the open recorder; the upload and return were not
  clicked through.
- A photo just added to an asset keeps showing instead of going blank until a
  reload. Not yet checked on screen.

## Credit policy (server-side, verified)

- Append-only `credit_ledger` + `credit_balances` (migration `011_credits.sql`).
- Prices per action in `action_prices`: video generation 4 credits/second
  ($0.07/s KIE), talking photo 4 credits/s, speech 2 credits/1000 chars,
  image edit 2 credits, editor watch 5 credits.
- Signup grant 25 credits, daily cap 1000 credits (`012_credit_settings.sql`).
- Reserve/settle/refund flow with background sweeper; failure refunds exist.
- Credit packs + payments + Stripe webhook in `028_billing.sql`.
- Missing: `expire` ledger path (kind allowed, no producer).

## Milestones

- [ ] M1 — Foundation verification (backend covers Section 9; this file; env docs)
- [ ] M2 — Public website + billing (blog read + CMS, signup business fields, activation page)
- [ ] M3 — Dashboard revamp (New Video, projects wording, sections, retire chat entry points)
- [ ] M4 — New Video 3-option flow (trending w/ industry+country+split, paste link, own idea)
- [ ] M5 — 5-step generation form A–E (credit estimate, confirm, progress, autosave)
- [ ] M6 — Schedule calendar + publishing statuses (backend exists)
- [ ] M7 — Analytics views + learning (backend collector missing)
- [x] M8: Admin gaps (suspend route, profit view, blog CMS, monitoring page)
- [ ] M9: Hardening (backups missing, README exists, rate limits exist)

## Backend gaps for later milestones

- Asset library tables (face/voice/product/background) with rename/replace/delete.
- Analytics collector + posting-time recommender.
- Blog backend (posts table + API).
- Backups.

## Log

### Add a place from the copy form (25 Dec 2026)

Branch `feat/add-place-in-copy-form`. The Place picker hid itself when no place was saved, so the copy form had no way to add the new house.

- The copy form has an "Add photos of the place" button. Photos or videos upload, are saved to the library as places, and are picked at once: the first fills Place, the rest become extra place shots, up to the 12 a video takes.

Quick checks only (TEST-6): typecheck, lint, guards, the form tests. Not checked in a browser.

### Pop captions and a caption-aware editor assistant (25 Dec 2026)

- New caption look "Pop", like property-tour TikToks: one to three big words at a time in the middle, popping in as they are said, key words in their own colour. It is now the default for new captions.
- Key words (numbers, place names, home features) are coloured on their own when captions are made.
- The editor assistant can switch every caption to a look and colour chosen words, without asking first, when asked for captions "like the TikTok".
- The assistant's reply format no longer has length limits, the same fix as the video analysis; long replies are trimmed instead.
- Not checked in a browser or in an export yet.

### One short path to copy a video (25 Dec 2026)

Branch `feat/copy-video-one-path`. Seetoh said copying a video was hard to follow.

- New Video's option is now "Copy a video".
- A pasted link opens a short form: who is in it and the place first, then length. Format, script and extras sit under "More options". Look and camera are left out, since the video being copied sets them.
- The picture on the right plays the video being copied once it has been watched.

Quick checks only (TEST-6): typecheck, lint, guards, the form tests. Not checked in a browser.

### Copy a reference video (25 Dec 2026)

Sending the reference to kie at double price (#73, still what the live site runs) is removed on `feat/onboarding`. See "Reference step" above and RULE.md VIDEO-22 and VIDEO-23.

- Gemini watches a reference at 3 frames a second and writes, for every shot, the framing, the camera move, what the presenter does, the words and the cut.
- A linked TikTok or Instagram reference is kept in the person's storage when Gemini watches it. YouTube links are not downloaded, so no piece of them plays beside the lines.

The hero video is blurry because it is 1280 by 800 at about 200 kbps. Re-encoding it cannot bring detail back: it needs the original recordings, or a new one.

### Lips, framing and agent wording (25 Dec 2026)

Branch `fix/seedance-lips-and-framing`. Read through how a video is made, then fixed what pushed it toward looking fake or off-product. Nothing generated.

- Lips: a clip where the person talks is now checked for lips that miss the words on Seedance too, not only Kling. Since 26 Dec 2026 a failed check no longer remakes the clip.
- Framing: the shot writer is told a real tour's camera distance and keeps it, and the shot is no longer also called "handheld".
- Wording: the script and caption writers write for a property agent showing a home, not a small business selling a product.
- Pace: words said to camera are capped at 2 a second plus two (32 in 15 seconds, was 39), on the server, the plan review and the tour's own word cutting. Words heard over pictures stay at 2.5.
- Removed two unused planner settings.
- Checked: server gofmt, vet, every test; web typecheck, lint, 495 tests, guards. Each fix was broken on purpose and its test failed.
- Not checked: any real clip. Short videos (15 seconds or less) still allow 2.5 words a second.

### Seedance for property tours, started from Assets (24 Dec 2026)

Beyond Social is for property agents: the agent explains a home, using their own face, voice and pictures of the place. The owner chose Seedance for this, with Gemini choosing the model for each shot.

Done:
- Four Seedance models on kie.ai can make a clip: 2.5, 2.0, 2.0 Fast and 2.0 Mini. Each has its own Admin switch and price row (migration 073, priced at KIE's cost for 720p). Nothing uses them until an admin picks them. Every clip is 720p.
- With a person's photo picked, Seedance is sent the real photo, the real pictures of the place this part shows, and the person's voice recording (2 to 15 seconds on 2.0, up to 30 on 2.5). No picture is drawn first, so the home in the clip is the home in the photo.
- With "Gemini picks" on in Admin, Gemini chooses among the Seedance models that are on, per shot, and is told to pick the cheapest one that still looks real. If it cannot be asked, Seedance 2.0 is used, never the dearest.
- On Assets, each group has one button. It reads "Add a face" or "Add a place" until the group has both, then "Make a video". That asks "What do you want?" and opens the video with the face, the voice and every place already in it, and the rooms named to the AI in order.
- Pictures of one room share one shot. Two place pictures are the same room when their names match before the first comma, ignoring a number at the end ("Kitchen, morning" and "Kitchen 2"). The shot follows the first and up to 7 more.
- In the editor chat, "use this picture in this scene" proposes that scene again. Its card has a Picture choice (saved places and this project's pictures). The new clip takes the old one's place when it is ready; the old one stays until then. Any proposed scene can be set in a picture the same way, with the person kept.
- The first-visit tour starts on Assets: make a group, add your face. A new person landing on New Video is taken there once and never pulled back.
- A real video of the home still plays as it is with the agent over it (the tour road). Nothing changed there.
- Kling stays. It is the fallback while Seedance is unproven, and the agent talking over a real video still uses the Kling talking photo.

Also done the same day:
- Configure video is one page with a summary card on the right (picture, length, look, camera, places, cost, balance, Generate). Title and Length share a row; Format, Look and Camera are small circles. Series, Hook and Country are gone from the page.
- In a group on Assets and in "Use a saved person", the person ticks which voices and places go into the video. The face always goes.
- The progress banner never shows a wait over ten minutes. Past that, or when a job runs late, it says the video is still going and, where an email really is sent, that we will email.
- A saved voice is brought to speaking loudness before a model copies it (ffmpeg, already in the server image). If that fails the recording is sent as saved.
- Every part of a real tour is told one camera distance (waist up, eye level, about two metres), so joins do not jump.
- Captions panel: "Zoom on speech" brings the picture in on every other spoken phrase; a second press removes the zooms. Free, nothing is made again.
- Editor: change a caption's words and "Say this" appears. It opens a card in chat with the cost and waits for a yes. The clip is made again with sound, from the same face, voice and room pictures, unless someone else or another picture is picked.
- The AI proposes 15 seconds or less unless the idea itself names a longer length.

One paid test (24 Dec, owner's word): two 4-second Seedance 2.0 clips, a stock face, two Unsplash rooms and the owner's voice, joined with a fade. kie.ai accepted the face and the voice. The face, suit and rooms held in both clips. Each clip took about 3 min 40 s and cost 164 kie credits (41 a second, about $0.21). The owner said the voice was only partly like theirs; the recording was very quiet.

Not checked:
- Nothing longer than 8 seconds on Seedance, and no Seedance clip made through the app itself: the test called kie.ai directly with the same request the app builds.
- A clip made again by "Say this", the zooms on a real clip, and phone width.
- Lips drifting from the voice near the end of a clip (client, 24 Dec) is not fixed.
- No end to end test was added for the new screens, and the existing ones were not run against the new Configure video page (owner's choice, 24 Dec).
- Whether the AI keeps to 15 seconds every time: it is an instruction, with a test that it is sent.

Left out on purpose:

Next:
- One 30-second test with a clean voice recording (owner's word first), then decide whether Kling is switched off for people.
- Fewer words per part so the lips keep up, then "make it like this link".

### Deploys no longer wait for the checks (24 Dec 2026)

The owner's rule: a merge to main deploys the API and the web app straight away. Typecheck, lint, tests, guards, the server tests and end to end run on pull requests only, or on a hand-run with "full" ticked when the owner asks. The malware scan and the database copy still hold a deploy. Nothing now stops a broken build from going live except the web build itself and the API's own start-up and smoke test, so run the checks on this machine before pushing.

### Words are said in the clip itself (24 Dec 2026)

A paid test of a 30 second video with a picked person showed three faults. All the words landed in the second half, the last line was cut off, and the talking half was one photo with a moving mouth and a stock voice.

- A planned part with words is now filmed by the video model with its sound on and the words in the shot. No voice is recorded apart from it and no photo is lip-synced. A tour still uses the presenter road.
- A part with no words keeps its sound beside parts that speak in their own clips.
- The price shown before making is never below a clip with its sound on.
- The planner is told to start the words in the first part and spread them by length.
- A recording of the picked person (5 to 30 seconds) can go with their photo, so the video model has their voice to copy in every part they speak in. A recording that is too short, too long or unreadable is left out and the clip is still made.

Not checked: no video was made after the change, on the owner's instruction. How well the model holds one voice across parts is unknown, and so is whether it really copies the voice from the recording: the provider's page does not say so outright. The planner change is wording only; no test proves a plan spreads its words.

- A person's photo picked with their saved voice is now filmed like any other clip, with the recording sent along (owner, 24 Dec 2026). The product, the place and extra shots are used again for that choice. The separate talking video is left only for a person with no photo to film from.

- M1 started: verified Go build + client typecheck green on pulled branch.
- M1 done: PROGRESS.md created, foundation verified, credit policy reported, env docs audited.
- M2 started: blog backend built (035_blog_posts, internal/blog, store, 7 routes, tests green on real PG).
- Blog frontend wired: public list + detail with SEO metadata, admin CMS (list/new/edit, SEO fields), nav link.
- M2 done: signup business fields, welcome activation page, Stripe return URLs moved to it.
- M3 started: New Video button, projects wording, chat copy retired (routes live until M4).
- M3 done: sidebar, palette, and empty states use project wording.
- M4 done: /dashboard/new 3-option flow, trending with split, link analysis, script approval, analyses API.
- M5 done: 5-step generation form with quote, confirm, progress, email opt-in; new scenes fields and completion mail endpoints.
- M6 done: schedule calendar, reschedule inline, PUT posts route; API restarted with it.
- M7 done: post_metrics table, YouTube collector, slots recommender, analytics page, best-time hints.
- M5b started: ElevenLabs client + vault key + setup checklist + admin docs done.
- M5b backend: asset groups API, voice cloning API with group consent gate.
- M5b voices switched HeyGen to ElevenLabs; full Go suite green.
- M5b frontend: groups pages, Live Avatar step flow, production build green.
- M8 done: admin suspend/restore route, combined profit view with cost data, monitoring snapshot endpoint and dashboard page.

## Sound finish: fades, one voice level, a quiet room (24 Dec 2026)

Branch `feat/export-sound-finish`. No credits spent; all of it runs in the browser.

- Before: a sound started and stopped at full volume, so joins could click. One voice could be much louder than the next. A voice over silent clips played over dead silence.
- Fades: every clip and sound fades in and out over 0.03 s at its edges. The two halves of a split clip play through the split with no dip. Preview and export follow the same line (`levelLine` in `core/voices.ts`).
- One voice level: before the mix, the export listens to each clip or sound marked as speech and brings them all to the same level, by at most 4 times up or down. Music moves with the voices, so the balance set between them is kept. Other sounds, such as the room in a clip, are left alone. Peaks are eased so added sounds never crackle (`core/loudness.ts`).
- Room: a video with a voice in it gets a quiet room under all of it, fading at both ends. It is made in the browser, so nothing is downloaded or licensed (`core/room-tone.ts`). A video with no voice is left as it was.
- Checks: `voices.test.ts`, `loudness.test.ts`, `room-tone.test.ts`. Each fix was switched off on purpose and the tests failed, then put back. Rule VIDEO-3 in RULE.md.
- Checked for real: the real `exportProject` run in a browser on two test voices, one at 0.03 and one at 0.3. In the MP4 both came out at 0.100, the 1 s gap between them held the room at 0.0059, and the peak was 0.16. The same two sounds not marked as speech came out untouched (0.03 and 0.30, silent gap).

Not checked:
- The signed-in editor: the room in the preview has not been heard there, only its level line tested.
- A real voice and real clips. The test sounds were steady tones, so how the room and the levelling sound to the ear is not yet judged.
- The preview does not level voices (a browser player cannot go above full volume), so a quiet voice is louder in the export than in the preview.
- There is no switch to turn the room off.

## Admin saves work again (23 Dec 2026)

Branch `fix/admin-saves-fail`.

- Cause: `admin-console/actions.ts` is a server actions file, and it also exported two plain lists (`VIDEO_ENGINES`, `AUTO_ENGINES`). Next.js refuses to run any action from a file that exports something that is not an async function, so every save in the admin console threw: the model switch, prices, provider keys, the alert email. The build does not catch this; it only fails when a save is pressed.
- Fix: the lists and the settings type moved to `admin-console/video-settings.ts`.
- Check: `client/scripts/guards/server-actions.test.mjs` reads every server actions file and fails on any export that is not an async function or a type. Seen failing on the old file. Rule SEC-14 in RULE.md.

Not checked: a real save on the signed-in admin page.

## Admin model switch no longer sticks (23 Dec 2026)

Branch `fix/admin-model-switch-stuck`.

- Before: on Admin, Pricing, changing "Talking faces", "Voice" or the video model greyed the whole box while it saved. If the save threw (a page left open across a deploy), the box stayed grey for good with no message. Picking the value already chosen also started a save.
- Now: the choice shows at once and saves behind it. A save that fails puts the old choice back and says "That did not save. Refresh the page and try again." Picking what is already chosen does nothing.
- Check: `save-choice.test.ts` (seen failing with the catch removed).

Not checked: the signed-in admin page in a browser, and how long a save really takes on the live API.

## Everything into main, and the picked person fix (23 Dec 2026)

Branch `chore/bring-all-work-into-main`, one pull request. The owner asked for all loose work in one place and merged the same day.

Brought in:
- The "fix soon" list (section below). It had been left uncommitted in the main folder: 56 files that were not live. Merging it found one more handler sending an error's own text (`cast.go`), now fixed.
- Agent over the tour (section further down): the person in a bubble over your own video. It had been uncommitted on its own branch.
- The pricing proposal and the deployment plan (docs only).
- Not brought in: `feat/site-seo`. Main already gives each page its own title, description and search address a different way (`PAGE_META`, `pageMetadata(path)`), so that branch is an older, unfinished attempt at the same thing.
- Long videos now have both behaviours: a failed clip keeps its paid voice and a failed voice keeps its clip (from the fix-soon list), and each failed try is logged with its reason (from the one-path work). A video still waiting on credits after 3 days stops.

The picked person fix (the client's "I added my pictures and the character was not there"):
- Before: a person picked from Assets was only the opening frame of a clip. A part that opened on the product or the place had no person in it, later cuts worked from words alone, and the face check did not run.
- Now: the picked person's photo goes with every clip (`person_media_id`). The server draws one scene from the photo (with the part's product or place picture when it has one) and sends the photo and that scene to the video model as the person to keep, the same shape a saved cast uses on Kling 3.0, Kling 4.0, Seedance and HappyWan. The finished clip is checked against the photo.
- No database change: the person is stored inside each part.
- Costs us one hidden still per different picture in a video (about $0.09 each), not charged to the user. It counts toward the 12 stills an hour limit.
- With hidden stills switched off in Admin, nothing changes: the clip opens on the photo as before.
- A person saved as a video is still not used; only pictures are.

Checked: server gofmt, vet and every test on a throwaway Postgres; web typecheck, lint, tests, guards and build. Each new test was seen failing on the old code first.

Not checked: a real paid video. Nothing here was run against kie.ai, so whether the face really holds is unproven until one test render (about 150 credits). The form was not opened signed in, because the local site points at production.

Now: one paid test video with a picked person, a product and a place.
Next: the person from a short video instead of a photo; talking and conversation videos onto the one path.

## Voice consent and the "fix soon" list (22 Dec 2026)

Done (sat uncommitted in the main folder until 23 Dec, then merged with everything else, see "Everything into main"):
- Voice consent: voice recordings show as slim sound rows since 7e84d2b, and those rows lost the "Confirm consent" button, so a voice could never be picked. Every tile now shows the consent step. Check: `consent-on-every-tile.test.ts`.
- Small AI actions (captions, autofill, week plan, editor assistant, chat) charged inside a request are refunded by the sweeper if a restart cut them off, after 15 minutes. Check: `TestAnAIChargeCutOffByARestartIsRefundedOnlyOnceNoRequestCouldStillBeRunning`.
- Long videos: a failed clip keeps its finished voice and a failed voice keeps its clip, so neither is paid for twice. A video still paused for credits 3 days after it was made stops, so a later top-up is not spent on it. Checks in `longvideo/service_test.go`.
- Video analysis: a step that runs out of time counts as a try and waits before the next, instead of starting over at once with no limit. A shutdown still leaves the job alone.
- Admin credit changes: one key per change from the form, so a double click applies once, and at most 1,000,000 credits per change.
- "Resend code" on the sign-up code screen now sends a new code.
- Editor AI scenes wait 31 minutes like music and voiceover.
- Errors: no handler sends a Go error's own text (`TestNoHandlerSendsAnErrorsOwnTextToPeople`), a failed download no longer puts the signed storage link in logs, a slow answer no longer says "check your internet connection", and export failures show only our own messages.
- Sign-out ends API access within 5 seconds instead of 30.
- A missing `return` after "not found" when updating an asset group.

Not done, needs the owner:
- Password reset abuse (#16): the API cannot tell visitors apart, since the website calls it for everyone. A real fix needs a shared secret set on Vercel and Render.
- Whether to drop voice and face consent altogether (the client asked). It records that the person agreed to their face or voice being used.
- Stripe (#13): disputes, renewal amounts and wrong-amount payments, before the keys go in.
- Sign-in tokens readable by page scripts, and the session check switching itself off when it cannot read sessions (#19, large).
- Speed items (#20).

Not checked: the consent button, Resend code and the admin form in a browser (the local site points at production, so no sign-in was tried).

## Audit fixes: the "fix now" list (22 Dec 2026)

Done (not yet committed or deployed):
- Sign-in redirect: `safeRedirect` refused `//` and `/\` but let `/<tab>/evil.com` through, which browsers read as another site. It now refuses control characters and backslashes and checks the result stays on this site. The Connections return uses it too. Check: `safe-redirect.test.ts` (shown failing on the old code).
- Website region: `client/vercel.json` said Singapore (`sin1`) while the API is in Frankfurt, and the live site really ran in `sin1`. Now `fra1`. Check: `region.test.ts` reads `render.yaml` and both `vercel.json` files.
- One slow status read no longer ends a wait: trending search, script from a video and video copy now keep waiting when the API is slow, asleep or busy (408, 429, 5xx), and still stop on a real answer. Check: `read-failure.test.ts`.
- Music and voiceover: the editor gave up after 6 and 4 minutes while the server keeps the job going for 30, so "Try again" paid a second time. Both now wait 31 minutes. Check: `job-timing.test.ts` reads `maxJobAge` from the server.
- Search charges: a search is charged when its owner reads the results (or a plan step uses them), not when it finishes. A search that finds nothing is refunded at once; results nobody reads within 30 minutes are refunded by the sweeper. A search whose caller hangs up right after it is queued is still charged, so it cannot run free. Checks: `charge_test.go` in `discovery` (each fix broken on purpose and caught) and `TestASearchNobodyReadIsRefundedOnlyAfterItHasWaitedToBeSeen`.
- Social connect: the platform's answer went to a public API callback that finished the sign-in for whoever started it, so a link sent to someone else could attach their channel to the sender's account. The callback now hands the answer to `/dashboard/settings/connections/finish`, which needs sign-in and calls the new `POST /api/v1/social/{platform}/complete`; the API refuses a sign-in started by someone else. The redirect address in the TikTok, Meta and Google consoles does not change. Checks: `TestASignInLinkSomeoneElseStartedCannotAttachYourAccountToTheirs`, `TestOnlyThePersonWhoStartedASignInCanFinishIt`.
- CI now runs the Go database tests (ledger, payments, sweeper) against a Postgres service instead of skipping them. All pass locally with the race checker, none skipped. Check: `ci.test.ts`.

Now, for the owner (settings, not code):
- The keep-alive cron is not reaching the API: on 21 Dec it stopped 15 minutes after every start. Point it at `beyond-social-eu`'s `/health`, every 10 minutes or less.
- The live API runs with `APP_ENV=development`. Set `WEBSOCKET_ALLOWED_ORIGINS` first, then `APP_ENV=production`, on Render.

Not checked: a real TikTok, Instagram or YouTube connect after this change (needs the deploy), the full end-to-end suite (local stack not downloaded), and a live paid search.

Next: the "fix soon" list from the audit.

## Trending search no longer gives up early (21 Dec 2026)

- Cause: the page stopped waiting after 2.5 minutes, but the server lets a search run for up to 5 (Apify is often slow on TikTok and Instagram). The 15:40 search on 21 Dec hit exactly that: polled for 151 seconds, no server error.
- Now the search starts and answers at once, and the browser waits for the result over the live connection (with a 15-second safety check) for up to 6 minutes, longer than the server allows. After 45 seconds the button says "Still searching…". Pasted post links work the same way.
- No server action is held open while Apify works.
- Check: `search-timing.test.ts` fails if the page ever waits less than the server's maxAge (shown failing on the old 150 s).
- Not yet checked: a live search in the browser (needs the local stack or a deploy), and whether turning off TikTok cover downloads makes searches faster (needs a paid search).

## Pro retired: every plan spends credits (21 Dec 2026)

- Migration `069_retire_pro.sql` moves every account still on Pro to Studio.
  Members whose Pro was in force get one month of Studio credits once, as a
  `grant` ledger row keyed `retire-pro:<user>`, so balances still match the
  ledger. Canceled Pro rows move to Studio with no credits. The Pro limit,
  price and extra-usage settings are deleted.
- Server: no usage windows, extra usage or limit emails. `/api/v1/usage` and
  `/api/v1/usage/overage` are gone. A row with no plan now reads as Free. Jobs
  charged in points before the move still close and refund correctly.
- Admin revenue counts monthly income from each member's plan price, and the
  user page shows the plan name instead of usage points.
- App: the sidebar shows credits for everyone. `/dashboard/usage` redirects to
  Plan and billing. Help, docs, terms (dated 21 Dec 2026) and emails no longer
  mention Pro.
- Sidebar: an unfinished video saved in this browser shows first under Your
  work, with a dashed-circle icon.
- Checked: server tests with a local Postgres, including the migration
  (proven by breaking it), client typecheck, lint, guards, 336 unit tests.
  Not checked: the migration on the live database, which runs on the next API
  deploy. Deploy the web app first, then the API.

## Discover plays its own copy, with length and trim (21 Dec 2026)

- Done: Discover plays TikTok and Instagram posts from our own stored copy
  (`POST /api/v1/analyses/previews`), not TikTok's player, which often stayed blank.
- Done: "Use this video" opens a step before Configure: length "Same as the
  video" or "Let AI pick", and a trimmer to choose the part. The analysis
  watches only that part (`clip_start`, `clip_end`, Gemini video offsets).
- Done: copies are deleted 24 hours after they are made (`purge.CopyRetention`,
  every 10 min). Tests prove only old copies go, and a failed file delete is retried.
- Not yet checked live: needs one Discover search (5 credits) and the API deployed.
- Next: YouTube keeps its own player and cannot be trimmed.

## Paid plans in S$, card and PayNow (19 Dec 2026)

Client approved the pricing on 18 Dec and asked for Stripe with PayNow.

- Done: three plans, Starter S$129, Creator S$249 and Studio S$499 a month (S$1,428, S$2,628 and S$5,388 a year), with 600, 1,500 and 3,500 credits a month. Prices and credits are edited by an admin on Plans and packs (migration `067_paid_plans.sql`).
- Done: a card plan is a Stripe subscription that renews by itself. Each paid invoice adds that month's credits; a yearly payment adds all twelve months at once.
- Done: PayNow cannot renew by itself in Stripe, so a PayNow member pays for one month or year at a time. Paying again early adds the new period after the current one. The plan ends when the paid period ends.
- Done: packs are S$ (Small 200 for S$49, Medium 600 for S$129, Large 1,500 for S$299) and open to every paid plan. Paid plans spend credits at the normal price; Free still pays more.
- Done: security (SEC-10). The price is read on the server only. A payment counts only if the amount and currency match, once however often Stripe repeats it (20-racer test). Failed or expired checkouts close. A full refund takes back the credits, and for PayNow the time too. Each guard was broken on purpose and its test failed.
- Done: the pricing page has one button per plan (Get Starter, Get Creator, Get Studio). It opens a payment page, `/dashboard/settings/billing/checkout/<plan>/<month|year>`, where the member picks card or PayNow. Signed out, it goes through sign-in and back.
- Not checked: a real Stripe checkout. It needs Stripe test keys from the client's Singapore Stripe account (PayNow only works there). Checked locally with no Stripe key: plans, prices, the yearly switch, phone width, and signed-out buttons going to sign-up.
- Not built: a reminder email before a PayNow period ends, carrying unused credits over (proposal said up to one month), and showing the right minutes per plan once the client settles them.
- Next: the client's minutes request (Starter at least 4 videos of 3 minutes) does not fit S$129 with S$100 kept; settle the price, then change it in admin. Deploying needs the database backup set up, because this adds a migration.

## Editor loads ahead, no loading labels (19 Dec 2026)

- A moment after the editor opens, it loads in the background every side panel, the export engine, your saved music and your connected accounts, so opening any of them shows what is there at once.
- The "Loading video…" label over the preview is gone; the last picture stays until the next is ready. "Loading your music…" is gone too.
- Not checked in the browser: the editor needs a sign-in. No test: this is load timing, which the unit tests cannot see.

## Music no longer stutters in the preview (19 Dec 2026)

- Cause: while a sound file was still loading, the preview paused its clock but the sound kept playing, ran ahead, and was pulled back again and again.
- Now only a video with no picture yet pauses the clock, and while it does, its sound and the music wait with it. Sound may drift 0.5s before it is moved (picture 0.25s), so it is not clipped by small corrections.
- Test: `playback-rules.test.ts`. Not heard in a real browser yet: the editor needs a sign-in.

## Music: instant, shared, deletable (19 Dec 2026)

- Uploading music in the editor plays it under the video at once and saves it to your music in the background. It then shows under "Your music" in every project.
- Each track in "Your music" has a delete button, which asks once. Videos already using the track keep it.
- In the library, sounds are slim rows (play, name, menu) instead of tall picture cards.
- Uploads and the library read now give up after a time limit (`with-timeout.test.ts`), so a bad connection shows a message instead of spinning for good.
- The editor's back button loads the page plainly if the quick page change stalls for 4 seconds.
- Not checked in the browser: these screens need a sign-in.

## Editor uploads show at once (19 Dec 2026)

- A file added in the editor (panel button or dropped on the timeline) shows and plays at once from the device's own copy, and uploads in the background. The header says "Uploading 1 file" until it lands.
- While a file is uploading, the project is not saved, so a stand-in is never stored; it saves as soon as the upload lands. Closing the tab while uploading asks first.
- A failed upload takes the file back off, from every undo step too, and says so plainly.
- More than one file can upload at the same time. Export works during an upload, since it renders on the device.
- Test: `pending-media.test.ts` (save held while uploading; failed upload removed from undo).
- Not checked in the browser: the editor needs a sign-in, which a local site must not submit (COST-3).

## Credit ledger locked (19 Dec 2026)

- Done: ledger rows can no longer be edited or deleted, even from the SQL editor; fixes go in as a new correcting row (migration `068_ledger_guards.sql`).
- Done: a profile with credit history cannot be hard-deleted.
- Fixed: closing an account removed the Supabase sign-in, which deleted the profile and, with it, the member's balance, ledger and payments. It is now a soft delete, so they are kept and the purge job can run as designed. Accounts closed before this fix have already lost those rows.
- Done: a check once a day compares every balance with the sum of its ledger and raises an admin alert and email naming the first member if any differ. It clears itself when they agree.
- Not checked live: Supabase's soft delete on the real project.

## Bugs from the 16 Dec live test, rechecked 19 Dec

Fixed: sign-in form, black project cards, analytics names (Gemini C1), blog names (Gemini C2).
Fixed the same day (19 Dec):
- A password change signs every other device out at once (SEC-12).
- Every prompt that writes for a business shares one rule against invented prices, times, promises and names (TEXT-4).
- The editor tour opens only in the first 3 seconds, and never after the person has clicked or typed.
- Projects lists every project, the same as the sidebar.
- "Use an existing video" checks the link first: only TikTok, Instagram or YouTube video links pass.
- "Make this" shows "Opening…" while it loads. Search shows its price from the server.
- On phones the editor header lets the project name shrink and hides the credit count; the zoom slider hides and the +/- buttons stay.
- Priced variants such as "video_transform:10:1080p" show as "Remake a found video, each 10 second clip, 1080p".
- Counts on analytics use one format; guard `fixed-number-format` (TEXT-5).
- The link dialog's repeated line and the Label hint that repeated its placeholder are gone.
- Monitoring and Alerts share one set of alert titles, so a crash is no longer called a refused key. A request the person left (closed the page) no longer counts as a server error.
- Free search limit says "Choose a plan" instead of the old "Upgrade to Pro".

Still open: the editor "Rendered fewer hooks" crash. Crash reports now carry the top 4 lines of the stack, so the next one can be traced. Dates still mix "19 Dec" and "19 December" styles between pages. Not checked in the browser: these screens need a sign-in.
Gemini's full report was not saved, so items beyond these were not rechecked.

## Real-looking video, first fixes (16 Dec 2026)

- Research across Higgsfield, the big video companies, our providers, news and our own code is combined in `docs/real-video-plan-dec-2026.md`.
- Built, each with a test: five-shot limit, `@person` after the shot text, clean still and talking prompts, one named light, one shared look and light per video, the check judges the sent prompt, remakes learn what went wrong, live backup Gemini model.
- Not checked with a real render: every change here changes what the video model is told, so how much more real the clips look is unknown until a paid test.
- Next: owner approves paid tests (HappyWan vs Seedance 2.5 vs Kling 3.0 from one picture; the identity pack; multi-shot parts).

## Plain error messages (16 Dec 2026)

- About 135 API messages rewritten to say what happened and what to do. Gone: "id must be a UUID", "request body must be valid JSON", "workflow not found", "Something went wrong on our side", "we have told the team".
- The site's own messages for no connection, failed music, voiceover and retries now say what happened and what to try.
- Crash screens no longer show an "Error reference" code; it still reaches the admin alerts.
- Checks: `TestErrorMessagesSayWhatHappenedInPlainWords` reads every API message; the `plain-error-words` guard reads the site's.
- Not checked: each message on its real screen. The tests read the text only.

## Live test fixes (16 Dec 2026)

Found by clicking through the live site as the admin, without generating anything.

- Done: sign-in, sign-up, reset, password change and provider key forms send by POST, and their button waits for the page script. A slow load had put the email and password in the address (`/login?password=…`). Guard `secret-forms-post`.
- Done: project pictures on Projects load again. `/dashboard/projects/{id}/poster` was missing from the served list, so every card was black. A test now checks every shipped page and route is served.
- Done: analytics metrics are sent as `post_id`, `views`, `collected_at`, the names the site reads. Before, every post would have shown 0 views. Test `TestMetricsAreSentWithTheNamesTheSiteReads`.
- Not fixed: the editor crash "Rendered fewer hooks than expected" (3 times, last 15 Dec). Crash reports carry no component stack, so it could not be traced. The AI spend crash on 16 Dec 00:32 looks like a one-off during the deploy; the page loads now.
- Owner to do: top up KIE (98 low-credit warnings), add the Stripe keys, change the admin password.
- Next: the smaller live-test issues (raw "Video transform:10:1080p" names, link dialog accepts any text, Monitoring calls page crashes "refused our key", number and date formats), and checking the rest of Gemini's audit against current code.

## Speed: nothing waits in line (15 Dec 2026)

- Done: the editor's saves, status checks, clip copies, chat, captions and
  credit reads go through `/api/calls` (`client/src/lib/parallel-calls`)
  instead of Next.js server actions, which run one at a time per tab. Two
  calls now start together (about 0.4 s each from Nigeria). The route takes
  only this site's own pages (403 otherwise) and only the listed calls (404).
- Done: tool and chat tabs stay mounted once opened, so a paid scene, music or
  caption job keeps going when the person switches tabs. A status check that
  cannot be read no longer marks a paid job failed. The chat no longer sticks
  on "Working…" when the connection drops.
- Now: the rest of the editor's slow calls (start scene, voiceover, long
  video, export) still use server actions.
- Done (recheck bugs): music volume no longer restarts playing music; music
  refits itself when the video gets longer or shorter; export waits until
  every long-video part is made; after a save conflict, edits on this device
  are kept and offered ("Use my edits" / "Discard") instead of deleted; media
  rows have a remove button, and a refused 101st file is no longer placed;
  the AI music error no longer claims nothing was charged.
- Done (prices): every paid editor button shows its price from the server at
  the person's own rate (PaidButton), and stays off until the price is known.
  Captions are free when no speech is heard (server refunds). The chat box
  shows the price per message; watching a clip now asks first, with its price.
  A long video whose parts may speak is priced "up to", including voice and
  lip-sync. Guard `no-typed-price` bans prices typed into screens.
- Not yet seen live: the watch card (needs a paid chat message), the "up to"
  price on the review step, and the music price (shows "Price unavailable"
  until migration 064 is deployed).
- Done (voice tab): a "Voice and sound" tab in the editor. Type words, pick
  one of the five tested voices, and the voiceover is saved and placed at the
  playhead; the price grows per 1,000 characters, as the server charges.
  Recordings and sound effects can be uploaded there too.
- Not yet seen live: a real voiceover being made (it spends credits).
- Done (who is talking): files carry a speech mark. Voiceovers, long-video
  voices, avatar and conversation clips get it when made; captions add it to
  whatever they heard talking (a recording under the words, else the clip).
  Talking clips show a mic on the timeline; audio clips are coloured and
  iconned as voice, music or sound; the music row is labelled Music. Music
  dips to 30% under any speech with 0.3 s fades, in the preview and the
  export alike (core/voices.ts).
- Not yet heard live: the dip itself (needs a project with music under a
  voice). Clips made before this change get their mark only after captions.
- Done (M8 assets, 16 Dec 2026): faces accept a video and you slide to the
  frame to keep (saved as a JPEG). Voices accept a video or any recording;
  the sound is taken out and saved as WAV, so lip-sync always reads it.
  Voices can be recorded on the page while the script shows (level, timer,
  listen back, record again, up to 4 minutes), or on a phone through a QR
  code: the link is for that account only, works once, for 10 minutes, and
  only a hash of its secret is stored (migration 065, `voice_links`). The
  secret sits after "#" in the link, so it never reaches a server log.
  The client test command now runs every test file under src (four were
  being skipped, including the price label test).
- Not yet seen live: none of M8 was clicked through in a browser (no browser
  could be driven that day), and the phone QR needs migration 065 deployed.
- Done (M10 pricing page, 16 Dec 2026): grouped by what the customer does,
  plain names, and Customer pays / It costs us / We keep on every row, with
  one save bar. A test reads the server migrations so every priced action
  must have a plain name.
- Done (M10 money chart, 16 Dec 2026): AI spend shows money in (green) and
  AI cost (red) per day as two lines on one graph, with Money in, AI cost
  and Profit cards above it.
- Done (M10 monitoring, 16 Dec 2026): one status line on top, plain names
  for each part of the app, today's videos and posts (new 24-hour counts in
  the monitoring snapshot), and failures sorted into plain reasons, with a
  customer's own limits marked "Not a problem".
- Fixed (16 Dec 2026): alert emails came every hour while a problem stayed
  open, and again each time a flickering provider closed and reopened its
  alert. Now each problem emails at most once a day, with one reminder a day
  if it is still open.
- Done (16 Dec 2026): the logo is one word, with the "B" mark as the first
  letter of "Beyond Social", on the site and in every email. Emails use the
  brand blue and a pill button. Talking videos now send "your video is ready"
  when the person ticked "email me" (short clips and long videos already did).
  Conversations still send none: each speaker is its own video.
- Proposed (16 Dec 2026), waiting for client approval: pricing in S$
  (Starter S$129, Creator S$249, Studio S$499, each keeping at least S$100 a
  month) in `client-comments-dec-2026/m04-pricing-proposal.md`, and moving off
  Supabase, Render and Vercel to one OVH server plus Cloudflare for about
  US$17 a month in `deployment-plan.md`. Nothing built yet.
- Done (16 Dec 2026), fixes from testing as a real user: each voice has a
  play button with a stored sample; the trending window is wider; TikTok posts
  play through TikTok's own player (their file links refuse browsers); video
  analysis takes files up to 50 MB (was 18 MB, which failed HD phone videos);
  TikTok and Instagram search covers are copied to our storage when a search
  finishes and served from /covers, so saved searches no longer go blank, and a
  tile whose picture fails shows the platform logo. Not yet tried on the live
  site or with a real search.
- Done (16 Dec 2026), M12 camera choice: users tap how the video is filmed
  (phone in hand, selfie, friend filming, tripod at home, old camcorder) and
  every shot is directed that way. The lists on the form and server are kept
  the same by a test.
- Done (16 Dec 2026), review fixes before merge: a single clip draws one hidden
  photo, not two; the blog webhook can no longer overwrite or publish a post an
  admin wrote (migration 066) and is capped at 120 calls an hour; blog links
  starting "/\" are refused; switching hook type quickly no longer leaves the
  old script.
- Done (16 Dec 2026), M12 hook type and lip sync prep: users pick a hook kind
  (question, bold claim, problem, before and after, story, number list, myth
  buster, or AI picks) and the script is rewritten to open that way. Admins can
  switch talking faces between Kling avatar, OmniHuman 1.5 and 2.0, and the
  voice to ElevenLabs v4; defaults unchanged until a paid comparison. Talking
  clips are now checked by Gemini for lips that miss the words and remade once.
- Done (16 Dec 2026), real-looking video, part 1 (unverified on a paid run):
  every clip without a picture now opens on a hidden still, a phone-style
  photo drawn with Nano Banana Pro and checked by Gemini (redrawn once if it
  looks fake). Long videos draw one scene photo plus a close-up of the same
  person and pass both to every Kling 3.0 part as `@person` (kling_elements),
  so the face stays the same; parts without a look share the first part's
  direction. Talking parts use the same photo. On by default (admin can turn
  it off under Pricing). The default remake prompt now asks for real phone
  footage, not a cinematic look. About $0.20 more per video, not charged to
  users. Next: pick-a-look menu, ElevenLabs v3/v4 voice with breaths and
  pauses, room sound and a finishing pass. Research in reports/ (git-ignored).
- Done (16 Dec 2026), M3 blog: Lumo-style blog (sky header, topic pills,
  featured post, reading column, full SEO data), linked from the footer only.
  New editor with cover and in-text picture uploads, a toolbar, live preview,
  Save draft / Publish, a "View post" link after publishing and a private draft
  preview. BabyLoveGrowth can publish through a webhook. Fixed: the API's post
  field names never matched the site, so the blog was always empty; the
  sitemap never listed posts.
- Geography: users in Singapore and Nigeria are each about 0.16 s from the
  Frankfurt API. Moving the API to Singapore would need the database moved
  from Stockholm and Gemini routed elsewhere (it refused Singapore), so the
  plan is fewer trips and background work, not a move.

## More video models, Gemini picks (16 Dec 2026)

- Seedance 2.5 and HappyWan on kie.ai can now make clips, next to Kling 3.0 and 4.0. Each takes a first picture or the person's reference pictures, never both, and can be silent.
- Admin pricing page: choose one model, or "Gemini picks" with at least two models ticked. Gemini only ever chooses a ticked model with an enabled price; a failed or odd answer falls back to Kling 3.0. Seedance is skipped for clips under 4 seconds. Every part of a long video gets the same model (HappyWan when ticked, else Kling 3.0) without asking Gemini, so the person does not change between parts.
- The price shown before making a clip is the dearest model Gemini may choose, so no one pays more than shown.
- Both new models stay off for now: their price rows (the migration that adds them) wait until the database backup is set up, since a deploy that changes the database needs a backup first. Then add the rows back, set the real kie.ai price, and switch either on.
- Not yet checked: a real render on either model, and Gemini's real choices. Both need the paid comparison test.

## One path for video, step 1: saved cast (23 Dec 2026)

Branch `feat/saved-cast`. Not committed yet. Plan and order: `docs/one-path-video.md`.

- Done: the pictures drawn for a look (the hidden person and place) are saved in a new `cast_sheets` table (migration 071). Before, they lived in server memory, so a restart or a second server drew a new face in the middle of someone's work.
- Done: each drawn picture is copied into the person's own storage. When KIE drops its link (after 14 days) the same picture is sent back to KIE, so a character lasts for months without being drawn again.
- Done: the Assets page shows a Cast row. Each member can be renamed or removed, with Undo. New routes: `GET /api/v1/cast`, `PATCH` and `DELETE /api/v1/cast/{id}`.
- Fixed on the way: a rename whose save threw kept the wrong name on screen. It is now put back with a message.
- Checked: web typecheck, lint, 350 tests, guards and build; server gofmt, vet and every test, database tests included, on a throwaway local Postgres where migration 071 applied. The owner checks and the "old face comes back" check were broken on purpose and their tests failed. The Cast row was looked at in a browser with sample data, desktop and phone: rename, a refused rename, remove and Undo. Shots in `docs/proof/dec-2026/saved-cast`.
- Not checked: a real paid render; the Cast row on the signed-in Assets page with real data; the migration on the live database (it has not run there); no end to end test yet.
- Seen, not fixed: the cookie notice covers the Undo message for someone who has not accepted cookies.

## One path for video, step 2: one shot planner (23 Dec 2026)

Branch `feat/saved-cast`. Not committed yet.

- Done: one set of shot rules in `server/internal/scenes`. A cut runs 2 to 5 seconds. Before, a cut could run 12 seconds and each part of a long video was one take of up to 15 seconds, which is where the picture drifted.
- Done: the long video planner now returns the short cuts inside each part, fitted by those rules. The server films a part as its cuts in one clip. A part said to the camera, or the person's own footage, stays one take.
- Done: the web app passes the cuts through, and the server checks them again.
- Checked: web typecheck, lint, 352 tests, guards and build; server gofmt, vet and every test on a throwaway local Postgres. Three checks were broken on purpose and their tests failed: cuts that do not add up, cuts on a talking part, and cuts kept on a part said to the camera in the planner.
- Not checked: a real paid render, so the look of the cuts has not been watched; the real planner model's answers (tests use a stand-in).

## One path for video, step 3: review before credits (23 Dec 2026)

Branch `feat/saved-cast`. Not committed yet.

- Done: pressing Generate on a long video now plans it first, for free, and shows the plan inside the confirm box: each part, its short shots with their seconds, and the words said. Every shot and line can be changed. Confirm makes the video from that plan. Before, the plan was made after paying and never shown.
- Done: a Cast row above the summary shows the saved cast that fits the video. Picking one makes the video use that member's look, so the same face comes back. Picking them again lets go.
- Done: an empty shot or too many words for a part blocks Confirm with a plain message.
- Fixed on the way: shot text was cut off after one line on a phone; the Confirm and Back buttons now share the row.
- Checked: web typecheck, lint, 360 tests, guards and build. The shot list and cast row were opened in a browser with sample data, desktop and phone: picking a cast member, emptying a shot (Confirm goes grey with the message), typing a new one. Shots in `docs/proof/dec-2026/shot-review`.
- Not checked: the real signed-in flow from Generate to the editor; the real planner's answers; a paid render. The end to end journey test was not run (the local stack is not downloaded).
- Seen, not fixed: on a 375px phone the Confirm button is a little wider than Back because its label is long.

## One path for video, step 4 and the voice (23 Dec 2026)

Branch `feat/saved-cast`. Not committed yet.

- Done: a shot of a saved cast is now a sentence or two about what happens, plus the video's one light. Before, every shot went through one long recipe that described skin, clothes and rooms again, which pulled the model away from the cast pictures.
- Done: no prompt asks for flaws any more. The old ones asked for "blemishes", "pores", "oily skin" and "cluttered" rooms in every shot and in the cast photo, and the model drew them far too strongly.
- Done, voice: words are cleaned into speech before they are read, the voice is sent a moving delivery, and the script writer is told to write the way people talk.
- Checked: server gofmt, vet and every test on a throwaway local Postgres. The new cast-shot check was broken on purpose and its test failed.
- Not checked: a paid render or a real voice request. The voice settings follow KIE's documentation and have not been heard.

## One path for video, step 5 and the stopped video (23 Dec 2026)

Branch `feat/saved-cast`. Not committed yet.

- Done: a long video that stops now says which parts are missing and why, for example "Parts 1 and 2 could not be made. The video took too long to generate. The rest is on your timeline, and you were not charged for the missing parts." Each failed try is logged with its job and reason.
- Done: the quality check no longer passes a clip "when in doubt". A clip scored 4 or less with a named fault is made again.
- Done: a clip of a saved cast is checked against their photo, so a face that changes is caught.
- Checked: server gofmt, vet and every test on a throwaway local Postgres; web typecheck, 360 tests and guards. The low-score rule was broken on purpose and its test failed.
- Not checked: why the live video stopped (the live database cannot be read from here); a paid render; how often the stricter check now fails a real clip.
- Open: a part that times out is made again while KIE may still be making the first one. See `docs/one-path-video.md`.

## One path for video, step 6 (23 Dec 2026)

Branch `feat/saved-cast`. Not committed yet.

- Done: parts heard over the pictures share one voice take, so the voice no longer starts again at every part. Parts said to the camera keep their own take.
- Done: a clip that is made again keeps the voice it already has, so the voice is paid for once.
- Checked: server gofmt, vet and every test on a throwaway local Postgres; web typecheck, 363 tests and guards. Two guards were broken on purpose and their tests failed.
- Not checked: a real voice or a paid render, so the take has not been heard.
- Open: room sound under the voice. It costs more credits per clip on Kling 3.0, so it waits on the owner.

## One path for video, step 7: series (23 Dec 2026)

Branch `feat/saved-cast`. Not committed yet.

- Done: series on the server (`server/internal/series`, migration `072_series.sql`, `GET/POST /api/v1/series`, `DELETE /api/v1/series/{id}`, `POST /api/v1/series/{id}/episodes`).
- Done: the script writer takes a series and writes the next episode from the story so far, keeping the series' look word for word.
- Done: a Series row on Configure video: pick a series or name a new one. A started video is recorded as its next episode.
- Checked: server gofmt, vet and every test on a throwaway local Postgres, with a race test (12 episodes at once, each its own number). Web typecheck, lint, 367 tests, guards and build. The picker was clicked through with sample data at desktop and phone width (`docs/proof/dec-2026/series`). Two guards were broken on purpose and their tests failed.
- Not checked: signed in, a real script from the writer, a paid render. Migrations 071 and 072 have not run on the live database.
- Open: a screen to see, rename and remove series.

## One path for video, step 8 started (23 Dec 2026)

Branch `feat/saved-cast`. Not committed yet.

- Done: the unused storyboard planner and its route are deleted, with a test that keeps the route gone.
- Fixed: the episode race test from step 7 failed on a later run. Numbering now locks the series row; the test passed 15 runs in a row and fails without the lock.
- Checked: server gofmt, vet and every test on a throwaway local Postgres; web typecheck, 367 tests and guards.
- Handed to the session "Finish client comments round 2": a Try again button on a long video that stopped.
- Done, on the owner's word: the four unused route groups are deleted (rewrite, sentence edit, workflows, conversations: 14 routes), with a test that keeps them gone.
- Open: the unused packages behind them (orchestrator, most of chat, videoedit), the browser's long-video cutter, and talking and conversation videos. See `docs/one-path-video.md`.
- Now: the owner's decisions on step 8, then merge main into the branch and open a pull request when the owner says so.

## Client comments, round 2 (22 Dec 2026)

Branch `fix/client-comments-2`. Not committed yet.

Done:
- Homepage feature boxes show people-led videos (a property agent's week of ideas, a talking video), with longer text and a clearer call to action under them.
- "How it works" stays on screen while you scroll and the scrolling moves the five steps sideways. Bigger navy arrows, on phones too. Each step has more detail and says how little you do ("One tap").
- Pricing: each plan says who it is for and roughly how many 30-second videos its credits make (worked out from the server's price, new `video_second_credits` on `/api/v1/plans`). No prices or credit amounts changed.
- FAQ title stays in view while the questions scroll (the page wrapper had switched sticky off).
- Footer: Company links go to beyondwebsg.com, Community removed (page and sitemap entry too), Blog moved under Resources. Header has a Blog link.
- Every cloud picture and cloud layer removed from the public site, the blog included; the two picture files are deleted.
- Light and dark switch in the public header; homepage and pricing page work in both.
- Phones: 24 px side padding on public sections; "Start free" and "See how it works" side by side.
- Logo: the letters after the B are medium weight, matching the mark.
- SEO: every public page now has its own title, description and address (before, all of them told search engines they were copies of the homepage). Prices in structured data are in Singapore dollars.
- Trending search and video making show roughly how long is left under the progress bar.
- Voices: the phone option is now labelled "Scan a QR code with your phone" (the QR code was already there).

Checked: web typecheck, lint, 362 tests, guards and build; server gofmt, vet and tests. Homepage looked at in a real browser at desktop and phone width, light and dark; shots in `docs/proof/dec-2026/client-comments-2`.

Not checked: the trending search bar and the video bar on a signed-in page (the local site cannot sign in safely); the new end to end tests in `client/e2e/landing.spec.ts` (they run on CI).

Found, not changed:
- Blog posting from BabyLoveGrowth is already built (`POST /api/v1/callbacks/blog`, bearer key saved under Provider keys in the admin console) and matches their webhook docs. It needs the key saved and the URL given to them.
- "Your video is ready" email is built and on by default. It only reaches customers once a Resend key and a verified sender address are saved in the admin console; with the default sender Resend delivers to the account owner only. There is no WhatsApp message.

After the owner's answers (23 Dec 2026):
- Buttons: on phones two buttons that sit together are the same width. The hero pair shares one row in equal halves; the features and closing pairs stack at full width. No label breaks onto two lines at 320 px. Rule UI-14, guard `button-pair-widths`, tests in `home-css.test.ts`.
- Product screens inside cards keep light colours when the page is dark.
- Pictures: the people photos on the homepage and `auth-creator.jpg` now show Chinese men and women, all from Unsplash under the free licence (credits in `client/public/images/landing/CREDITS.md`). File names and sizes are unchanged. The sample founder in the mock screens is now "Mei Lin".
- `/about`, `/careers` and `/contact` are removed, with their sitemap entries, tests and page-map row.
- Creator plan gives 1,600 credits; the Large pack is 1,600 credits for S$249 (`server/migrations/070_creator_1600.sql`, not run anywhere yet).
- Ready-made music: 15 CC0 tracks listed for approval in `docs/client-comments-dec-2026/music-candidates.md`. None added.

Checked on 23 Dec: web build, typecheck, lint, 367 tests and guards; server gofmt, vet and tests. Homepage and pricing page looked at in a real browser at 1280 px and 320 px, light and dark; shots 11 to 20 in `docs/proof/dec-2026/client-comments-2`.

Not checked on 23 Dec: the sign-in page with its new picture (`auth-creator.jpg` is not used by any screen today), the end to end tests (they run on CI), migration 070 against a real database.

Now (waiting for the owner):
- Approve the new pictures and the music list (someone has to listen to each track first).
- Run migration 070 on production.
- The live site may show the old pictures for a while after deploy, because the file names are the same and the image cache keeps its copy.
- Old links to `/about`, `/careers` and `/contact` now show "not found"; say if they should send people to beyondwebsg.com.
- WhatsApp "video is ready" message: needs a WhatsApp Business provider.

Next: hero video (the owner makes it), end to end run on CI, then the lip-sync steps.

## Faster deploys (23 Dec 2026)

- A merge to main now deploys without running end to end again. It took a cancelled run and a hand-started "fast" run on each of the last five releases to get the same result.
- End to end still runs on every pull request. The server tests, web checks and malware scan still hold a deploy, and a database copy is still taken before a database change.
- To run end to end before a deploy: Actions > Check and deploy > Run workflow on main with "full" ticked.
- Check: `client/scripts/guards/deploy-workflow.test.mjs`.

Not checked: the workflow itself has not run yet; its first run is the merge of this change.

Open: end to end failed on the last two pull requests before this one and nothing blocks a merge when it fails.

## Proof check removed (23 Dec 2026)

- The check that failed a pull request with no screenshot is gone (`.github/workflows/proof.yml`). The owner works on this repository alone. The Proof section stays in the template as optional.

## Storage note removed (23 Dec 2026)

- The line "We keep a copy for 24 hours to play and trim it, then delete it." is gone from the screen where you set up a video from one you picked. Guard `no-storage-note` keeps it out.

Not checked: the screen in a browser (it needs a sign-in, which the local site cannot do safely).

## Progress carries on after a reload (23 Dec 2026)

- Closing the editor while a video is made and coming back no longer starts the bar and "time left" from zero. Each generation now saves when it started, and the bar counts from that.
- A video that was already running before this change gets its start time the first time it is opened again, so it carries on from the visit after that.
- Checks: `time-left.test.ts` (two new tests), guard `progress-keeps-its-start`.

Not checked: in a browser with a real video, because that needs a sign-in and a paid generation.

## Try again for a long video that stops (23 Dec 2026)

- A failed long video now shows a "Try again" button. It says what the missing parts cost, then makes only those. Finished parts stay on the timeline.
- If the balance is short it says so and links to billing. If the server refuses the retry, the banner goes back to failed with the reason.
- Each retry is a new purchase with fresh keys, saved with the project before it is sent. A second press does nothing.
- Checks: `core/long-retry.test.ts` (8 tests; the double-press one was shown failing with its guard removed).

Checked in a browser on a sample banner at desktop and 320 px: the button, the cost question, Cancel, no side scroll.

Not checked: a real retry end to end (it needs a sign-in and paid parts), the short-balance line on screen, and the finished clips staying put on a real timeline.

## Hero video (23 Dec 2026)

Branch `feat/hero-video`, pull request 63.

- The home page hero now plays the owner's screen recording: trending search, pick a video, the script, the final review, the editor. 52 seconds, 1.2 MB, silent, on a loop.
- Made from five recordings with ffmpeg: the Safari bar and black edges cropped away, the first half second of the fifth clip cut, sized to 1280 by 800. MyCut has no crop tool yet, so it was not used.
- A test keeps the file under 4 MB.
- The browser keeps the video and its first picture for a year, so a returning visitor does not download them again. The file name carries a number (`hero-tour-1.mp4`); a new video takes the next number.
- Cards: the first three "How it works" cards and the "A real video in one press" feature card now show stills of the real app, cut from the same recording (new video, configure, final review, script). The cards for editing, posting and results stay drawn, because the recording has no such screen.
- Checked in the browser at desktop and phone width: it plays, with no side scroll.
- Open: the recording shows other people's TikTok videos and the owner's name in the sidebar.

## Agent over the tour (22 Dec 2026)

Why: a property client picked a person, their own home video and a reference video, and got two separate scenes. The person was never in the home.

- Done: a photo of a person plus a place video now makes one video. The home video plays whole as the base, nothing redraws it. The person talks over all of it in a round bubble, in clips of up to 15 seconds each, made by the long-video runner that already makes talking parts. The home video is muted under their voice.
- Done: the editor's overlay track ("On top") holds video. The bubble can be dragged, resized and hidden, and a change holds for the whole video. Preview and browser export draw it with the same code.
- Done: captions come from the script when each clip lands, so nothing is listened to or paid for. Their timing is estimated; "Generate captions" still gives exact ones.
- Done: the planner writes the words room by room. The home video is watched once (one "study a video" charge, in the price shown) and each stretch of words is matched to what is in view. If watching or planning is slow, the script is shared out evenly.
- Done: the form says in one sentence how the person and the place are combined, and which picks are left out. The price shown is the talking, the voices and the one watch.
- Checked: unit tests, and by hand in a browser on test clips: the bubble over the video, drag, resize, hide, two clips in a row, captions, and a real browser export (1080x1920, 30 s, sound, bubble and captions in the file). Shots in `docs/proof/dec-2026/agent-over-tour`.
- Not checked: the whole journey on the local stack with fake providers (the Supabase images are not downloaded), the form note on the live form, and a real talking clip from kie.ai.
- Now: owner review, then an end to end test in `client/e2e` once the local stack can run.
- Next: use a short selfie video instead of a photo (needs a video lip-sync model checked on kie.ai). A cut-out with the background removed instead of a bubble (needs a background-removal model checked). One paid 30 second talking test, only after the owner says yes. Later and optional: true AI insertion of the person into the footage.

## Photo is a guide, not the first frame (27 Dec 2026)

Why: the client's long video opened every part on his saved selfie, and his room photos were not in it. He will not launch until one video is up to standard.

- Found: the line where the person talks was sent with their photo alone, and the model was told to "stay in the place and the light of that image". That is the selfie brought to life. Any model other than Seedance was also handed the photo as the opening frame.
- Done: that line is now filmed in the nearest room of the home (the room photos go with it). The words to the model say the photo is a guide to who they are and never the first frame, pose or crop.
- Done: a checked clip is always made by Seedance, even when an admin picked another model. The server now logs the model of every clip ("clip queued").
- Done: Import your own shows the photos and voices saved in Assets to pick from, with Add beside them.
- Found in the live job records: the Admin model was saved as Kling 3.0 on 16 Dec, so every clip opened on the selfie and the room photos and reference were dropped.
- Done: the clip prompt rewritten to the clean form from the research: `@Image 1` names, words in braces, a room sound line, chest-up framing, a late smile, one closing line of things to leave out.
- Done: ElevenLabs voice swap, off until its key is pasted in Admin, Providers. Seedance makes the clip with its own voice and lips; its sound is said again in the person's cloned voice and laid back under the picture.
- Not checked: no real clip made with the new prompt, and the voice swap has only met a fake ElevenLabs. The swap replaces the whole sound, so the room sound under the voice goes with it until one room sound is laid under the whole video in the edit.
- Done: the voice swap now runs after the clip is delivered (RULE VIDEO-64). The clip plays at once; the server swaps the voice in the background and replaces the saved clip under the same id. The long video strip in the editor shows a small "Cloning your voice" bar, keeps checking after the video is complete, and loads each clip again when its voice is ready. Leaving the page does not stop it.
- Done: with the voice key saved, every voice recorder (onboarding, Assets, import pop-up, phone) asks for the whole passage in a quiet, closed room (RULE VIDEO-65). With no key nothing changes. Users are never told which service is used.
- Not checked: none of this was opened in a browser or run against the real voice service. The bar and reload are only on long videos, not a single clip made on its own. A swap in progress when the server restarts is lost (the clip keeps its first voice). Not known yet: whether storage serves the replaced file straight away or an older cached copy for a while. A short recording is not refused, only asked to be longer.
- Done: Kling retired for new videos. The Admin model chooser and "Gemini picks" are gone from the page and the API; the server reads only a Seedance name from the database.
- Left: a clip under 4 seconds still goes to Kling 3.0, as Seedance cannot make one that short.
- Done: the price shown before a clip covers Seedance when the clip would be sent to it (13 credits a second against 8), so the charge is never above the price shown.
- Checked: server and app tests, lint, guards, type check. Each new test was shown failing with the fix taken out.
- Not checked: no paid render, so the look of the new clips has not been seen. The import pop-up was not opened in a browser. The model the client's video used could not be read from the logs.
- Now: owner review, then one paid test video.
- Next: decide whether room lines with nobody in them should also show the person.

