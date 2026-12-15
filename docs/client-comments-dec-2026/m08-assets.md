# M8: Assets: video uploads and voice recording

- [x] **Video uploads for every asset type** (Assets 1). Faces, voices, products, environments and others accept video, not only JPG/PNG.
- [x] **Record voice in the browser** (Assets 2). Record button on the voices tab with the script shown.
- [x] **Record on phone with a QR code** (Assets 2). Show a QR that opens a recording page on the user's phone; the result lands in their assets.
- [x] Keep upload of pre-recorded files as a fallback.

## What was built (16 Dec 2026)

- Faces: a video opens a frame picker; the chosen moment is saved as a JPEG.
- Voices: a video or a recording the lip-sync cannot read has its sound taken out and saved as WAV. Products, environments and others already took video.
- "Record here": records with the script on screen, shows a level and timer, then listen back or record again. Capped at 4 minutes.
- "Use your phone": a QR code for this voice, for this account only, once, for 10 minutes. The computer shows the voice when the phone saves it. Needs migration 065.
- Not checked in a browser yet.
