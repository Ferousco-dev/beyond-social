"use client";

import { useRef, useState } from "react";

import {
  preloadLibrary,
  useLibrary,
} from "@/features/asset-library/use-library";
import { OptionSheet } from "@/features/new-video/components/option-sheet";
import { Spinner } from "@/components/ui/spinner";
import { creditsChanged } from "@/features/billing/live-balance";
import { useOnMount } from "@/lib/hooks/use-page-effects";
import { useSavedValue } from "@/lib/hooks/use-saved-value";
import { useTimeout } from "@/lib/hooks/use-timers";

import { toAudience } from "./audience";
import { autofillVideo } from "./autofill-actions";
import { cameraKindOf } from "./camera-kinds";
import { hookKindOf, type HookKind } from "./hook-kinds";
import { valuesFromBrief } from "./autofill";
import { attachmentIds, attachmentKey } from "./attachments.ts";
import { DRAFT_KEY, readDraft } from "./draft";
import { needsRewrite, valuesFromAnalysis } from "./analysis-values";
import { useReferenceScript } from "./reference-script";
import { VideoSummary } from "./video-summary";
import { QuickForm } from "./quick-form";
import { personPhoto, personVoice, pickedShots, videoShots, isCopying } from "./asset-use";
import { knownLength, readLength } from "./footage-length";
import { useLengthQuote } from "./scene-quotes";
import { recallScript, rememberScript } from "./script-cache";
import { StepReview } from "./step-review";
import { clampLength, spokenText } from "./pacing";
import { CONTENT_KINDS, EMPTY_FORM, type GenerateFormValues } from "./types";
import { AVATAR_PACK_KEY, type ChosenPerson, type OwnIdea } from "@/features/new-video/handoff";
import { referenceVideoUrl } from "@/features/new-video/copy-actions";
import { pastedEmbedUrl } from "@/features/new-video/pasted-embed";
import { REFERENCE_KEY } from "./reference-script";

import {
  extrasState,
  cacheSource,
  ideaOf,
  IDEA_KEY,
  QUICK_KEY,
  readJSON,
  REFIT_DELAY_MS,
  refinePrompt,
  removeKey,
  scriptSource,
  scriptStore,
  type AvatarPack,
} from "./form-shell-support";

/** Configure video on one screen, with the final review in a popup. Prefills from the New Video flow, autosaves. */
export function GenerateFormShell({
  balance,
  proPrice,
}: {
  balance: number | null;
  proPrice: string | null;
}) {
  const [reviewing, setReviewing] = useState(false);
  const [referenceUrl, setReferenceUrl] = useState<string | null>(null);
  const [pastedPlayer, setPastedPlayer] = useState<string | null>(null);
  const [values, setValues] = useState<GenerateFormValues>(EMPTY_FORM);
  // Nothing is saved until the earlier draft, idea or script has been read, or the empty form would overwrite them.
  const [hydrated, setHydrated] = useState(false);

  const [ideaError, setIdeaError] = useState<string | null>(null);
  // The idea and extras the AI last wrote the form from, so Generate only asks again when they changed.
  const appliedPrompt = useRef<{
    idea: string;
    extras: string;
    files: string;
    hookKind: string;
    seriesId?: string;
  } | null>(null);
  const [refining, setRefining] = useState<"idle" | "working" | "failed">(
    "idle",
  );

  const library = useLibrary();
  // Read by the idea autofill, which answers after the library may have loaded.
  const libraryRef = useRef(library);
  libraryRef.current = library;
  const [filling, setFilling] = useState<"idle" | "working" | "failed">("idle");
  // The length the script was last written for, so changing it rewrites the script to fit.
  const filledFor = useRef<number | null>(null);
  const hookNow = useRef<HookKind>("");
  const [refitting, setRefitting] = useState(false);
  const [refitFailed, setRefitFailed] = useState(false);

  /** A pack chosen on New Video, waiting for the library so its slots can be matched to saved assets. */
  const [pack, setPack] = useState<AvatarPack | null>(null);
  /** The person chosen on New Video stays chosen when the AI fills in the rest. */
  const person = useRef<ChosenPerson | null>(null);
  /** A length the person just picked, rewritten for a moment after the last tap. */
  const [refitFor, setRefitFor] = useState<number | null>(null);
  const [rewritingOpening, setRewritingOpening] = useState(false);

  if (pack && library.status === "ready") {
    setPack(null);
    const find = (slot: string | undefined): string =>
      slot
        ? (library.assets.find((a) => a.id === slot || a.media_id === slot)
            ?.id ?? "")
        : "";
    const face = library.assets.find((a) => a.id === find(pack.face));
    const photo = personPhoto(find(pack.face), library.assets);
    const places = (pack.places ?? []).map(find).filter((id) => id !== "");
    const voice = photo !== "" && pack.places ? find(pack.voice) : "";
    const picked = [find(pack.face), find(pack.product), ...places];
    const fromGroup = pack.places
      ? {
          environmentAssetId: places[0] ?? "",
          moreShots: places.slice(1).map((assetId) => ({ kind: "environment" as const, assetId })),
          personVoiceMediaId: personVoice(photo, voice, library.assets),
          assetShots: pickedShots(picked, library.assets, knownLength),
        }
      : {};
    setValues((current) => ({
      ...current,
      speakerMode: "single",
      faceAssetId: find(pack.face),
      voiceAssetId: voice,
      productAssetId: find(pack.product),
      environmentAssetId: find(pack.environment),
      ...(face?.file_kind === "image" ? { firstFrameId: face.media_id } : {}),
      personMediaId: photo,
      ...(pack.ratio ? { aspectRatio: pack.ratio } : {}),
      ...fromGroup,
    }));
    const unread = library.assets.filter((a) => places.includes(a.id) && a.file_kind === "video" && knownLength(a.media_id) === undefined);
    if (unread.length > 0) {
      const assets = library.assets;
      void Promise.all(unread.map((a) => readLength(a.media_id, a.url))).then(() =>
        setValues((current) => ({ ...current, assetShots: pickedShots(picked, assets, knownLength) })),
      );
    }
  }

  useOnMount(() => {
    const pasted = readDraft<{ url?: unknown }>(REFERENCE_KEY);
    if (typeof pasted?.url === "string") setPastedPlayer(pastedEmbedUrl(pasted.url));
    const chosenPack = readJSON<AvatarPack>(AVATAR_PACK_KEY);
    if (chosenPack) {
      setPack(chosenPack);
      person.current = readJSON<ChosenPerson>(AVATAR_PACK_KEY);
    }
    removeKey(AVATAR_PACK_KEY);
    preloadLibrary();
    prefill();
  });

  /** Fills the form once: an earlier draft, or the idea written on New Video. */
  function prefill(): void {
    setHydrated(true);
    const saved =
      readDraft<GenerateFormValues>(DRAFT_KEY) ??
      readJSON<GenerateFormValues>(DRAFT_KEY);
    if (saved) {
      hookNow.current = hookKindOf(saved.hookKind);
      setValues({
        ...EMPTY_FORM,
        ...saved,
        purpose: saved.purpose || EMPTY_FORM.purpose,
        hookKind: hookKindOf(saved.hookKind),
        camera: cameraKindOf(saved.camera),
        audience: toAudience(saved.audience),
        seconds: clampLength(saved.seconds),
        contentKind:
          CONTENT_KINDS.find(
            (kind) => kind.toLowerCase() === saved.contentKind?.toLowerCase(),
          ) ?? EMPTY_FORM.contentKind,
      });
      return;
    }
    const wish = readDraft<{ wish?: unknown }>(REFERENCE_KEY)?.wish;
    if (typeof wish === "string" && wish !== "") setValues((current) => ({ ...current, extras: wish }));
    const idea = readJSON<OwnIdea>(IDEA_KEY);
    if (!idea) return;
    const asked = idea.seconds === undefined ? null : clampLength(idea.seconds);
    const quick = readJSON<boolean>(QUICK_KEY);
    removeKey(QUICK_KEY);
    const files = idea.attachments ?? [];
    setValues((current) => ({
      ...current,
      title: idea.title ?? "",
      objective: idea.objective,
      attachments: files,
      ...(asked === null ? {} : { seconds: asked }),
    }));
    setFilling("working");
    const who = person.current
      ? `The person in the video is ${person.current.name}.`
      : "";
    const ideaText = [idea.title, idea.objective, who]
      .filter(Boolean)
      .join(". ");
    setValues((current) => ({ ...current, idea: ideaText }));
    appliedPrompt.current = {
      idea: ideaText.trim(),
      extras: "",
      files: attachmentKey(files),
      hookKind: "",
    };
    const kindAtStart = hookNow.current;
    void autofillVideo(ideaText, asked ?? 0, attachmentIds(files), kindAtStart).then((result) => {
      creditsChanged();
      if (result.ok) {
        if (hookNow.current !== kindAtStart)
          setRefitFor(asked ?? (result.brief.seconds > 0 ? result.brief.seconds : values.seconds));
        setValues((current) => {
          const chosen = person.current;
          const next = {
            ...current,
            ...valuesFromBrief(current, result.brief),
            ...(asked === null ? {} : { seconds: asked }),
            ...(chosen
              ? {
                  speakerMode: "single" as const,
                  faceAssetId: chosen.face,
                  voiceAssetId: chosen.places ? current.voiceAssetId : "",
                  ...(chosen.places
                    ? { productAssetId: current.productAssetId, environmentAssetId: current.environmentAssetId }
                    : {}),
                }
              : {}),
          };
          const assets =
            libraryRef.current.status === "ready"
              ? libraryRef.current.assets
              : [];
          const frame = [
            next.faceAssetId,
            next.productAssetId,
            next.environmentAssetId,
          ]
            .map((id) => assets.find((asset) => asset.id === id))
            .find((asset) => asset?.file_kind === "image");
          if (current.hookKind === kindAtStart) filledFor.current = next.seconds;
          return {
            ...next,
            personMediaId: personPhoto(next.faceAssetId, assets),
            firstFrameId:
              result.brief.first_frame_media_id ||
              (frame?.media_id ?? next.firstFrameId),
          };
        });
        setFilling("idle");
      } else {
        setFilling("failed");
      }
      if (quick) setReviewing(true);
    });
  }

  /**
   * Rewrites the hook, scenes and spoken words for the length just picked, from
   * the same idea. Everything else the person set stays. Waits while the first
   * fill is still writing.
   */
  function refit(): void {
    const seconds = refitFor;
    setRefitFor(null);
    if (
      seconds === null ||
      filledFor.current === seconds ||
      values.seconds !== seconds
    )
      return;
    const source = scriptSource(values);
    if (source === "") return;
    const kind = values.hookKind;
    const series = values.seriesId;
    setRefitting(true);
    setRefitFailed(false);
    void autofillVideo(source, seconds, attachmentIds(values.attachments), kind, series).then(
      (result) => {
        setRefitting(false);
        creditsChanged();
        if (!result.ok) {
          setRefitFailed(true);
          return;
        }
        const shots = result.brief.shots.length > 1 ? result.brief.shots : null;
        rememberScript(scriptStore(), cacheSource(source, kind, series), seconds, {
          hook: result.brief.hook,
          scenes: result.brief.scenes,
          dialogue: result.brief.dialogue,
          shots,
          continuity: result.brief.continuity,
          openings: shots ? result.brief.openings : [],
        });
        setValues((current) => {
          if (current.seconds !== seconds || current.hookKind !== kind) return current;
          filledFor.current = seconds;
          return {
            ...current,
            hook: result.brief.hook || current.hook,
            scenes: result.brief.scenes || current.scenes,
            dialogue: result.brief.dialogue || current.dialogue,
            shots,
            continuity: result.brief.continuity || current.continuity,
            openings: shots ? result.brief.openings : [],
          };
        });
      },
    );
  }
  useTimeout(
    refit,
    refitFor !== null && filling !== "working" ? REFIT_DELAY_MS : null,
    refitFor,
  );

  useSavedValue(DRAFT_KEY, values, hydrated);

  function patch(change: Partial<GenerateFormValues>): void {
    if (change.idea !== undefined) setIdeaError(null);
    const removedFrame =
      change.attachments !== undefined &&
      values.attachments.some(
        (item) =>
          item.mediaId === values.firstFrameId &&
          !change.attachments?.some((kept) => kept.mediaId === item.mediaId),
      );
    const next = removedFrame ? { ...change, firstFrameId: "" } : change;
    if (next.seconds !== undefined && next.seconds !== values.seconds) {
      if (filledFor.current === null) filledFor.current = values.seconds;
      const source = cacheSource(scriptSource(values), values.hookKind, values.seriesId);
      if (filledFor.current === values.seconds)
        rememberScript(scriptStore(), source, values.seconds, {
          hook: values.hook,
          scenes: values.scenes,
          dialogue: values.dialogue,
          shots: values.shots,
          continuity: values.continuity,
          openings: values.openings,
        });
      const written = recallScript(scriptStore(), source, next.seconds);
      if (written) {
        filledFor.current = next.seconds;
        setRefitFor(null);
        setValues((current) => ({
          ...current,
          ...next,
          ...written,
          shots: written.shots ?? null,
          continuity: written.continuity ?? current.continuity,
          openings: written.openings ?? [],
        }));
        return;
      }
      setRewritingOpening(false);
      setRefitFor(next.seconds);
    }
    if (next.hookKind !== undefined && next.hookKind !== values.hookKind) {
      hookNow.current = next.hookKind;
      const source = scriptSource(values);
      if (filledFor.current === values.seconds)
        rememberScript(scriptStore(), cacheSource(source, values.hookKind, values.seriesId), values.seconds, {
          hook: values.hook,
          scenes: values.scenes,
          dialogue: values.dialogue,
          shots: values.shots,
          continuity: values.continuity,
          openings: values.openings,
        });
      const written = recallScript(scriptStore(), cacheSource(source, next.hookKind, values.seriesId), values.seconds);
      if (written) {
        filledFor.current = values.seconds;
        setRefitFor(null);
        setValues((current) => ({
          ...current,
          ...next,
          ...written,
          shots: written.shots ?? null,
          continuity: written.continuity ?? current.continuity,
          openings: written.openings ?? [],
        }));
        return;
      }
      if (source !== "") {
        filledFor.current = null;
        setRewritingOpening(true);
        setRefitFor(values.seconds);
      }
    }
    setValues((current) => ({ ...current, ...next }));
  }

  const cost = useLengthQuote(values.seconds, spokenText(values).trim() !== "", videoShots(values));

  /**
   * Generate: when the idea changed or extras were added, the AI folds them in
   * first, keeping who is in it, the length and the platform. Then the final
   * review opens with the price, so nothing is spent before the person confirms.
   */
  async function generate(): Promise<void> {
    const idea = ideaOf(values);
    if (idea === "") {
      setIdeaError(
        "Start from New Video and say what the video is about, or write the script below.",
      );
      return;
    }
    const extras = values.extras.trim();
    const last = appliedPrompt.current;
    const files = attachmentKey(values.attachments);
    const changed =
      extras !== (last?.extras ?? "") ||
      files !== (last?.files ?? "") ||
      values.hookKind !== (last?.hookKind ?? "") ||
      values.seriesId !== (last?.seriesId ?? "") ||
      (values.idea.trim() !== "" &&
        values.idea.trim() !== (last?.idea ?? values.idea.trim()));
    if (!changed) {
      if (values.objective.trim() === "") patch({ objective: idea });
      setReviewing(true);
      return;
    }
    setRefining("working");
    const result = await autofillVideo(
      refinePrompt({ ...values, idea }),
      values.seconds,
      attachmentIds(values.attachments),
      values.hookKind,
      values.seriesId,
    );
    creditsChanged();
    if (!result.ok) {
      setRefining("failed");
      return;
    }
    appliedPrompt.current = { idea: values.idea.trim(), extras, files, hookKind: values.hookKind, seriesId: values.seriesId };
    setValues((current) => {
      const next = { ...current, ...valuesFromBrief(current, result.brief) };
      // What the person picked on this screen stays as they picked it.
      return {
        ...next,
        objective: next.objective.trim() || idea,
        platform: current.platform,
        seconds: current.seconds,
        speakerMode: current.speakerMode,
        turns: current.turns,
        faceAssetId: current.faceAssetId,
        voiceAssetId: current.voiceAssetId,
        productAssetId: current.productAssetId,
        environmentAssetId: current.environmentAssetId,
        firstFrameId: result.brief.first_frame_media_id || current.firstFrameId,
      };
    });
    filledFor.current = values.seconds;
    setRefining("idle");
    setReviewing(true);
  }

  const keptCopy = useRef("");
  function playKeptCopy(mediaId: string): void {
    if (keptCopy.current === mediaId) return;
    keptCopy.current = mediaId;
    void referenceVideoUrl(mediaId).then((url) => {
      if (url) setReferenceUrl(url);
    });
  }

  // A reference video chosen on New Video: its script is written here in the background, and lands in the form.
  const script = useReferenceScript((analysis, seconds) => {
    const asked = seconds === null ? {} : { seconds: clampLength(seconds) };
    const next = { ...values, ...valuesFromAnalysis(values, analysis), ...asked };
    setValues((current) => ({
      ...current,
      ...valuesFromAnalysis(current, analysis),
      ...asked,
    }));
    if (next.referenceMediaId !== "") playKeptCopy(next.referenceMediaId);
    const wordsCameFromReference = values.dialogue.trim() === "";
    if (wordsCameFromReference && needsRewrite(next)) {
      filledFor.current = null;
      setRefitFor(next.seconds);
    }
  }, playKeptCopy);
  const writing = script.state.phase === "working";
  const copying = isCopying(writing, values);

  return (
    <div className="flex flex-col gap-5">
      {/* Once written, the script is simply under Script: no message needed. */}
      {script.state.phase === "working" || script.state.phase === "failed" ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col gap-2 rounded-xl border border-hairline bg-cloud/50 p-3 text-sm text-ink"
        >
          {script.state.phase === "working" ? (
            <>
              <span className="flex items-center gap-2">
                <Spinner className="size-4 text-primary" />
                Watching the video. Pick who is in it and the place while you wait.
              </span>
              <span
                className="block h-1.5 w-full overflow-hidden rounded-full bg-cloud"
                role="progressbar"
                aria-label="Script progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={script.state.progress}
              >
                <span
                  className="block h-full bg-primary transition-[width]"
                  style={{ width: `${script.state.progress}%` }}
                />
              </span>
            </>
          ) : (
            <span
              className="flex flex-wrap items-center gap-3 text-destructive"
              role="alert"
            >
              {script.state.message}
              <button
                type="button"
                onClick={script.retry}
                className="cursor-pointer font-medium text-primary underline underline-offset-2"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={script.dismiss}
                className="cursor-pointer text-ink-soft underline underline-offset-2"
              >
                Write it myself
              </button>
            </span>
          )}
        </div>
      ) : null}
      {refitting ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-xl border border-hairline bg-cloud/50 p-3 text-sm text-ink"
        >
          <Spinner className="size-4 text-primary" />
          {rewritingOpening
            ? "Rewriting the opening…"
            : `Rewriting the script for ${values.seconds >= 60 ? `${values.seconds / 60} min` : `${values.seconds}s`}…`}
        </div>
      ) : refitFailed ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-hairline bg-cloud/50 p-3 text-sm text-ink-soft"
        >
          The script could not be rewritten for this length.
          <span className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setRefitFailed(false);
                filledFor.current = null;
                setRefitFor(values.seconds);
              }}
              className="cursor-pointer font-medium text-primary underline underline-offset-2"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => setRefitFailed(false)}
              className="cursor-pointer text-ink-soft underline underline-offset-2 hover:text-ink"
            >
              OK
            </button>
          </span>
        </div>
      ) : null}
      {filling === "working" ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-xl border border-hairline bg-cloud/50 p-3 text-sm text-ink"
        >
          <Spinner className="size-4 text-primary" />
          {values.attachments.length > 0
            ? "Looking at your files and writing your video…"
            : "Filling in your video from your idea…"}
        </div>
      ) : filling === "failed" ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-hairline bg-cloud/50 p-3 text-sm text-ink-soft"
        >
          It could not be filled in automatically. Fill in the parts below.
          <button
            type="button"
            onClick={() => setFilling("idle")}
            className="cursor-pointer text-ink-soft underline underline-offset-2 hover:text-ink"
          >
            OK
          </button>
        </div>
      ) : null}
      <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start">
        <QuickForm
          values={values}
          onChange={patch}
          ideaError={ideaError}
          copying={copying}
          extras={extrasState(values.extras, appliedPrompt.current?.extras ?? "")}
        />
        <div className="lg:sticky lg:top-6">
          <VideoSummary values={values} cost={cost} balance={balance} reference={copying ? referenceUrl : null} player={copying ? pastedPlayer : null}>
            <button
              type="button"
              onClick={() => void generate()}
              data-tour="video-generate"
              disabled={writing || refining === "working" || filling === "working"}
              className="btn btn-primary btn-md"
            >
              {refining === "working" ? (
                <>
                  <Spinner className="size-4" />
                  {values.attachments.length > 0
                    ? "Reading your files…"
                    : "Adding your extras…"}
                </>
              ) : writing ? (
                "Writing your script…"
              ) : (
                "Generate video"
              )}
            </button>
          </VideoSummary>
        </div>
      </div>

      {refining === "failed" ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-hairline bg-cloud/50 p-3 text-sm text-ink"
        >
          Your extras could not be added just now.
          <button
            type="button"
            onClick={() => void generate()}
            className="cursor-pointer font-medium text-primary underline underline-offset-2"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={() => {
              setRefining("idle");
              setReviewing(true);
            }}
            className="cursor-pointer text-ink-soft underline underline-offset-2 hover:text-ink"
          >
            Review without them
          </button>
        </div>
      ) : null}

      <OptionSheet
        open={reviewing}
        title="Final review"
        onClose={() => setReviewing(false)}
      >
        <StepReview
          values={values}
          balance={balance}
          proPrice={proPrice}
          onChange={patch}
        />
      </OptionSheet>
    </div>
  );
}
