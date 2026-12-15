# M7: Editor: chat, captions, music

- [x] **Chat asks before it spends** (Existing video 6). Before generating a scene (about 30 credits), the AI confirms what the user wants. Let the user pick which asset (person) to feature. Fixes the bug where a new scene used a different person. Done 15 Dec: the scene card already asked before spending, but it started on "No reference image" and never sent the video's description of its person, so each scene made someone new. Now a "Person" picker starts on "Same person as this video" and sends that picture, the person's description and the video's frame shape. It also lists saved faces from Assets and this project's pictures; picking someone else leaves the old description out. Checked in the browser on a test page (desktop and phone); a real scene (30 credits) was not made.
- [x] **Auto captions that work** (Existing video 7). "Generate captions" does nothing today. Make it work like CapCut: speech to text, word timing, styled captions burned or overlaid. Done 15 Dec: it listened to one clip only (the first, often a silent AI clip, while a long video's words sit in separate voice tracks) and its message flashed in the header. Now the browser mixes the whole video's sound, music left out, into one small file and the captions are made once, for one charge, over the whole video. "Getting the sound ready…", "Listening…" and the result ("Added 12 captions") or the reason it failed stay in the panel. Videos up to about 9 minutes. The mix was checked in the browser; a real caption run (10 credits) was not.
- [ ] **Built-in music** (Existing video 8). A library of royalty-free tracks to pick from, not only upload.


To check later (captions)
- [x] Find why the caption AI call failed on 15 Dec. The Render log said Gemini refused the request: "schema produces a constraint that has too many states" (a word list limited to 3000 items, each limited to 40 letters). This is likely why captions never worked for the client.
- [x] Fix: the limits are gone from the request and still enforced on the reply, with a test that keeps them out.
- [ ] After this reaches production, run one real caption test (10 credits) on a project with speech.
- [ ] Confirm the captions line up with the words when played.

Questions for the client
- Music: OK to use a free licensed library (for example tracks we license once), or do they have a music provider in mind?
