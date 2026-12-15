# M5: Generation in the background

The biggest UX complaint in the editor.

- [x] **Hide failed parts** (Existing video 4). No row of "failed / Retry" parts. Retry quietly on the server; only tell the user if the whole video truly fails. Done 15 Dec: the server makes a failed part again with a fresh start, up to 3 tries; the editor shows one progress bar and no part list. Only a whole failed video gets a message, and the parts that were never made are refunded.
- [x] **Leave the page while it generates** (Existing video 4). Generation runs on the server; user can start other videos. Done 15 Dec: when the editor opens a long video it hands it to the server (table `long_videos`, migration 063), which makes 3 parts at a time, records voices, lip-syncs, copies each clip in and lands it on the timeline. Out of credits or a full plan limit pauses it with a plain line, and it carries on by itself. Long videos already running are handed over the same way, without paying again for parts already started. Not tested with a real generation.
- [x] **Your work list** (Existing video 4). The generating project shows "Generating..." with a progress bar. When done: green tick and a chime. Done 15 Dec: in the sidebar, a long video being made shows a spinner, "Generating…" and its progress; when it finishes the row gets a green tick (kept for a day) and a short chime plays if the page is open. The list is checked every 5 s while something is being made, otherwise every minute. Single short clips do not show here yet, only long videos. The chime is made in the browser, so there is no sound file to download.
- [x] **Notify when ready** (Existing video 4). Email when the video is done. WhatsApp is dropped (owner, 15 Dec): email only. Done 15 Dec: "Email me when a video is ready" now starts on (it was off, so most people got nothing); it can still be turned off in Settings. A long video's email opens its project in the editor; if parts could not be made, the email says the made parts are kept and the rest refunded. One email per video. Not checked with a real send.
- [ ] **Progress for new scenes** (Existing video 5). Adding a scene from chat shows a progress bar and a "scene ready" notice.

Decided
- Email only. No WhatsApp (owner, 15 Dec).
