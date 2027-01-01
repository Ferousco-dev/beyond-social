"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type ReactNode } from "react";

import { Undo2 } from "@/components/icons";
import { Spinner } from "@/components/ui/spinner";
import { useLibrary } from "@/features/asset-library/use-library";
import { askForEmailCode } from "@/features/auth/email-code";
import { creditsChanged } from "@/features/billing/live-balance";
import { CreditShortfallDialog } from "@/features/generate-form/credit-shortfall-dialog";
import { filmedByOf } from "@/features/generate-form/camera-kinds";
import { DRAFT_KEY } from "@/features/generate-form/draft";
import { linesQuote } from "@/features/generate-form/scene-quotes";
import { onScreenOf } from "@/features/generate-form/review-plan";
import { checkedScenes } from "@/features/generate-form/sent-scene";
import { clipSound } from "@/features/generate-form/start-generation";
import { tourOf } from "@/features/generate-form/tour";
import { EMPTY_FORM, type GenerateFormValues } from "@/features/generate-form/types";
import { referenceVideoUrl } from "@/features/new-video/copy-actions";
import { LengthDial } from "@/features/new-video/components/length-dial";
import { PickedMedia } from "@/features/new-video/components/picked-media";
import { PlayVoice } from "@/features/new-video/components/play-voice";
import { ShapePick } from "@/features/new-video/components/shape-pick";
import { movesOf, movesWithin } from "@/features/moves/moves-of";
import { useOnline } from "@/hooks/use-online";
import { useLoad } from "@/lib/hooks/use-load";
import { useOnMount } from "@/lib/hooks/use-page-effects";
import { useSavedValue } from "@/lib/hooks/use-saved-value";
import { cn } from "@/lib/utils";

import { type Copied } from "../copy-reference";
import { lengthAsked, soundsLikeLength } from "../length-asked";
import { outOfCredits } from "../out-of-credits";
import { removeLine, swapPicture, tooLong, totalSeconds, typedEdit, type CheckLine, type HandEdit } from "../lines";
import { takeCheck, type AskReference, type CheckAsk } from "../saved";
import { useStartVideo } from "../use-start-video";
import { adjust, rewrite, writeVideo } from "../write-script";
import { CheckShapes } from "./check-shapes";
import { FilmingPick } from "./filming-pick";
import { LanguagePick } from "./language-pick";
import { LineRow } from "./line-row";
import { PictureSheet } from "./picture-sheet";
import { ReferenceStep } from "./reference-step";
import { straightOn } from "../straight-on";
import { filmedAnew, onEveryLine, withFitted, withWay } from "../ways";

const MAX_CHANGE = 200;
/** How long Make video waits for a movement still being read before it goes on with the words. */
const MOVES_WAIT_MS = 45_000;

/**
 * The video before it is made: each line with its picture, the length and the
 * price. Everything here can be changed for nothing. Only Make video spends
 * the price shown.
 */
export function CheckPage({ balance, proPrice }: { balance: number | null; proPrice: string | null }): ReactNode {
  const began = useRef(false);
  const rewriting = useRef(false);
  const typing = useRef<{ readonly at: number; readonly from: CheckLine | undefined } | null>(null);
  const here = useRef(true);
  const library = useLibrary();
  const online = useOnline();
  const [ask, setAsk] = useState<CheckAsk | null>(null);
  const [values, setValues] = useState<GenerateFormValues>(EMPTY_FORM);
  const [lines, setLines] = useState<readonly CheckLine[] | null>(null);
  const [before, setBefore] = useState<{ readonly lines: readonly CheckLine[]; readonly language: string } | null>(null);
  const [writing, setWriting] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [copied, setCopied] = useState<Copied | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [short, setShort] = useState(false);
  const [swapping, setSwapping] = useState<number | null>(null);
  const [change, setChange] = useState("");
  const [wanted, setWanted] = useState<number | null>(null);
  const [changing, setChanging] = useState(false);
  const [adjusting, setAdjusting] = useState<number | null>(null);
  const [changeProblem, setChangeProblem] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [shortOpen, setShortOpen] = useState(false);
  const goOn = useRef(false);
  const queued = useRef<HandEdit | null>(null);
  const [waiting, setWaiting] = useState(false);
  const { starting: sending, problem, start } = useStartVideo();
  const starting = sending || reading || waiting;

  const saved = useMemo(() => (ask ? { ...values, check: { ask, lines, copied } } : null), [ask, values, lines, copied]);
  useSavedValue(DRAFT_KEY, saved, saved !== null && !starting);

  useOnMount(() => {
    here.current = true;
    const leave = (): void => {
      here.current = false;
    };
    if (began.current) return leave;
    began.current = true;
    const draft = takeCheck();
    if (!draft) return leave;
    const { check, ...form } = draft;
    setAsk(check.ask);
    setValues(form);
    setCopied(check.copied ?? null);
    if (check.lines) setLines(check.lines);
    else void begin(check.ask);
    return leave;
  });

  /** Straight to the script. A video to copy comes from the box, never from a question here. */
  async function begin(from: CheckAsk): Promise<void> {
    const next = straightOn(from);
    setAsk(next);
    await write(next);
  }

  function chooseReference(reference: AskReference | null): void {
    if (!ask) return;
    const next = { ...ask, reference };
    setAsk(next);
    setChoosing(false);
    void write(next);
  }

  async function write(from: CheckAsk): Promise<void> {
    setFailed(null);
    setWriting(true);
    const written = await writeVideo(from, () => here.current).catch(() => null);
    setWriting(false);
    creditsChanged();
    if (!written?.ok) {
      setShort(outOfCredits(written));
      setFailed(written?.message ?? "Your script could not be written. Try again.");
      return;
    }
    setValues(written.values);
    setCopied(written.copied);
    setLines(written.lines);
  }

  const assets = library.status === "ready" ? library.assets : [];
  const shown = lines ?? [];
  const seconds = totalSeconds(shown);
  const tour = tourOf(values.assetShots) !== null;
  const sound = clipSound(values);
  useLoad(() => movesOf(copied?.mediaId ?? ""), copied?.mediaId ?? null);
  const camera = values.camera === "" && copied === null ? "selfie" : values.camera;
  const seesPerson = (line: CheckLine): boolean => onScreenOf(line, values.personMediaId) === "person";
  const seen = !tour && shown.some(seesPerson);
  const sent = tour ? [] : checkedScenes({ ...values, camera, referenceMediaId: "" }, shown, sound);
  const priceKey = lines ? `${tour}:${sound}:${shown.map((line) => `${line.seconds}${line.says.trim() === "" ? "" : "s"}`).join(",")}` : null;
  const quote = useLoad(() => linesQuote(shown, sound, tour), priceKey);
  const referenceUrl = useLoad(() => referenceVideoUrl(copied?.mediaId ?? ""), copied?.mediaId ?? null);
  const price = quote.status === "done" ? quote.value : null;
  const face = assets.find((asset) => asset.id === values.faceAssetId);
  const voice = assets.find((asset) => asset.id === values.voiceAssetId);
  const latest = useRef({ shown, values, camera });
  latest.current = { shown, values, camera };
  const busy = starting || changing;
  /** While the rest is fitted to an edit, the camera and the button still answer: a tap that ends an edit must not be lost. */
  const locked = starting || (changing && adjusting === null);
  const silent = shown.every((line) => line.says.trim() === "");
  const ready = lines !== null && !locked && online && price !== null && !silent && shown.every((line) => tooLong(line) === null);
  const length = wanted ?? seconds;
  const canChange = !busy && lines !== null && (change.trim() !== "" || length !== seconds);

  async function applyChange(): Promise<void> {
    if (!canChange || rewriting.current) return;
    setChangeProblem(null);
    const said = wanted === null ? lengthAsked(change, seconds, new Set(shown.map((line) => line.mediaId)).size) : null;
    if (said !== null && (tour || said === seconds)) {
      setChangeProblem(tour ? "Your own video plays at its full length here. You can cut it in the editor." : `The video is already ${seconds} seconds.`);
      return;
    }
    rewriting.current = true;
    setChanging(true);
    const asked = said;
    if (asked !== null) setWanted(asked);
    const next = await rewrite({ values, lines: shown, assets, change, seconds: asked ?? length, copied }).catch(() => null);
    rewriting.current = false;
    setChanging(false);
    setWanted(null);
    if (!next) {
      setChangeProblem("That change could not be made. Try again.");
      return;
    }
    setBefore({ lines: shown, language: values.language });
    setLines(next);
    setChange("");
    if (wanted === null && asked === null && !tour && soundsLikeLength(change)) setChangeProblem(`The video is still ${seconds} seconds. To change that, say how long, like "15 seconds".`);
  }

  /** Has every line said in another language. When that fails the video stays in the one it had. */
  async function speak(language: string): Promise<void> {
    if (busy || rewriting.current) return;
    rewriting.current = true;
    setChanging(true);
    setChangeProblem(null);
    const next = await rewrite({ values: { ...values, language }, lines: shown, assets, change: `Say every line in ${language}, the natural way, not word for word.`, seconds, copied }).catch(() => null);
    rewriting.current = false;
    setChanging(false);
    if (!next) {
      setChangeProblem(`The script could not be written in ${language}. Try again.`);
      return;
    }
    setBefore({ lines: shown, language: values.language });
    setValues({ ...values, language });
    setLines(next);
  }

  function edit(next: readonly CheckLine[]): void {
    setBefore(null);
    setWanted(null);
    setLines(next);
  }

  /** Has everything else made to fit an edit. When that fails the edit stays as it was typed. An edit made while one runs is fitted right after it. */
  async function fit(next: readonly CheckLine[], hand: HandEdit): Promise<void> {
    edit(next);
    if (rewriting.current) {
      queued.current = hand;
      return;
    }
    rewriting.current = true;
    setChanging(true);
    setAdjusting(hand.line);
    setChangeProblem(null);
    const fitted = await adjust({ values, lines: next, assets, edit: hand }).catch(() => null);
    rewriting.current = false;
    const merged = fitted ? withFitted(latest.current.shown, fitted, next) : latest.current.shown;
    const following = queued.current;
    queued.current = null;
    if (following) return fit(merged, following);
    setChanging(false);
    setAdjusting(null);
    const pressed = goOn.current;
    goOn.current = false;
    setWaiting(false);
    if (!fitted) {
      setChangeProblem("Your edit is saved, but the rest was not adjusted to it.");
      return;
    }
    if (fitted.some((line, index) => line.says !== next[index]?.says || line.shows !== next[index]?.shows)) {
      setBefore({ lines: next, language: values.language });
      setLines(merged);
    }
    if (pressed && merged.every((line) => tooLong(line) === null)) void send(merged);
  }

  function type(at: number, typed: Partial<Pick<CheckLine, "says" | "shows">>): void {
    if (typing.current?.at !== at) typing.current = { at, from: shown[at] };
    edit(shown.map((other, index) => (index === at ? { ...other, ...typed } : other)));
  }

  function finishTyping(at: number): void {
    const from = typing.current?.at === at ? typing.current.from : undefined;
    typing.current = null;
    const hand = typedEdit(from, shown[at], at);
    if (hand) void fit(shown, hand);
  }

  async function make(): Promise<void> {
    if (!ready || askForEmailCode()) return;
    if (balance !== null && price !== null && price > balance) {
      setShortOpen(true);
      return;
    }
    if (adjusting !== null) {
      goOn.current = true;
      setWaiting(true);
      return;
    }
    await send(shown);
  }

  async function send(checked: readonly CheckLine[]): Promise<void> {
    setReading(true);
    const referenceMediaId = copied?.mediaId ? ((await movesWithin(copied.mediaId, MOVES_WAIT_MS)) ?? "") : "";
    setReading(false);
    await start({ ...latest.current.values, camera: latest.current.camera, referenceMediaId }, checked);
  }

  if (choosing) return <ReferenceStep onUse={chooseReference} onSkip={() => chooseReference(null)} />;

  if (failed) {
    return (
      <div role="alert" className="flex flex-col items-start gap-4 rounded-3xl bg-cloud p-6">
        <p className="text-base text-ink">{failed}</p>
        {ask ? (
          <div className="flex flex-wrap gap-2">
            {short ? (
              <Link href="/dashboard/settings/billing" className="btn btn-primary btn-md">
                Get credits
              </Link>
            ) : (
              <button type="button" onClick={() => void write(ask)} className="btn btn-primary btn-md">
                Try again
              </button>
            )}
            {ask.reference ? (
              <button
                type="button"
                onClick={() => {
                  setFailed(null);
                  setChoosing(true);
                }}
                className="btn btn-secondary btn-md"
              >
                Pick another video
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

  if (lines === null) {
    return (
      <>
        <p role="status" className="mb-4 flex h-11 items-center gap-2.5 text-xl font-semibold tracking-tight text-ink">
          {writing ? (
            <>
              <Spinner className="size-5 text-primary" />
              {ask?.reference ? "Watching the video and writing your script" : "Writing your script"}
            </>
          ) : null}
        </p>
        <CheckShapes />
      </>
    );
  }

  return (
    <>
      <input
        value={values.title}
        onChange={(event) => setValues({ ...values, title: event.target.value })}
        disabled={starting}
        maxLength={120}
        aria-label="Video name"
        placeholder="New video"
        className="mb-4 block h-11 w-full bg-transparent text-2xl font-semibold tracking-tight text-ink placeholder:text-ink-soft focus:outline-none focus-visible:outline-none"
      />
      <div className="relative z-10 mb-4 flex min-h-14 flex-wrap items-center justify-between gap-2" data-tour="video-assets">
        {face ? (
          <div className="flex h-14 items-center rounded-full border border-hairline p-1">
            <span className="relative size-[46px] shrink-0 overflow-hidden rounded-full" title={face.label}>
              <PickedMedia asset={face} />
            </span>
            {voice ? <PlayVoice asset={voice} /> : <span className="px-4 text-sm font-semibold text-ink">{face.label}</span>}
          </div>
        ) : null}
        <div className="flex shrink-0 items-center sm:ml-auto" inert={busy}>
          <LanguagePick value={values.language || "English"} onChange={(language) => void speak(language)} />
          <ShapePick value={values.aspectRatio} photo={assets.find((asset) => asset.media_id === shown.find((line) => line.mediaId !== values.personMediaId)?.mediaId)} onChange={(aspectRatio) => setValues({ ...values, aspectRatio })} />
          {tour ? null : <LengthDial value={length} onChange={setWanted} onDone={() => void applyChange()} />}
        </div>
      </div>

      {seen ? (
        <div className="mb-4" inert={locked}>
          <FilmingPick value={camera} copying={copied !== null} onChange={(next) => {
              setValues({ ...values, camera: next });
              if (next !== camera) edit(filmedAnew(shown, (filmedByOf(next) ?? copied?.filmedLike) === "self"));
            }} />
        </div>
      ) : null}

      <ol aria-label="The video, line by line" aria-busy={changing} data-tour="video-script" className={cn("divide-y divide-hairline rounded-3xl border border-hairline transition-opacity", changing && locked && "opacity-50")}>
        {shown.map((line, index) => (
          <LineRow
            key={index}
            line={line}
            number={index + 1}
            asset={assets.find((asset) => asset.media_id === line.mediaId)}
            person={line.inRoom ? face : undefined}
            sent={sent[index] ?? null}
            likeVideo={line.likeCamera !== undefined && (camera === "" || !seesPerson(line))}
            assets={assets}
            shape={values.aspectRatio}
            copied={referenceUrl.status === "done" ? referenceUrl.value : null}
            disabled={busy}
            locked={locked}
            adjusting={adjusting === index + 1}
            onSays={(says) => type(index, { says })}
            onShows={tour ? null : (shows) => type(index, { shows })}
            onWay={(way) => edit(shown.map((other, at) => (at === index ? withWay(other, way) : other)))}
            onEveryLine={shown.filter((other) => seesPerson(other) === seesPerson(line)).length > 1 ? () => edit(onEveryLine(shown, index, seesPerson)) : null}
            onDone={() => finishTyping(index)}
            onSwap={tour ? null : () => setSwapping(index)}
            onRemove={tour || shown.length === 1 ? null : () => void fit(removeLine(shown, index), { line: 0, edited: "removed" })}
          />
        ))}
      </ol>

      <form
        data-tour="video-basics"
        onSubmit={(event) => {
          event.preventDefault();
          void applyChange();
        }}
        className="mt-4 flex items-center gap-1 rounded-full border border-hairline p-1.5 pl-5"
      >
        <input
          value={change}
          onChange={(event) => setChange(event.target.value)}
          disabled={locked}
          maxLength={MAX_CHANGE}
          aria-label="Change the script"
          placeholder="Make it shorter"
          className="h-10 min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-ink-soft focus:outline-none focus-visible:outline-none"
        />
        <button type="submit" disabled={!canChange} className="btn btn-secondary btn-md shrink-0">
          {changing ? <Spinner className="size-4" /> : null}
          Rewrite
        </button>
      </form>
      {changeProblem ? (
        <p role="alert" className="mt-3 px-5 text-sm text-destructive">
          {changeProblem}
        </p>
      ) : null}
      {before && !busy ? (
        <button type="button" onClick={() => {
            setValues({ ...values, language: before.language });
            edit(before.lines);
          }} className="btn btn-ghost btn-sm mt-2">
          <Undo2 aria-hidden />
          Undo
        </button>
      ) : null}

      <div className="sticky bottom-0 z-20 mt-6 flex items-center justify-between gap-4 border-t border-hairline bg-canvas py-4 pr-16 xl:pr-0">
        <p className="text-sm text-ink-soft">
          {price !== null ? (
            <span className="font-semibold text-ink">{price} credits</span>
          ) : quote.status === "done" || quote.status === "failed" ? (
            <span className="text-destructive">No price yet. Reload the page.</span>
          ) : (
            "Working out the price"
          )}
        </p>
        <button type="button" onClick={() => void make()} disabled={!ready} aria-busy={starting} data-tour="video-generate" className="btn btn-primary btn-lg min-w-36">
          {starting ? <Spinner className="size-4" /> : null}
          {starting ? "Starting" : "Make video"}
        </button>
      </div>
      {problem ? (
        <p role="alert" className="pb-4 text-sm text-destructive">
          {problem}
        </p>
      ) : null}

      <PictureSheet
        open={swapping !== null}
        assets={assets}
        current={swapping === null ? "" : (shown[swapping]?.mediaId ?? "")}
        used={shown.map((line) => line.mediaId)}
        onPick={(asset) => {
          if (swapping !== null && asset.media_id !== shown[swapping]?.mediaId) void fit(swapPicture(shown, swapping, { mediaId: asset.media_id, name: asset.label, person: asset.media_id === values.personMediaId, wasPerson: shown[swapping]?.mediaId === values.personMediaId }), { line: swapping + 1, edited: "picture" });
          setSwapping(null);
        }}
        onClose={() => setSwapping(null)}
      />
      {price !== null && balance !== null ? <CreditShortfallDialog open={shortOpen} onClose={() => setShortOpen(false)} cost={price} balance={balance} proPrice={proPrice} /> : null}
    </>
  );
}
