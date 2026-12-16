# M12: More realistic videos

- [ ] **Lip sync** (Overall 2). Lip movement is off from the script and looks fake. Research better lip-sync models (kie.ai options, HeyGen settings, a dedicated lip-sync pass) and compare on the same script.
- [ ] **Choose a hook type** (Overall 3). Let users pick the hook style (question, bold claim, problem, before/after, etc.) before generating.
- [x] **Same person in every part of a long video** (built 16 Dec 2026, not yet tried on a paid run). Works on the default model now: every part gets the same person through Kling's "elements", from a hidden photo and close-up drawn once per video. Clips with no picture open on a hidden, AI-checked phone-style photo. On by default; admin can turn it off on the pricing page. About $0.20 more per video. Still to do: one paid long video to compare faces across parts (ask first).
- [x] **Remake prompt** asks for real phone footage instead of a "polished, cinematic look".
- [ ] **Pick a look, not type it** (Selfie, Friend filming, Tripod at home, Old camcorder), from the Higgsfield research.
- [ ] **A more human voice**: newer ElevenLabs voice with breaths and pauses, one track per video.
- [ ] **Room sound and finish**: background sound, a few effects, upscale and light grain.
- [ ] Keep the client's goal in mind (Overall 4): realistic, professional, little effort.

Notes
- Research: reports/ in the main checkout (git-ignored): "Realistic AI video production methods" plus notes on Higgsfield and ElevenLabs.
- Owner decision: no approval steps for users. Type, press Generate, get a real-looking video, like Google Flow.
- Every test render costs real credits. Ask the owner before each one.
