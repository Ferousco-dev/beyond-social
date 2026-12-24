# M12: More realistic videos

- [ ] **Lip sync** (Overall 2). Ready for the paid comparison, not decided yet. Built 16 Dec 2026:
  - Admin, Pricing page: "Talking faces" picks Kling avatar (current), OmniHuman 1.5 or OmniHuman 2.0; "Voice" picks ElevenLabs standard (current) or v4 (more natural, same voices). Defaults stay as before until the comparison picks a winner.
  - OmniHuman 2.0 needs 4 s of audio or more; shorter lines use Kling automatically. Its watermark is off.
  - Every talking clip is now watched by our AI for lips that miss the words, a blurring mouth or dead eyes, and made again once at our cost.
  - Next: one paid comparison on the same script (Kling vs OmniHuman 1.5 vs 2.0, standard vs v4 voice), about $2 to $4, then switch on the winner.
- [x] **Choose a hook type** (Overall 3). Built 16 Dec 2026: a "Hook" row on the video form (AI picks, Question, Bold claim, Problem, Before and after, Story, Number list, Myth buster). Picking one rewrites the opening and script; the AI's other suggested openings stay. Not yet clicked through in a browser (needs sign-in).
- [x] **Same person in every part of a long video** (built 16 Dec 2026, not yet tried on a paid run). Works on the default model now: every part gets the same person through Kling's "elements", from a hidden photo and close-up drawn once per video. Clips with no picture open on a hidden, AI-checked phone-style photo. On by default; admin can turn it off on the pricing page. About $0.20 more per video. Still to do: one paid long video to compare faces across parts (ask first).
- [x] **Remake prompt** asks for real phone footage instead of a "polished, cinematic look".
- [x] **Pick a camera, not type it**. Built 16 Dec 2026: a "Camera" row on the video form (Phone in hand, Selfie, Friend filming, Tripod at home, Old camcorder). The choice goes into every shot as one line, the server turns it into camera words, and the director films it that way instead of the default handheld phone. Not clicked through in a browser (needs sign-in) and not seen in a real video yet.
- [ ] **A more human voice**: newer ElevenLabs voice with breaths and pauses, one track per video.
- [ ] **Room sound and finish**: background sound, a few effects, upscale and light grain. Done on 24 Dec: a quiet room under any video with a voice, fades at joins, one voice level. Still open: effects, upscale and grain.
- [ ] Keep the client's goal in mind (Overall 4): realistic, professional, little effort.

Notes
- Research: reports/ in the main checkout (git-ignored): "Realistic AI video production methods" plus notes on Higgsfield and ElevenLabs.
- Owner decision: no approval steps for users. Type, press Generate, get a real-looking video, like Google Flow.
- Every test render costs real credits. Ask the owner before each one.
