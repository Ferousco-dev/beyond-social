# M7: Editor: chat, captions, music

- [x] **Chat asks before it spends** (Existing video 6). Before generating a scene (about 30 credits), the AI confirms what the user wants. Let the user pick which asset (person) to feature. Fixes the bug where a new scene used a different person. Done 15 Dec: the scene card already asked before spending, but it started on "No reference image" and never sent the video's description of its person, so each scene made someone new. Now a "Person" picker starts on "Same person as this video" and sends that picture, the person's description and the video's frame shape. It also lists saved faces from Assets and this project's pictures; picking someone else leaves the old description out. Checked in the browser on a test page (desktop and phone); a real scene (30 credits) was not made.
- [x] **Auto captions that work** (Existing video 7). "Generate captions" does nothing today. Make it work like CapCut: speech to text, word timing, styled captions burned or overlaid. Done 15 Dec: it listened to one clip only (the first, often a silent AI clip, while a long video's words sit in separate voice tracks) and its message flashed in the header. Now the browser mixes the whole video's sound, music left out, into one small file and the captions are made once, for one charge, over the whole video. "Getting the sound ready…", "Listening…" and the result ("Added 12 captions") or the reason it failed stay in the panel. Videos up to about 9 minutes. The mix was checked in the browser; a real caption run (10 credits) was not.
- [x] **Built-in music** (Existing video 8). A library of royalty-free tracks to pick from, not only upload. Done 15 Dec as AI music, chosen by the owner over a paid library (Epidemic Sound's API is $99 a month to go live; Spotify and scraping Audiomack are not legal for this). The Music panel has a "Make music" box where the person describes the music (the owner removed the mood pills on 15 Dec). The editor top bar now shows credits left, refreshed after every charge. One press costs 10 credits and makes two instrumental tracks on kie.ai (Suno V6, about $0.06 to us) as long as the video. Both are saved to "Your music" and the first goes under the video; a failed try is refunded. Server: job type "music", POST /api/v1/editor/music, POST /api/v1/editor/music/{id}/adopt?track=N, price row ai_music (migration 064). Checked with tests and in the browser against production, which has no music route yet; a real track (12 kie credits) was not made.


To check later (captions)
- [x] Find why the caption AI call failed on 15 Dec. The Render log said Gemini refused the request: "schema produces a constraint that has too many states" (a word list limited to 3000 items, each limited to 40 letters). This is likely why captions never worked for the client.
- [x] Fix: the limits are gone from the request and still enforced on the reply, with a test that keeps them out.
- [ ] After this reaches production, run one real caption test (10 credits) on a project with speech.
- [ ] Confirm the captions line up with the words when played.


To check later (music)
- [ ] Ask kie.ai support in writing who owns generated music and that users may post it on TikTok and Instagram. Their terms do not say; only a "Commercial use" label on the product page. Do this before the feature reaches real users.
- [ ] After deploy, make one real track (12 kie credits) and confirm both tracks save and play. kie.ai's music result shape is read from their docs, not seen live.
- [ ] Top up the kie.ai balance (a low-balance alert fired on 15 Dec).
- [ ] The button says "10 credits" in text; if the admin changes the ai_music price, change the label too.

Questions for the client
- Music: OK to use a free licensed library (for example tracks we license once), or do they have a music provider in mind?
