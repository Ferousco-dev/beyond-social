"use client";

import { type Route } from "next";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { useOnline } from "@/hooks/use-online";
import { creditsChanged } from "@/features/billing/live-balance";
import { useLoad } from "@/lib/hooks/use-load";
import { listCast } from "@/features/cast/actions";
import { recordEpisode } from "@/features/series/record";
import type { CastMember } from "@/features/cast/types";
import { createEditorProject } from "@/features/studio/actions";
import { fitGeneration } from "@/features/studio/core/fit-generation.ts";
import type { ProjectGeneration } from "@/features/studio/core/types";

import { emailWhenReady } from "@/features/settings/preferences";

import { attemptFor, type Attempt } from "./attempt";
import { buildAvatarScript } from "./brief";
import { CastPick } from "./cast-pick";
import { clearDraft } from "./draft";
import { askForEmailCode, needsEmailCode } from "@/features/auth/email-code";

import { CreditShortfallDialog } from "./credit-shortfall-dialog";
import { PacingNote } from "./length-picker";
import { fits, isLong, spokenText } from "./pacing";
import { planProblem, type DraftPart } from "./review-plan";
import { ReviewSummary } from "./review-summary";
import { ShotReview } from "./shot-review";
import { videoShots } from "./asset-use";
import { shotsKey } from "./scene-quotes";
import { clipSound, draftLong, hasPlanToReview, longSetting, longStory, mayTalk, quoteGeneration, scriptOf, startGeneration, videoKind, type LongDraft } from "./start-generation";
import { turnsReady, type GenerateFormValues } from "./types";

/** Step E: review, credit estimate, confirm, progress, done. */
export function StepReview({
  values,
  balance,
  proPrice,
  onChange,
}: {
  values: GenerateFormValues;
  balance: number | null;
  /** The cheapest monthly plan price, for a Free member only; null hides the offer. */
  proPrice: string | null;
  onChange: (patch: Partial<GenerateFormValues>) => void;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [shortOpen, setShortOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quoteAttempt, setQuoteAttempt] = useState(0);
  const attempt = useRef<Attempt | null>(null);
  /** A video that has started and been paid for, whose project has not saved yet. */
  const [unsaved, setUnsaved] = useState<ProjectGeneration | null>(null);
  const kind = videoKind(values);
  const prompt = scriptOf(values);
  const avatarScript = buildAvatarScript(values);
  const promptLength = Array.from(prompt).length;
  // A clip has a fixed length, so speech that does not fit would be rushed.
  const rushed = kind === "clip" && !fits(spokenText(values), values.seconds);
  const missingWords =
    kind === "conversation" ? !turnsReady(values.turns) : kind === "talking" && avatarScript.trim() === "";
  // Re-quote only when something that changes the price changes.
  // Spoken words switch sound on, which is priced higher, so they belong in the key.
  const quoteKey = kind === "clip" ? `clip:${values.seconds}:${clipSound(values)}:${shotsKey(videoShots(values))}` : prompt;

  const online = useOnline();

  const picksCast = hasPlanToReview(values) && values.firstFrameId === "" && videoShots(values).length === 0;
  const cast = useLoad(() => listCast(), picksCast ? "cast" : null);
  /** The look the form had before a cast member was picked, so letting go of them puts it back. */
  const [ownLook, setOwnLook] = useState<string | null>(null);
  /** The plan as last shown, with the form it was made for; a changed form is planned again. */
  const [draft, setDraft] = useState<{ readonly key: string; readonly plan: LongDraft | null } | null>(null);
  const [planning, setPlanning] = useState(false);
  const planKey = hasPlanToReview(values) ? JSON.stringify([longSetting(values), longStory(values), values.continuity, values.seconds, shotsKey(videoShots(values))]) : null;
  const reviewed = draft !== null && draft.key === planKey ? draft.plan : null;
  const problem = reviewed ? planProblem(reviewed.parts) : null;

  function pickCast(member: CastMember | null) {
    if (member) {
      if (ownLook === null) setOwnLook(values.continuity);
      onChange({ continuity: member.look });
      return;
    }
    onChange({ continuity: ownLook ?? "" });
    setOwnLook(null);
  }

  async function review() {
    if (planKey !== null && draft?.key !== planKey) {
      setPlanning(true);
      const plan = await draftLong(values).catch(() => null);
      setDraft({ key: planKey, plan });
      setPlanning(false);
    }
    setConfirming(true);
  }

  const quote = useLoad(() => quoteGeneration(values), missingWords ? null : `${quoteAttempt}:${quoteKey}`);
  const credits = quote.status === "done" ? quote.value : null;
  const quoteError =
    quote.status === "failed"
      ? "We could not work out the cost just now. Try again."
      : quote.status === "done" && quote.value === null
        ? "We could not work out the cost of this video. Try again."
        : null;
  // Said at the value moment, before a click that could only fail: the cost is known and so is the balance.
  const short = balance !== null && credits !== null && credits > balance;

  async function saveAndOpen(generation: ProjectGeneration) {
    setUnsaved(generation);
    const title = (values.title.trim() || values.objective.trim() || (kind === "conversation" ? "Conversation" : kind === "talking" ? "Talking video" : "New video")).slice(0, 120).trim();
    const project = await createEditorProject({ title, generation });
    if (!project.ok) {
      setError(`Your video has started and is paid for, but its project did not save. ${project.message}`);
      return;
    }
    setUnsaved(null);
    attempt.current = null;
    clearDraft();
    router.push(`/editor/${project.value}?job=${generation.jobId}&script=${encodeURIComponent(generation.script)}` as Route);
  }

  async function generate() {
    setConfirming(false);
    setError(null);
    setStarting(true);
    try {
      if (unsaved) {
        await saveAndOpen(unsaved);
        return;
      }
      attempt.current = attemptFor(attempt.current, values, () => crypto.randomUUID());
      const started = await startGeneration({ ...values, notifyEmail: emailWhenReady() }, attempt.current.key, reviewed);
      creditsChanged();
      if (!started.ok) {
        if (!started.unsure) attempt.current = null;
        if (needsEmailCode(started.code) && askForEmailCode(true)) return;
        setError(started.message);
        return;
      }
      await recordEpisode(values, attempt.current.key);
      await saveAndOpen(fitGeneration(started.generation));
    } catch {
      setError("We could not confirm that worked. Try again: you are never charged twice for the same video.");
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {picksCast && cast.status === "done" ? <CastPick cast={cast.value} look={values.continuity} aspectRatio={values.aspectRatio} onPick={pickCast} disabled={starting || planning} /> : null}
      <ReviewSummary values={values} avatarScript={avatarScript} credits={credits} balance={balance} />

      {quoteError ? (
        <p role="alert" className="text-sm text-destructive">
          {quoteError} <button type="button" onClick={() => setQuoteAttempt((attempt) => attempt + 1)} className="font-medium underline underline-offset-2">Retry estimate</button>
        </p>
      ) : null}


      {rushed ? <PacingNote spoken={spokenText(values)} seconds={values.seconds} onPick={(seconds) => onChange({ seconds })} /> : null}

      {unsaved ? (
        <button type="button" onClick={() => void generate()} disabled={starting || !online} className="btn btn-primary btn-md">
          {starting ? "Opening editor…" : "Save project and open editor"}
        </button>
      ) : confirming ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-primary bg-paper p-4" role="alertdialog" aria-label="Confirm generation">
          {reviewed && planKey !== null ? (
            <ShotReview parts={reviewed.parts} disabled={starting} onChange={(parts: DraftPart[]) => setDraft({ key: planKey, plan: { ...reviewed, parts } })} />
          ) : null}
          {problem ? (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          ) : null}
          <p className="text-sm text-ink">
            Start generation for {mayTalk(values) ? "up to " : ""}<span className="font-semibold tabular-nums">{credits ?? "…" } credits</span>?
            {balance !== null ? ` You have ${balance}.` : ""}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void generate()}
              disabled={starting || !online || problem !== null}
              className="btn btn-primary btn-md flex-1"
            >
              {starting ? "Opening editor…" : "Confirm and generate"}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={starting}
              className="btn btn-secondary btn-md flex-1"
            >
              Back
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setError(null);
            if (missingWords) {
              setError(kind === "conversation" ? "Give every turn a face, a voice and its words before generating." : "Add the words your voice recording says before generating.");
              return;
            }
            if (askForEmailCode()) return;
            if (short) {
              setShortOpen(true);
              return;
            }
            if (promptLength > 2500 && !isLong(values.seconds)) {
              setError("This prompt is over 2,500 characters. Shorten the script before generating.");
              return;
            }
            void review();
          }}
          disabled={!online || credits === null || quoteError !== null || rushed || planning}
          className="btn btn-primary btn-md"
        >
          {planning ? "Planning shots…" : "Generate video"}
        </button>
      )}
      {!online ? <p className="text-sm text-ink-soft">You are offline. Your answers are saved on this device. Reconnect to generate.</p> : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {short && credits !== null && balance !== null ? (
        <CreditShortfallDialog open={shortOpen} onClose={() => setShortOpen(false)} cost={credits} balance={balance} proPrice={proPrice} />
      ) : null}
    </div>
  );
}
