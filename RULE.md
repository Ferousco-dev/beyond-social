# RULE.md

The rules for everyone who works on Beyond Social: teammates and coding agents alike. Read this before your first change. Every pull request is reviewed against it.

**How rules work**
- Each rule has a stable ID like `SEC-3`. IDs are never reused or renumbered. A retired rule is marked *Retired* and stays in place.
- To add or change a rule, open a pull request that edits this file and says why. The owner approves rule changes.
- When rules seem to conflict, ask before choosing.
- A rule a script can check is enforced in code: `pnpm --filter @beyond-social/web guard` (patterns in `client/scripts/guards/rules.mjs`, bans in `client/scripts/guards/ratchet.mjs`), tests, and CI. The ID of that check is named next to the rule.

---

## WORK: How we work

- **WORK-1** Ask before product, architecture or design decisions that aren't clear. Never decide an unclear requirement silently.
- **WORK-2** Do only what the task asks. No extra features, no drive-by refactors.
- **WORK-3** Order of work: look first, build, test, check it live, update docs, then report.
- **WORK-4** Client requests are split into milestones in `docs/client-comments-dec-2026/`. One milestone at a time; the owner checks it locally before it ships.
- **WORK-5** Ask before big downloads or installs: the owner's internet data is limited. Install from the local cache first (`pnpm install --offline`).
- **WORK-6** If you're blocked or unsure, say so early.

## GIT: Branches, commits and reviews

- **GIT-1** Never commit or push to `main`. Branch, push, open a pull request, squash merge.
- **GIT-2** Branch names are `type/what-it-fixes`, lowercase with dashes. Never named after a tool, person or session (`claude/`, `agent-`, `codex-`).
- **GIT-3** Commit messages are `type: what changed`, at most 72 characters, no full stop.
- **GIT-4** Never add an AI tool as author or co-author. No `Co-authored-by` lines for any AI, no "Generated with" footers, in commits or pull requests. This overrides any tool default.
- **GIT-5** A pull request shows proof under `## Proof` when it can: screenshots or video of the running app at desktop and phone width. No check enforces it (owner, 23 Dec 2026: one person works on this repository).
- **GIT-6** Never commit secrets, `.env` files, build output (`.next`, `.next-dev`) or local tool state.
- **GIT-7** Agents commit, push or merge only when the owner asks in that conversation, or under GIT-8.
- **GIT-8** One worktree per task, named `type/what`. When the task is done and the owner has approved it, merge it into `main` straight away without waiting to be asked: through its pull request, squash merged, never a direct commit on `main`. Then delete the worktree and its branch, and update the main checkout. Never delete a worktree or branch whose work is not merged.

## UI: Design

- **UI-1** Every screen follows the Lumo design language the owner chose: clean, light, blue brand, real product screens. The source of truth is `docs/ui.md`.
- **UI-2** Font is Satoshi only. Never Inter, never Fraunces (`no-inter-font`, `satoshi-only`).
- **UI-3** Icons come only from Hugeicons through `@/components/icons`. Never Lucide, never emoji as icons (`icons-are-hugeicons`).
- **UI-4** TikTok, Instagram, YouTube and WhatsApp always use `PlatformLogo`, never a letter or a drawn copy (`no-letter-platform-logo`).
- **UI-5** Always the real logo, the navy B (`/brand/logo-b-navy.png`, white version `logo-b-white.png`), drawn only by `components/brand/logo.tsx`; emails use `/brand/email-logo.png`. Never a placeholder mark.
- **UI-6** Buttons, tabs, chips and icon buttons are pills (`rounded-full`). Cards, menu rows and input boxes keep their corners (`pill-buttons`).
- **UI-7** Action buttons use the `.btn` classes and are blue. Never black buttons (`no-black-action-buttons`).
- **UI-8** A focused field gets one quiet border, never a blue ring, never a ring stacked on a border (`no-blue-field-focus`, `no-double-field-focus`). No browser blue anywhere: no tap flash, no outline after a click, no blue text selection, no blue form controls. Keyboard focus keeps a brand-coloured ring.
- **UI-9** No purple gradients, no glassmorphism, no decorative dots (`no-decorative-dot`), no decorative animation unless asked.
- **UI-10** AI is shown with the Lightbulb icon, never sparkles or a magic wand (`no-sparkle-ai-icon`).
- **UI-11** Illustrations and product mockups look real: real-size layouts scaled down, varied real photos (free Unsplash licence only, never Unsplash+, credited in `public/images/landing/CREDITS.md`); people in them are Chinese men and women, as the client asked, never the same two images everywhere. No chart lines in illustrations.
- **UI-12** Less on screen. No helper lines, cost notes or plan labels a person doesn't need to act. If the page already says it, don't repeat it.
- **UI-13** The app top bar holds at most the menu, the workspace name, the theme switch and, on phones, search. Everything else goes in the account menu (`src/lib/top-bar.test.ts`).
- **UI-14** Every screen works on phones and desktops with no sideways scrolling. On phones, two buttons that sit together are the same width: both full width and stacked (`home-btn-pair`), or equal halves of one row (`home-btn-row`). A label never squeezes or breaks onto two lines, down to a 320 px wide phone. A landing button never sets its own width (`button-pair-widths`, `home-css.test.ts`).
- **UI-15** Light and dark both work in the app and on the homepage and pricing page; one sun/moon switch in the top bar and in the public header. Public pages opt in with `bs-themed`; the product screens inside cards stay light. The blog stays light.
- **UI-16** Empty states and first screens use unDraw illustrations in the brand colours.
- **UI-17** Reuse existing components before creating new ones. No new design system without approval.
- **UI-18** Forms don't stack every field in its own row with ragged widths. Related short fields sit side by side, two per row on wider screens (industry with your industry, country with platform). A field left alone on its row stretches to full width, so every row lines up. Phones stack one per row at full width. A long text field (a search, a prompt) gets its own full row.
- **UI-19** Phones get their own size scale, set once at the end of `client/src/app/globals.css` (like Lumo): smaller titles, the same body text, fields at 16px so iPhones never zoom, buttons at least 40px. Never a desktop layout shrunk down with `zoom` or `scale`; mockups inside a frame are the only thing scaled. Check: `src/lib/phone-scale.test.ts`.
- **UI-20** No cloud pictures or cloud layers on the public site (`no-clouds`). Backdrops are a plain colour or the navy to blue fade.
- **UI-21** Page wrappers use `overflow-x-clip`, never `overflow-x-hidden`, so sticky parts (the FAQ title, the pinned "How it works") stay in view (`sticky-safe-pages`).
- **UI-22** Public page sections keep 24 px at the sides on phones (`phone-side-padding`). The two hero buttons sit side by side.
- **UI-23** The letters after the B mark are medium weight, to match the mark's strokes (`logo-weight-matches-mark`).
- **UI-24** "How it works" stays on screen while the page scrolls and that scrolling moves the steps sideways; the arrows move one step (`scroll-pin.test.ts`, `e2e/landing.spec.ts`).
- **UI-25** A wait with no exact end shows a progress bar and roughly how long is left, from `timeLeft` in `lib/time-left.ts` (searches, video making).
- **UI-26** The root layout never sets a canonical address; each public page names its own with `pageMetadata` (`own-search-address`, `lib/seo/site.test.ts`).
- **UI-27** "About N videos a month" on a plan is worked out from the server's price for a second of video (`video_second_credits`), never typed in.
- **UI-28** A video that stops offers "Try again". It says the cost first, makes only what is missing, and is a new purchase with fresh keys, saved before it is sent so a reload cannot pay twice (`core/long-retry.test.ts`).
- **UI-29** New Video starts with the box, then "Use assets", "Reference video" and "Import your own" always in view, then "Plan my week" (client, 26 Dec 2026). No ready-made ideas. Shapes are called Portrait, Landscape and Square.
- **UI-30** "Plan my week" is open to everyone from day one and is written from the places and products the person saved. Every idea can be made from their photos, in plain words. Held by `TestANewPersonIsPlannedFromWhatTheySaved`, `TestAWeekIsPlannedFromOwnPlacesNeverPeopleOrStrangers` and `TestIdeasAreOnesWeCanMakeFromPhotos`.

## TEXT: Writing

- **TEXT-1** Text people read is plain, warm and short. No em dashes (`no-em-dash`), no hype words, no filler. Run it through the humanizer skill.
- **TEXT-2** Never name the AI providers or say how the product works inside (`no-provider-names-in-copy`, `no-our-ai-copy`).
- **TEXT-3** Same word for the same thing everywhere.
- **TEXT-4** Every prompt that writes words for a business (scripts, captions, week plans) carries `truth.Rule`: no invented prices, results, reply or delivery times, guarantees or names. Held by `TestPromptsForbidInventedPromisesAndTimes` in each package.
- **TEXT-5** Numbers and dates are written one way on every page: name the locale, never a bare `toLocaleString()` (`fixed-number-format`).

## ERR: Error messages

- **ERR-1** Every error says what happened and what to do next, in one or two plain sentences.
- **ERR-2** Never show raw errors: no stack traces, status codes, provider text or internal IDs. Mask at the boundary, log the detail on the server without secrets. See `docs/error-catalogue.md`.
- **ERR-3** Never blame the person. Sign-in and reset messages never reveal whether an account exists.
- **ERR-4** Talk about what the person sees, not how we work: no servers, logs, ids, "the team", "on our side" or "Something went wrong", and no error reference codes on screen. Checked by the `plain-error-words` guard (site) and `TestErrorMessagesSayWhatHappenedInPlainWords` (every API message).

## CODE: Code quality

- **CODE-1** Banned patterns, frozen by the ratchet (`client/scripts/guards/baseline.json`; a file may only lose them, a new file has none): `useEffect`, switching lint rules off, `dangerouslySetInnerHTML`, "for now" or workaround notes, and `//` comments. Make the code say it instead: a clear name, a type, a test or a guard. After removing some, run `guard:tighten`.
- **CODE-2** A real exception is marked on its line: `// guard-allow: <rule-id> (why)`.
- **CODE-3** TypeScript stays strict. No `any`, no `@ts-ignore`. Go code passes gofmt, vet and govulncheck.
- **CODE-4** No dead code, no placeholders, no fake implementations in merged code.
- **CODE-5** A page loads only what it shows first. Supabase, the tour and the empty-screen drawings come in when they are needed, and forms use `standardSchemaResolver` (guard `no-heavy-first-load`).
- **CODE-6** A list is read with one query and its file links are signed in one call, never one per row. Lists never open whole project documents (`internal/media/view_links_test.go`).
- **CODE-7** A picture keeps the same link for ten minutes, so the browser shows its saved copy. Who may see it is checked on every request.

## DATA: Dependencies and data

- **DATA-1** No new or upgraded dependency without the owner's approval. Anything not in `client/scripts/guards/approved-deps.json` fails.
- **DATA-2** Database changes are new numbered files in `server/migrations/`; never edit, rename or delete one that may be live (`server/scripts/migrations-unchanged.sh`, run by every check). They go live with the API: merging to `main` is the owner's approval, and the deploy takes a database copy first and stops if the copy fails (`.github/workflows/deploy.yml`, `backup.yml`).
- **DATA-2a** A deploy never breaks people who are mid-session (owner, 26 Dec 2026). A new migration only adds: dropping, renaming or tightening waits for a later release, once nothing uses the old part, and is marked `-- retired: <what>, unused since YYYY-MM-DD` (`TestADatabaseChangeNeverBreaksTheVersionPeopleAreStillUsing`). The API goes live before the site, and keeps accepting a field for one release after the site stops sending it. A page left open on an old version reopens itself once when it can no longer load its parts (`old-version.test.ts`).
- **DATA-3** Validate every input from outside: requests, files, AI replies.

## SEC: Security

- **SEC-1** Never trust the frontend. Prices, credits, plans and permissions are decided on the server.
- **SEC-2** Never put secrets in code, logs, commits or chat. Never print a key in full.
- **SEC-3** Every request checks sign-in and ownership on the server. Every guard is proven: break it on purpose, show a test fails, put it back.
- **SEC-4** Single-use and money paths get a concurrency test (many racers, one winner).
- **SEC-5** After sign-in, only same-site redirects, through `safeRedirect` (`safe-redirect.test.ts`). Connecting a social account is finished only by the signed-in person who started it (`TestASignInLinkSomeoneElseStartedCannotAttachYourAccountToTheirs`).
- **SEC-13** People never see a Go error's own text, a browser's exception text, or a signed storage link (`TestNoHandlerSendsAnErrorsOwnTextToPeople`, `export-error.test.ts`, `TestAFailedDownloadNeverCarriesTheSignedLinkIntoLogs`).
- **SEC-14** A server actions file (`"use server"`) exports only async functions and types. Anything else, such as a list of allowed values, stops every action in that file from running (`client/scripts/guards/server-actions.test.mjs`).
- **SEC-6** The owner's email and personal details never go to outside services.
- **SEC-7** A form with a password or key says `method="post"`, and its submit button stays disabled until the page script runs. Before that, the browser sends the form itself and would put every field in the address. Checked by the `secret-forms-post` guard.
- **SEC-8** Every page and route the app ships is on the served list in `client/src/lib/availability.ts`. Checked by `availability.test.ts`.
- **SEC-9** Every Go struct the API sends has `json:"snake_case"` names matching the site's schema, held by a test that reads the sent field names.
- **SEC-12** A password change signs every other device out at once. Held by `a new password signs every other device out at once` (`change-password.test.ts`).
- **SEC-11** The credit ledger only gains rows. The database refuses edits and deletes, and refuses deleting a profile that has credit history; a mistake is fixed with a correcting row (a credit adjustment). Closing an account soft-deletes the sign-in so nothing cascades. A nightly check alerts an admin if any balance is not the sum of its ledger. Held by `TestTheCreditLedgerRefusesEditsAndDeletes`, `TestAProfileWithCreditHistoryCannotBeHardDeleted`, `TestTheLedgerCheckFindsABalanceThatDoesNotMatchItsHistory` and `TestRemoveUserSoftDeletesSoTheProfileAndCreditHistoryStay`.
- **SEC-10** A payment adds credits or plan time only when Stripe's signed message shows exactly the amount and currency we asked for, and only once however often it arrives. The browser names a plan, an interval and a method, never a price. Held by `TestAPlanPaymentForTheWrongAmountAddsNothing`, `TestAPackPaidForTheWrongAmountAddsNothing`, `TestManyCopiesOfOnePaidMessageAddCreditsAndTimeExactlyOnce` and `TestBillingEndpoints`.
- **SEC-15** The owner's assistant reads failures at `/mcp`. It is read-only, closed until an admin sets an Assistant key of 32 characters or more, and never passes on a member's id or anything a browser wrote. Every failed job also messages the alert webhook and alert email at once: one message per kind of job in ten minutes, with the rest counted. Held by `mcp_test.go`, `monitor_test.go` and `jobs_test.go`.

## VIDEO: How videos are put together

- **VIDEO-1** A person and their own place video are one video, never two parts. The place video plays whole and untouched as the base, and the person talks over all of it in a bubble on the overlay track. No clip is made of the person alone, and no AI redraws the footage. Client complaint, 22 Dec 2026. Held by `tour.test.ts`, `long-schedule.test.ts` and `TestATourMakesOnlyThePresenterTalkingNeverAClipOfThePlace`.
- **VIDEO-2** A video on the overlay track is always a bubble, so it can never cover the main video. Moving, resizing or hiding it holds for every clip of that presenter. Preview and export draw it with the same code (`drawFrame`). Held by `bubble.test.ts` and `long-layout.test.ts`.
- **VIDEO-3** Sound is finished the same way in preview and export. Every clip and sound fades at its edges, except through a split. In the export every voice is brought to one level and music moves with them; sounds that are not speech are never turned up. A video with a voice has a quiet room under all of it. Held by `voices.test.ts`, `loudness.test.ts` and `room-tone.test.ts`.
- **VIDEO-4** A planned part with words is filmed with the words in it: the video model makes the voice and the lips in one clip. It is never sent to a recorded voice and a lip-synced photo; only a tour keeps that road. The price shown first covers a clip with its sound on. Held by `TestWordsTheVideoModelSaysAreFilmedWithSoundAndNeverSentToTheVoiceOrThePhoto`, `long-video.test.ts`, `server-long-video.test.ts` and `part-cost.test.ts`.
- **VIDEO-5** A person's voice recording goes to the video model only with their photo, only in a part they speak in with the sound on, and at a length the model takes (a longer one is cut to fit, never dropped). Anything else is left out and the clip is still made. Held by `voice_sample_test.go`, `TestAPickedPersonsVoiceGoesWithEveryPartTheySpeakInAndNoOther`, `asset-use.test.ts` and `server-long-video.test.ts`.
- **VIDEO-6** A person's photo picked with their saved voice goes down the clip road and is filmed speaking; it is not a talking photo (owner, 24 Dec 2026). Held by `asset-use.test.ts`.
- **VIDEO-7** A Seedance clip with a picked person follows real things only: the person's own photo first, then the real pictures of what the part shows, then their voice. Nothing is drawn in between, and a first frame is never sent with references. Clips are 720p. Held by `seedance_real_test.go`.
- **VIDEO-8** With automatic choice on, a clip with a picked person is only ever offered the Seedance models that are switched on and priced, per shot. No answer, or an answer outside them, falls back to Seedance 2.0 before 2.0 Fast, 2.5 and Mini. Held by `TestGeminiChoosesTheSeedanceModelForEachShotOfARealPerson`.
- **VIDEO-9** A group on Assets makes a video only when it has a consented face photo and a place. Its one button adds what is missing first. Held by `group-video.test.ts`.
- **VIDEO-10** Place pictures named for the same room share one shot, the first and up to 7 more, and they go only with a picked person. Held by `asset-use.test.ts`, `group-video.test.ts` and `TestMorePhotosOfARoomGoWithItsPartAndOnlyWithAPickedPerson`.
- **VIDEO-11** A scene made again from the chat changes nothing until its new clip is ready, takes the old clip's place, and never runs longer than it. Held by `core.test.ts` and `scene-person.test.ts`.
- **VIDEO-12** A wait is shown as a number only up to ten minutes. Past that, or late, the banner says the job is still going, and promises an email only where one is sent. Held by `time-left.test.ts`.
- **VIDEO-13** A voice sample is leveled to speaking loudness before a model copies it; when that fails it is sent as saved, never dropped. Held by `voice_sample_test.go` and `ffmpeg_test.go`.
- **VIDEO-14** Every part of a real tour carries the same camera distance. Held by `seedance_real_test.go`.
- **VIDEO-15** Zooms follow the captions, never touch a person in a bubble, never show past the picture's edge, and keep fades set by hand. Held by `speech-zooms.test.ts`.
- **VIDEO-16** Changing a caption spends nothing. "Say this" only proposes; the clip is made again with its own face, voice and rooms, and none of those is sent when someone else or another picture is picked. Held by `say-this.test.ts` and `scene-person.test.ts`.
- **VIDEO-17** The AI proposes 15 seconds or less unless the idea names a longer length. Held by `autofill_test.go`.
- **VIDEO-18** A clip where the person says words is checked for lips that miss the words, on every model. Held by `TestAClipWhereThePersonTalksIsCheckedForLipsThatMissTheWords`.
- **VIDEO-19** A real tour's framing is fixed: the shot writer is given it and never writes another, and the shot is not also called handheld. Held by `TestTheShotWriterNeverOverridesTheFramingOfARealTour`.
- **VIDEO-20** The script and caption writers write for a property agent showing a home, never for a business selling a product. Held by `TestTheWritersWriteForAPropertyAgentShowingAHome`.
- **VIDEO-21** Words said to camera are paced at 2 a second (2.5 for words heard over pictures), on the server and in the plan review. Held by `TestWordsSaidToCameraArePacedSlowerSoLipsKeepUp`, `TestAPartSaidToCameraHoldsFewerWordsThanOneHeardOverPictures`, `review-plan.test.ts` and `tour.test.ts`.
- **VIDEO-22** Only a short piece of a reference video is ever sent to kie, never the whole of it (owner, 26 Dec 2026, replacing "never sent" of the day before): at most 5 seconds, cut where the line follows it, silent, and drawn as a stick figure on black, so no face, clothes, room, words or voice can be copied. Only for a clip where a person is seen moving, and only a piece where a person was found. People never see the figure (`moves-stay-hidden`). It may add to the price of a clip but never more than a tenth. Gemini still writes the same movement in words, so a piece that is refused or cannot be used never stops the clip: the next try goes without it. Held by `reference_test.go`, `TestAReferencePieceIsAShortSilentStickFigureOnBlack`, `TestAPieceWithNobodyInItIsNeverSent`, `TestAFigureIsKeptOnceForItsOwnerAndARealVideoIsNeverSentInItsPlace`, `TestAPartFollowsItsPieceOfTheReferenceAndTheNextTryGoesWithoutIt` and `sent-scene.test.ts`.
- **VIDEO-23** A video made from a reference costs the same as one without. The only extra is Gemini watching it once (`video_analysis`), shown on the button. Every clip is charged for its own seconds.
- **VIDEO-24** Gemini watches a reference at 3 frames a second, without deep thinking (owner, 25 Dec 2026), and writes the framing, camera move, presenter's moves, words and cut of every shot. Held by `TestTheVideoIsWatchedCloselyForEveryCameraMoveAndGesture`.
- **VIDEO-25** The reply format sent to Gemini has no length or count limits: with them on every field Gemini refused it as "too many states" and every analysis failed. Our side trims the reply instead. Held by `TestTheReplyShapeIsSimpleEnoughForGeminiAndTheReplyIsTrimmedHere`.
- **TOUR-1** A new person is taken to the tour's first page once, from the landing page only, and never pulled back. Held by `start-gate.test.ts`.
- **VIDEO-3** When picked assets will be combined, or left out, the form says so in one plain sentence before anything is made. Held by `tour.test.ts` and `asset-use.test.ts`.
- **VIDEO-26** Seedance 2.0 makes every clip until an admin picks another model (owner, 25 Dec 2026). Only a clip under 4 seconds, which Seedance cannot make, falls back to Kling 3.0. The pricing page counts videos at the default model's price. Held by `TestSeedanceMakesEveryClipUntilAnAdminPicksAnotherModel`, `TestSeedanceIsTheModelUntilAnAdminPicksAnother` and `TestThePricingPageIsToldWhatASecondOfVideoCosts`.
- **VIDEO-27** Every asset speaks in the person's own voice unless that voice is taken off it or it has its own. Taking it off one asset never touches the others or the recording. A video uses the voice of the asset it starts with. Held by `cards.test.ts`, `start-video.test.ts` and `TestLibraryGroupsFileAssetsOnlyForTheirOwner`.
- **VIDEO-28** The first reference video saved is followed by every asset, unless it is taken off one or that asset has its own (owner, 26 Dec 2026). A saved reference is watched and paid for once, and its copy is kept while an asset uses it. A video whose places are the person's own footage does not bring it, since that footage plays as filmed. Held by `cards.test.ts`, `start-video.test.ts`, `past-failures.test.ts` and `library_reference_test.go`.
- **VIDEO-29** A video reads only the notes of the assets it shows, so one home's price is never said in another's video. Held by `TestAVideoReadsOnlyTheNotesOfTheAssetItShows`.
- **VIDEO-30** A script line never stops in the middle of a sentence, even when the planner gives no answer: the planner is asked again, then only whole sentences or phrases are kept. Held by `tour.test.ts`.
- **VIDEO-31** A finished clip is paid for, so a slow download carries on from where it stopped and never starts again. Its size limit and address checks stay, and two versions of a file are never joined. Held by `TestASlowDownloadCarriesOnFromWhereItStopped`, `TestASlowDownloadStillStopsAtItsLimits` and `TestAFileThatChangedIsNeverJoinedToItsOldHalf`.
- **VIDEO-30** A clip follows the reference video, never the crop or pose of the person's photo (owner, 26 Dec 2026). The photo only says who the person is; the shot's words say how the clip opens, how close the camera is and how it moves. The person comes on where the reference shows someone on camera, so a reference that opens on a room opens the video on a room. Held by `TestACheckedPersonIsFilmedTheWayTheShotSaysAndNotTheWayTheirPhotoIsCropped` and `copy-reference.test.ts`.
- **VIDEO-31** A video Gemini watched for a person is kept in our database and used again when the same link or file comes back, with no second watch and no second charge. One made with extra instructions, or of a part of the video, does not count. Held by `TestAVideoIsWatchedAndPaidForOnce` and `TestAVideoWatchedOnceIsFoundAgainByItsLinkOrFileOnlyForThatPerson`.
- **VIDEO-32** Where the reference shows someone on camera, the person is filmed inside the property's own room: their face photo and that room's photo go to Seedance together, and their photo's background is never used (owner, 26 Dec 2026). Where it shows nobody, the room is shown alone with their voice over it. A model that takes one picture opens on the person, never on a room with a stranger. Held by `copy-reference.test.ts` and `TestAPersonInARoomIsSentAsTheirFaceAndThatRoom`.
- **VIDEO-33** The confirm page shows exactly what each clip sends: the files in order and the whole prompt, built by the same code that sends it. A clip the person checked is never rewritten and its model is fixed, so nothing changes after they press Make video (owner, 26 Dec 2026). Showing it uploads, makes and charges nothing. Held by `TestThePreviewIsExactlyWhatIsSent`, `TestACheckedClipsModelIsTheOneItWasShownWith`, `TestAPreviewShowsWhatIsSentAndMakesNothing` and `sent-scene.test.ts`.
- **VIDEO-34** The length is Auto until the person picks one, and a picked length is made exactly. Auto follows the reference, or the script when there is none, and stops at 60 seconds. The video is cut where the reference is cut, in clips of 4 to 15 seconds, 24 at most; a much longer video repeats the reference's cuts instead of slowing them down (owner, 26 Dec 2026). Held by `cuts.test.ts`.
- **VIDEO-35** An edit made by hand on the confirm page (words, shot, picture, or a line removed) is sent to Gemini with every line, and the rest is made to fit it (owner, 26 Dec 2026). The edit's meaning and facts stay, pictures and lengths never move, a silent line stays silent, and Undo brings back what was typed. If it fails, the edit stays as typed. Held by `adjust_test.go`, `TestAHandEditIsAdjustedOnlyForSomeoneSignedIn` and `lines.test.ts`.
- **VIDEO-36** A voice is sent to the video model only as WAV or MP3; it refuses the whole clip for anything else. Held by `TestAQuietVoiceIsBroughtUpToSpeechLevel` and `TestOnlyAKindOfRecordingTheModelTakesIsSent`.
- **VIDEO-37** When a clip fails the person is told straight away, never left waiting (owner, 26 Dec 2026). A refused clip is not tried again unchanged. When an upload is to blame the page names it, opens Assets at that file, and trying again uses the new one. Held by `refusal_test.go`, `TestARefusedClipIsNotTriedAgainAndSaysWhatToChange`, `TestAClipBeingMadeAgainSaysSo` and `part-fix.test.ts`.
- **VIDEO-38** Spoken words sound like a real person talking (owner, 26 Dec 2026). A room is shown and named: "Here is the kitchen", never "step into the kitchen". Where there is a reference, Gemini is given the words it heard and follows how that person talks, never their sentences, opinions or facts. Every prompt that writes spoken video lines carries `speech.Rule`, and a line too long to say is written again once. Held by `TestTheScriptIsWrittenTheWayPeopleTalk`, `speech_rule_test.go` and `copy-reference.test.ts`.
- **VIDEO-39** A room with nobody in it gets one small, slow camera move inside what its photo shows. A long move makes the video model invent the rest of the room (owner, 26 Dec 2026). A move the person types themselves is kept. Held by `TestARoomWithNobodyInItIsShownWithOneSmallMove`.
- **VIDEO-40** Gemini is the director (owner, 26 Dec 2026). It sees the person's photo and each part's photo, opened only as their owner, and says how the body and the camera move with the words. The person never just stands and gestures. A plan it gets wrong is asked for again once, keeping its shots, so a video does not fall back to a chopped script with no movement. Held by `pictures_test.go`, `shrink_test.go` and `speech_rule_test.go`.
- **VIDEO-41** Creating an account asks only for a name, an email, a phone and a password (owner, 26 Dec 2026). The face, voice and property are asked for when a video is made, only the ones still missing, and the property can be skipped. Someone who had pressed Make video goes straight on to it once those pages are saved. An account with no name or phone opens on that short page first, and nobody makes a video without them, admins included. Held by `TestAnAccountIsReadyWithANameAndAPhoneOnly`, `TestNothingIsMadeBeforeSetupIsDoneAndTheEmailIsProven`, `schemas.test.ts`, `setup.test.ts` and `start-video.test.ts`.
- **VIDEO-42** Times read from a watched video are real seconds. Gemini writes 1:05 as 105, so they are put right against the video's own length before anything is placed by them. Held by `clock_test.go`.
- **VIDEO-43** The New Video box never asks for something without a way to give it there. With nobody in the video it shows "Pick a person", and Make video opens that choice. An asset with no person is shown by the only one saved. Held by `start-video.test.ts` for who is picked.
- **VIDEO-44** Everything saved can go in a video (client and owner, 26 Dec 2026). New Video offers every asset with a photo or video, and one more for photos no asset holds. An empty asset is not offered. With one property saved, it is already in the box. A person brings the voice saved with them, or the only voice there is. Held by `start-video.test.ts`, "everything saved can go in a video".
- **VIDEO-45** The Assets page has two sections and nothing outside them (client and owner, 26 Dec 2026). People holds every face and voice, wherever it was filed. Properties holds one card each. A photo no property holds is shown beside them under "Not in a property", and can be moved or deleted. Held by `cards.test.ts`, "nothing saved is left outside People and Properties".
- **VIDEO-46** A saved photo says how the place looks. It is never the frame a clip opens on (client and owner, 26 Dec 2026). A person is filmed from where someone holding a phone would stand. A room with nobody in it opens already moving, closer in, and still stays inside what its photo shows (VIDEO-39). Nothing is added to or taken from the place. Held by `TestAPhotoSaysHowThePlaceLooksAndIsNeverTheOpeningFrame`.
- **VIDEO-47** Photos alone start a video from Assets, and new photos are added from inside the Use assets sheet. Nobody is sent to another page to finish a video. Check: `group-video.test.ts` "photos alone can start a video". (client and owner, 26 Dec 2026)
- **VIDEO-48** Nothing is asked between Make video and the script. A video to copy is added in the box only. Check: `straight-on.test.ts`. (owner, 26 Dec 2026)
- **VIDEO-49** Approving faces and voices is one small tick box above them, never a link or button under each file. Check: guard `consent-is-one-tick`. (owner, 26 Dec 2026)
- **VIDEO-50** The server refuses a video that uses a face or voice nobody ticked permission for; the browser box is not trusted. Check: `TestALongVideoCannotUseAFaceNobodyGavePermissionFor`. (26 Dec 2026)
- **VIDEO-51** A voice is never guessed between people: with several people and several voices saved, the box ticks only the places. Check: `start-video.test.ts`. (26 Dec 2026)
- **VIDEO-52** A message never says credits came back when something made for the part was charged. Check: `TestAClipThatCanNeverBeSavedStopsTheVideoAndNeverSaysItWasFree`. (26 Dec 2026)
- **VIDEO-53** When the AI does not answer the first ask for a script, the page asks once more before showing an error; a refusal a second ask cannot fix is shown at once. Check: `second-try.test.ts`. (26 Dec 2026)
- **VIDEO-54** Import your own asks for the person's photo as well as their voice. The photo is saved with the person, and goes in the video only after the permission tick. Check: `import-asks-for-face.test.ts`. (26 Dec 2026)
- **VIDEO-55** The Reference video pop-up on New Video shows "Use this video" once a video is there, so nobody has to press the X. Check: `reference-sheet.test.ts`. (26 Dec 2026)
- **VIDEO-56** Add your property and Add yourself open as a pop-up like Import your own and follow the light or dark theme; only sign-in and first setup stay light. Check: `setup-follows-theme.test.ts`. (26 Dec 2026)
- **VIDEO-57** A saved photo, of the person or of a room, is a guide and never the frame a clip opens on. A clip the person checked is always made by a Seedance model, which follows photos without opening on them, even when an admin switched another model on. Check: `TestACheckedClipIsNeverMadeByAModelThatOpensOnThePhoto`, `TestAPersonsPhotoIsAGuideToWhoTheyAreAndNeverWhereTheClipStarts`. (client, 27 Dec 2026)
- **VIDEO-62** The clip prompt follows the model's own guide and stays clean (owner, 27 Dec 2026): files are named `@Image 1` and `@Audio 1`, spoken words sit in braces, a sound line asks for the quiet sound of a real room, and the few things to leave out come once at the end. It says what to show; a long list of "never" made stiff clips with a silent room. The wording around a shot stays under 235 words. Check: `TestTheClipPromptIsCleanAndAsksForTheSoundOfARealRoom`.
- **VIDEO-63** A person's own voice is put on a clip after it is made, never asked of the video model alone (owner, 27 Dec 2026). With an ElevenLabs key saved, the clip's sound is said again in their cloned voice with the same timing and laid back under the same picture, so the lips still match. With no key, no words, no recording or a failed step, the clip keeps the model's own voice and is never lost. One recording is cloned once. The key is never in an error or a log. Checks: `server/internal/voiceswap/voiceswap_test.go`, `TestTheSoundOfAClipComesOutAloneAndGoesBackAsItsOnlySound`.
- **VIDEO-64** Nobody waits for their own voice (owner, 27 Dec 2026). A clip is handed over and plays at once with the voice it was made with; the swap runs on the server after that and puts the new clip in place of the saved one under the same id, so leaving the page changes nothing. The editor shows one small "Cloning your voice" bar while any clip is being swapped and loads each clip again when its voice is ready. A swap that fails, or is lost for ten minutes, shows nothing and keeps the clip. Checks: `TestTheClipPlaysAtOnceAndItsOwnVoiceArrivesBehindIt`, `TestAClipThatIsNotSwappedSaysNothingAboutItsVoice`, `TestANewVoiceTakesThePlaceOfTheClipAlreadySavedAndKeepsItsID`, `TestASwapLostToARestartStopsSayingItIsCloning`, `TestTheEditorIsToldWhichClipsAreGettingThePersonsOwnVoice`, `voice-swap.test.ts`.
- **VIDEO-65** When voices are cloned, every voice recorder asks for the whole passage in a quiet, closed room, about a minute; when they are not, it says nothing new (owner, 27 Dec 2026). The browser is only told `long_voice`, never which service makes the voice. A short recording still saves. Checks: `TestTheRecorderIsToldToAskForALongPassageOnlyWhenVoicesAreCloned`, `voice-audio.test.ts`, guard `no-provider-names-in-copy`.
- **VIDEO-66** A person filmed in a room takes only their looks from their own photo; the room's photo lights them (owner, 27 Dec 2026). A face that keeps the light of its selfie looks shiny and pasted in. The wording around a shot stays short: `TestTheClipPromptIsCleanAndAsksForTheSoundOfARealRoom` caps it, so a new line means cutting another. Check: `TestAPersonInARoomTakesOnlyTheirLooksFromTheirPhotoAndTheirLightFromTheRoom`.
- **VIDEO-67** Captions have a font, a key word font, size and capitals, an outline and an arrival animation, all drawn by the editor and never by the video model (owner, 27 Dec 2026). Every font is a file under `client/public/fonts/captions` with an open licence; every animation ends at rest so a paused frame shows the plain caption; a project saved before fonts existed opens and looks as it did; an export waits for the fonts before its first frame. Checks: `caption-look.test.ts`.
- **VIDEO-68** Whoever holds the phone when a clip opens holds it to the end (client and owner, 27 and 28 Dec 2026). `filmed_by: other` is one take, whole body, three metres away; `filmed_by: self` is one take, chest up, the phone in their own hand. Each has its own framing, the close lines never go with `other`, and every line of a video that shows the person is filmed the same way. The check page asks: Selfie, Friend filming, or Like the video when one is copied. Checks: `TestAClipFilmedBySomeoneElseStaysWideWhileThePersonSpeaks`, `TestASelfieStaysInThePersonsOwnHandForTheWholeClip`, `TestAPartFilmedBySomeoneElseIsAskedForThatWayAndOnlyWhereThePersonIsSeen`, `sent-scene.test.ts`.
- **VIDEO-69** Nobody starts from an empty box (client, 28 Dec 2026): New Video offers ready-made full briefs that name their property and say what the person does, room by room, how it ends and how they sound (owner, 28 Dec 2026: a short one leaves the script to guess). They leave who is filming to the script page, leave no blank to fill, state no fact nobody gave, and never replace words the person typed. Check: `starters.test.ts`.
- **VIDEO-70** Every clip with words names the language they are spoken in, taken from the words themselves. Left out, the video model once said English lines in Chinese (client, 28 Dec 2026). Check: `language_test.go`.
- **VIDEO-71** A video is made in full or not begun: before its first part is paid for, the kie.ai balance is checked against the whole video, and against what other videos being made still need. An unread balance stops nobody. Only an admin sees the account and the numbers (owner, 28 Dec 2026). Check: `internal/funds`, `funds_test.go`.
- **VIDEO-72** New Video asks once what the person does, and its ideas and wording follow that industry; "property" is said only to people in real estate (client, 28 Dec 2026). Check: `starters.test.ts`, `words.test.ts`, `industry_test.go`.
- **VIDEO-73** A saved voice goes with a person only when it is known to be theirs: saved in the same asset, picked for them before, or the only voice of the only person. A woman was once given a man's voice because it was the only one saved (client, 28 Dec 2026). With no voice, Make video asks for one once. Check: `whose-voice.test.ts`.
- **VIDEO-74** A change typed on the check page that is about length ("make it shorter", "15 seconds") changes the seconds of the video and its price, not only its words. A change to one piece, or a time that is something to say ("5 minutes from the MRT"), leaves the length alone (client, 30 Dec 2026). Check: `length-asked.test.ts`.
- **VIDEO-61** Kling is retired for new videos and the Admin page does not choose the video model (owner, 27 Dec 2026). The model is Seedance 2.0. Only the `video.engine` row in the database can name another one, and only a Seedance name is read from it; anything else is Seedance 2.0. Kling still makes talking photos, and a clip under 4 seconds, which Seedance cannot make. Checks: `TestOnlyASeedanceModelIsEverReadFromTheSavedSetting`, `TestTheAdminPageCannotChooseTheVideoModel`, guard `no-video-model-chooser`.
- **VIDEO-60** The price shown before a clip is made covers Seedance whenever a checked clip could be sent to it, so nobody is charged more than they were shown. Check: `TestThePriceShownCoversSeedanceWhenACheckedClipWouldBeSentToIt`. (27 Dec 2026)
- **VIDEO-58** A line on the person's own photo is filmed in the nearest room of the home; their photo is never sent alone. Check: `sent-scene.test.ts`. (client, 27 Dec 2026)
- **VIDEO-59** Import your own offers the photos and voices already saved in Assets, and a pick replaces the one in the video. A photo or voice without the permission tick is never offered. Check: `import-asks-for-face.test.ts`, `start-video.test.ts`. (client, 27 Dec 2026)
- **SEC-FACE-1** Deleting a face or voice erases its stored file too, the file before the record. Check: `TestDeletingAFaceOrVoiceErasesItsFileAndNothingElseDoes`, `TestAFileThatCannotBeErasedKeepsItsAssetAndAStrangerErasesNothing`. (owner, 26 Dec 2026)

## COST: Paid services

- **COST-1** Never start a real video, avatar or voice generation while testing without asking. Credits are limited and not refunded.
- **COST-2** Live Apify (trending) runs cost credits: test with the fake providers first and ask before a live run.
- **COST-3** `client/.env.local` and `server/.env` point at production. Never submit sign-up, sign-in or payment forms from a local site, and never press buttons that spend credits.
- **COST-4** A page never gives up on a paid job before the server does, and a status read that failed because the API was slow or asleep never ends a wait. Held by `search-timing.test.ts`, `job-timing.test.ts` and `read-failure.test.ts`.
- **COST-5** A search is charged only when its owner gets the results. Empty searches are refunded at once, unread ones after 30 minutes. Held by `charge_test.go` (discovery) and `TestASearchNobodyReadIsRefundedOnlyAfterItHasWaitedToBeSeen`.
- **COST-6** Every charge closes, even when the process stops mid-request: the sweeper refunds request charges after 15 minutes. A retry never pays again for a part that already finished. Held by `TestAnAIChargeCutOffByARestartIsRefundedOnlyOnceNoRequestCouldStillBeRunning` and `TestAFailedClipIsMadeAgainWithoutPayingForItsFinishedVoiceAgain`.
- **COST-7** Nobody is held to a number of credits a day (owner, 27 Dec 2026). `daily_user_limit` is 0, which turns it off; a number of videos a day for each plan takes its place once the client names it. Held by `TestNobodyIsStoppedByADailyLimitWhenItIsOff` and `077_daily_limit_off.sql`.

## CAST: One path for video

Every video is going onto one path: Cast, Script, Shots, Clips, Edit. The plan and its order are in `docs/one-path-video.md`.

- **CAST-1** The pictures drawn for a look are saved in `cast_sheets`, never held in memory only, so a restart or a second server shows the same person (`TestARestartKeepsTheSameFace`).
- **CAST-2** A saved sheet belongs to one person and is only ever read with their id (`TestASavedSheetBelongsToOnePersonAndKeepsItsNewestPictures`).
- **CAST-3** A sheet missing its close-up is not saved. KIE's links are trusted for 12 days (20 hours for a picture we sent back), and after that the sheet is served again from the person's own copy, never redrawn while the copy exists (`TestAnOldFaceComesBackFromOurCopyNotANewDrawing`, `TestAFaceWhoseCopyIsGoneIsDrawnAgain`).
- **CAST-4** The cast never blocks a video: if it cannot be read or written, the look is drawn as before (`TestACastThatCannotBeReadStillDrawsAFace`).
- **CAST-5** Every drawn cast picture is copied into the person's own storage, and only a real JPEG, PNG or WebP is kept (`TestADrawnFaceIsCopiedIntoOurOwnStorage`, `TestAdoptPictureKeepsOnlyRealPicturesAsTheUsersOwn`).
- **CAST-6** Only the owner lists, renames or removes a cast member, and the list never shows storage ids (`TestOnlyTheOwnerSeesRenamesAndRemovesTheirCast`).
- **CAST-7** A change on screen that the server refuses or that throws is put back with a message (`cast-view.test.ts`).
- **CAST-8** One set of shot rules, in `server/internal/scenes`: a cut runs 2 to 5 seconds, a clip has at most 5, and the cuts add up to the clip exactly. Every planner uses it; none keeps its own numbers (`TestEveryPlanAddsUpAndCutsEveryTwoToFiveSeconds`, `TestAPartOfALongVideoIsCutIntoShotsOfTwoToFiveSeconds`).
- **CAST-9** A part of a long video is filmed as its short cuts, never one long take, unless it is said to the camera or is the person's own footage (`TestAPartSeenOverPicturesIsCutIntoShortShots`, `TestAPartPlannedAsShortShotsIsFilmedAsThoseCuts`, `TestAPartSaidToTheCameraOrFromFootageNeverCarriesShots`).
- **CAST-10** Shots from the browser are checked again on the server: 2 to 5 of them, 2 to 5 seconds each, something to show, adding up to the part (`TestTheBrowserCannotSendABadVideo`).
- **CAST-11** A long video is planned before any credit is spent, and the person reads and can change every shot and line first. The video is then made from the plan they saw, not planned again (`review-plan.test.ts`, `draftLong` and `startGeneration` in `start-generation.ts`).
- **CAST-12** An empty shot, a shot too long to send, or more words than a part has time for stops the Confirm button with a plain message (`planProblem`, `review-plan.test.ts`).
- **CAST-13** Only a cast member saved with a face and drawn in the video's shape can be picked, and picking one makes the video use that member's look word for word (`castChoices`, `chosenCast`, `review-plan.test.ts`).
- **CAST-14** A shot of a saved cast is short (at most 280 characters of direction) and never describes the person, their clothes or the place again; the pictures decide those. It ends with the video's one light (`TestAShotOfASavedCastIsShortAndNeverDescribesThemAgain`, `TestAPartOfALongVideoWithASavedCastUsesTheShortShot`).
- **CAST-15** No prompt asks for flaws (blemishes, pores, clutter, lint). A model asked for flaws draws them far too strongly (`TestNoPromptAsksForFlaws`).
- **CAST-16** Words are cleaned into speech before a voice reads them: no links, symbols or emoji, dashes become pauses, shouted capitals become plain words. The voice is asked for a moving delivery, never the provider's flat default (`TestWordsAreCleanedIntoWhatAPersonWouldSay`, `TestTheVoiceIsAskedToSpeakLikeAPersonNotAnAnnouncer`).
- **CAST-17** A long video that stops says which parts are missing, why when they share a reason, and that they were not charged. Each failed try is logged with its job and reason (`TestAFailedVideoSaysWhichPartsAreMissingAndWhy`, `TestTheFailureMessageNamesOnePartAndStaysShort`).
- **CAST-18** The check never holds a clip back and never pays for a second one (owner, 26 Dec 2026). kie charges for a clip whatever it looks like, so the person gets it the moment it is ready; it is watched afterwards and any fault is kept on the job as `faults`. No credits move because of a fault. A clip is broken only when a fault is named and either the model says so or it scores 4 or less (`TestNobodyWaitsForTheCheckAndAFaultNeverMakesASecondClip`, `TestFaultsAreKeptOnlyOnAFinishedClipAndChangeNothingElse`, `TestDoubtNoLongerPassesAClip`, `TestAVeryLowScoreWithANamedFaultIsBroken`).
- **CAST-19** A clip of a saved cast is checked against their photo, so a changed face is caught. Looking the photo up never draws one, and a photo that cannot be read leaves the clip checked on its own (`TestAClipOfASavedCastIsComparedWithTheirPhoto`, `TestAPhotoThatCannotBeReadStillChecksTheClip`, `TestLookingUpAKnownFaceNeverDrawsOne`).
- **CAST-20** Parts heard over the pictures share one voice take, so the voice carries across the cuts. A part said to the camera keeps its own take, a take never passes the voice's length limit, and a part can only ride on a take that exists (`TestPartsHeardOverThePicturesShareOneVoiceTake`, `TestAPartSaidToTheCameraBreaksTheTake`, `TestATakeNeverOutgrowsWhatTheVoiceCanSay`, `TestAVideoHandedBackKeepsItsTakesAndNeverMixesOldVoices`).
- **CAST-21** A clip made again keeps the voice it already has; the voice is never paid for twice (`TestAClipMadeAgainKeepsItsFinishedVoice`).
- **CAST-22** A series and its episodes belong to one person: no one else can list it, read its story, add to it or remove it (`TestASeriesAndItsEpisodesBelongToOnePerson`, `TestOnlyTheOwnerSeesAddsToAndRemovesTheirSeries`, `TestTheNextEpisodeIsWrittenOnlyFromThePersonsOwnSeries`).
- **CAST-23** One video is one episode. The series is locked while an episode is numbered, so episodes added at the same moment each get their own number, and the same video sent twice counts once (`TestEpisodesAddedAtOnceEachGetTheirOwnNumberAndAKeyCountsOnce`).
- **CAST-24** The next episode is written from the story so far, and its look is the series' look word for word, so the cast never changes (`TestTheNextEpisodeIsWrittenFromTheStorySoFarAndKeepsTheCast`, `TestAVideoOutsideASeriesIsWrittenAsBefore`).
- **CAST-25** Recording an episode never holds up or fails a video (`client/src/features/series/record.ts`; the plan is tested in `series-view.test.ts`).
- **CAST-26** There is one shot planner. The storyboard planner and its route are retired and stay gone (`TestTheRetiredStoryboardRouteStaysGone`).
- **CAST-27** The chat, workflow, rewrite and sentence-edit routes are retired and stay gone. Video has one path (`TestTheRetiredRoutesStayGone`).
- **CAST-28** A person picked from someone's own photos is kept in every shot of every part, not only where a clip opens: their photo and a scene drawn from it go to the model the same way a saved cast does (`TestAPickedPersonIsKeptInEveryShotNotOnlyWhereTheClipOpens`, `TestAPickedPersonIsKeptOnEveryVideoModel`).
- **CAST-29** A part that shows a product or a place still shows the picked person: its scene is drawn from both pictures, and the person goes with every part the browser or the server starts (`TestAPartThatShowsAProductStillShowsThePickedPerson`, `TestAPickedPersonGoesWithEveryPartEvenOneThatShowsAProduct`, `server-long-video.test.ts`).
- **CAST-30** A clip made with a picked person is checked against their own photo. With hidden stills switched off the clip opens on the photo as before and no face check runs (`TestAPickedPersonsPhotoIsWhatTheFinishedClipIsCheckedAgainst`, `TestWithHiddenStillsOffAPickedPersonStillOpensTheClip`).

## TEST: Testing and done

- **TEST-1** Every fix becomes a check when a script can catch it: a guard rule with a test in `rules.test.mjs`, a `*.test.ts` or a `*_test.go`, shown failing on the bad code first. Never delete or weaken a check to pass a build.
- **TEST-2** Before asking for review: type check, lint, `guard`, `pnpm test`, Go tests (`TEST_DATABASE_URL` on a throwaway `*_test` database when you touched the database), and the build.
- **TEST-3** Check UI changes in a real browser at phone and desktop width. Say what you could not check.
- **TEST-4** End to end runs on the local stack only (`e2e/stack.sh up`, fake providers, local Supabase). Nothing real is generated or paid for.
- **TEST-5** The checks and end to end run on every pull request. A merge to main deploys the API and the web app without waiting for them, so a release takes minutes (owner, 24 Dec 2026). Only the malware scan and the database copy still hold a deploy. Tick "full" on a hand-run to run everything first; the owner says when (`scripts/guards/deploy-workflow.test.mjs`).
- **TEST-6** Fast deploy is the default. Before shipping, run only quick checks: typecheck, lint, guards and the tests beside the changed files. Run the full suites, end to end and browser click-throughs only when the owner asks for a full test (owner, 25 Dec 2026). TEST-3 browser checks follow the same rule. Every report says which checks ran and which were skipped.

## DOC: Docs

- **DOC-1** Update the milestone notes and `docs/PROGRESS.md` with every change: done, now, next.
- **DOC-2** Keep this file current. When the owner corrects how something is done, add or change the rule in the same pull request. `CLAUDE.md` stays short and points here.

## AGENT: Coding agents

- **AGENT-1** Agents follow every rule here, the same as people.
- **AGENT-2** Agents are careful with tokens: read only what the task needs, no repeated checks, no temporary preview pages the owner didn't ask to see.
- **AGENT-3** When done, say plainly what changed, what was tested, and what wasn't checked.

---

## Definition of done

Follows these rules, passes the checks in TEST-2 and CI, is checked in a browser, has its docs updated, and contains nothing unrelated to the task.
