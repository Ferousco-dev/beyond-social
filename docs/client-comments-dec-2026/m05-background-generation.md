# M5: Generation in the background

The biggest UX complaint in the editor.

- [ ] **Hide failed parts** (Existing video 4). No row of "failed / Retry" parts. Retry quietly on the server; only tell the user if the whole video truly fails.
- [ ] **Leave the page while it generates** (Existing video 4). Generation runs on the server; user can start other videos.
- [ ] **Your work list** (Existing video 4). The generating project shows "Generating..." with a progress bar. When done: green tick and a chime.
- [ ] **Notify when ready** (Existing video 4). Email when the video is done. WhatsApp too if we add a WhatsApp sender.
- [ ] **Progress for new scenes** (Existing video 5). Adding a scene from chat shows a progress bar and a "scene ready" notice.

Questions for the client
- WhatsApp notifications need a WhatsApp Business API account (Meta, or a provider like Twilio) and cost per message. OK to start with email only?
