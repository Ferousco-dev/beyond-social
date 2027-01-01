"use client";

import { type Route } from "next";
import { useRouter } from "next/navigation";
import { Suspense, useRef, useState, useTransition, type ReactNode } from "react";

import { Spinner } from "@/components/ui/spinner";
import { cardsOf, notInProperties, onceEach, sharedPerson } from "@/features/asset-library/cards";
import { MAX_WISH, usable } from "@/features/asset-library/group-video";
import { useIndustry } from "@/features/industry/industry-context";
import { type SavedLibrary } from "@/features/asset-library/actions";
import { type LibraryAsset, type LibraryGroup } from "@/features/asset-library/types";
import { invalidateLibrary, readyLibrary, startLibrary, useLibrary } from "@/features/asset-library/use-library";
import { clearDraft } from "@/features/generate-form/draft";
import { VideoSetup } from "@/features/onboarding/components/video-setup";
import { useOnMount } from "@/lib/hooks/use-page-effects";
import { cn } from "@/lib/utils";

import { AVATAR_PACK_KEY, OWN_IDEA_KEY, QUICK_KEY } from "../handoff";
import { boxStart, filledFrom, followAsset, fromAssets, onlyTheirVoice, goesOnAfterSetup, offered, peopleIn, startCard, withNew, UNSORTED_ID, withOnlyPerson, withPerson, withSaved, withSavedVoice, type BoxReference } from "../start-video";
import { type BoxIdea, referenceFor } from "../ideas";
import { useImport } from "../use-import";
import { useReference } from "../use-reference";
import { type WeekPlan } from "../week-plan-actions";
import { AssetPicker } from "./asset-picker";
import { ImportSheet } from "./import-sheet";
import { LengthDial } from "./length-dial";
import { PersonSheet } from "./person-sheet";
import { PickedStrip, PickedWaiting } from "./picked-strip";
import { ReferenceSheet } from "./reference-sheet";
import { VoiceSheet } from "./voice-sheet";
import { rememberVoice, withOwnVoices } from "../whose-voice";
import { ShapePick, type Shape } from "./shape-pick";
import { StarterRow } from "./starter-row";
import { StartButtons } from "./start-buttons";
import { WeekIdeas } from "./week-plan";

const MAKE_VIDEO = "/dashboard/videos/new" as Route;
/** The photos no asset holds, offered like an asset so they can be ticked. */
const UNSORTED: LibraryGroup = { id: UNSORTED_ID, name: "Photos and videos", kind: "", about: "", shared_voice: false, created_at: "" };
const cardsFrom = (groups: readonly LibraryGroup[], assets: readonly LibraryAsset[]) => {
  const files = [...assets].reverse();
  const all = offered(cardsOf(groups, files), files, UNSORTED);
  const named = all.filter((card) => card.group.id !== UNSORTED_ID);
  return all.flatMap((card) => {
    if (card.group.id !== UNSORTED_ID) return [card];
    const items = onceEach(notInProperties([...card.items].reverse(), named)).map((item) => item.shown);
    return items.length > 0 ? [{ ...card, items }] : [];
  });
};
const namesOf = (groups: readonly LibraryGroup[], shown: readonly LibraryAsset[]): string[] =>
  groups.filter((group) => shown.some((item) => item.kind === "environment" && item.group_id === group.id)).map((group) => group.name);

/**
 * The one place a video starts: say it, add the assets and any reference
 * video, pick the shape and the length, send. Nothing is said back here. Sending opens the
 * video itself.
 */
export function VideoBox({ name = "", initialAsset, initialPicks = [], initialLink, week, saved }: { /** The first name of whoever is signed in. */ name?: string; initialAsset: string | null; /** What was ticked in Assets, by id. */ initialPicks?: readonly string[]; initialLink: string; week: Promise<WeekPlan | null>; saved: Promise<SavedLibrary> }): ReactNode {
  const router = useRouter();
  const { words: said } = useIndustry();
  const words = useRef<HTMLTextAreaElement>(null);
  useState(() => startLibrary(saved));
  const library = useLibrary();
  const [opening, startOpening] = useTransition();
  const [wish, setWish] = useState("");
  const [seconds, setSeconds] = useState<number | null>(null);
  const [shape, setShape] = useState<Shape>("9:16");
  const [chosen, setChosen] = useState<LibraryAsset[] | null>(null);
  const [sheet, setSheet] = useState<"assets" | "reference" | "import" | "setup" | "property" | "you" | "person" | "person-then-make" | "voice" | "voice-then-make" | null>(null);
  const [askedVoice, setAskedVoice] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { reference, problem: referenceProblem, addLink, clear } = useReference();
  const [ideaLink, setIdeaLink] = useState<string | null>(null);

  useOnMount(() => {
    router.prefetch(MAKE_VIDEO);
    if (initialLink !== "") addLink(initialLink);
  });

  const cards = library.status === "ready" ? cardsFrom(library.groups, library.assets) : [];
  const first = startCard(cards, initialAsset);
  const files: LibraryAsset[] = library.status === "ready" ? withOwnVoices(library.assets) : [];
  const picked = chosen ? chosen.flatMap((item) => files.find((file) => file.id === item.id) ?? []) : initialPicks.length > 0 ? fromAssets(initialPicks, files) : first ? filledFrom(first.items, files) : [];
  const names = library.status === "ready" ? namesOf(library.groups, picked) : [];
  const shownItems = picked.some((item) => item.kind === "environment") ? picked : (first ?? cards[0])?.items ?? [];
  const shownPlaces = usable(shownItems).filter((item) => item.kind === "environment");
  const mine = library.status === "ready" ? sharedPerson(library.groups, library.assets) : [];
  const person = usable(mine.length > 0 ? mine : cards[0]?.items ?? []).filter((item) => item.kind === "face" || item.kind === "voice");
  const own = useImport(
    { assets: files, groups: library.status === "ready" ? library.groups : [] },
    (asset) => setChosen((current) => withNew(current ?? [], asset)),
    (id) => setChosen((current) => current?.filter((item) => item.id !== id) ?? null),
  );
  const hasFace = usable(files).some((item) => item.kind === "face");
  const hasPlaces = usable(files).some((item) => item.kind === "environment");
  const needsProperty = library.status === "ready" && !hasPlaces;
  const uploading = own.sending || (reference !== null && reference.url === "" && reference.loading);
  const ready = !opening && !uploading && library.status !== "loading" && (wish.trim() !== "" || reference !== null);
  const hasPicks = picked.length > 0 || reference !== null;
  const shownProblem = problem ?? referenceProblem;

  function pick(next: LibraryAsset[]): void {
    setProblem(null);
    const followed = onlyTheirVoice(picked, next, followAsset(picked, next, cards), files);
    setChosen(picked.some((item) => item.kind === "environment") ? followed : withOnlyPerson(followed, files));
  }

  /** The person ticked in the sheet. Someone who had pressed Make video goes straight on to it. */
  function pickPerson(chosenPerson: LibraryAsset): void {
    const next = withPerson(picked, chosenPerson, files);
    setProblem(null);
    setChosen(next);
    setSheet(null);
    if (sheet === "person-then-make") make(next, names, reference);
  }

  /** The voice picked for the person. Someone who had pressed Make video goes straight on to it. */
  function pickVoice(voice: LibraryAsset): void {
    const next = withSaved(picked, voice, files);
    setProblem(null);
    setChosen(next);
    setSheet(null);
    if (sheet === "voice-then-make") make(next, names, reference);
  }

  /** A video of what is being imported: nothing picked by hand is lost, but the asset ticked for them makes way, unless they came from the assets sheet to add to it. */
  function openImport(keep = false): void {
    setProblem(null);
    own.begin();
    setChosen((current) => {
      const kept = current ?? (keep ? picked : []);
      return withSavedVoice(withOnlyPerson(person.filter((item) => item.kind === "face").reduce<LibraryAsset[]>((all, item) => (all.some((other) => other.kind === item.kind) ? all : [...all, item]), [...kept]), files), files);
    });
    setSheet("import");
  }

  function removeReference(): void {
    setIdeaLink(null);
    clear();
  }

  function fillIn(idea: BoxIdea): void {
    setProblem(null);
    if (picked.length === 0 && shownItems.length > 0) setChosen(filledFrom(shownItems, files));
    setWish(idea.wish.slice(0, MAX_WISH));
    setSeconds(idea.seconds);
    const change = referenceFor(idea.link, reference?.url ?? null, ideaLink);
    if (change === "add" && idea.link) {
      setIdeaLink(idea.link);
      setProblem(addLink(idea.link));
    }
    if (change === "remove") removeReference();
    words.current?.focus();
  }

  /** Puts what was just saved in the video, next to any photos already picked. Someone who had pressed Make video goes straight on to it. */
  async function afterSetup(leftProperty: boolean): Promise<void> {
    const openedBy = sheet;
    setSkipped(leftProperty);
    setSheet(null);
    invalidateLibrary();
    const now = await readyLibrary();
    if (now.status !== "ready") return;
    const fresh = cardsFrom(now.groups, now.assets);
    const places = picked.filter((item) => item.kind === "environment");
    const home = fresh.find((card) => usable(card.items).some((item) => item.kind === "environment"));
    const cast = sharedPerson(now.groups, now.assets);
    const next = filledFrom(places.length > 0 ? [...places, ...cast] : (home?.items ?? cast), now.assets);
    setChosen(next);
    const shown = next.filter((item) => item.kind === "environment");
    if (!goesOnAfterSetup(openedBy, next)) return;
    make(next, namesOf(now.groups, shown), reference);
  }

  function send(): void {
    if (!ready) return;
    if (library.status === "ready" && (!hasFace || (needsProperty && !skipped))) {
      setSheet("setup");
      return;
    }
    if (needsProperty) {
      openImport();
      return;
    }
    if (!picked.some((item) => item.kind === "environment")) {
      setSheet("assets");
      return;
    }
    make(picked, names, reference);
  }

  function make(items: readonly LibraryAsset[], from: readonly string[], follow: BoxReference | null): void {
    if (!items.some((item) => item.kind === "face")) {
      setSheet("person-then-make");
      return;
    }
    if (!askedVoice && !items.some((item) => item.kind === "voice")) {
      setAskedVoice(true);
      setChosen([...items]);
      setSheet("voice-then-make");
      return;
    }
    const made = boxStart({ wish, picked: items, names: from, seconds, ratio: shape, reference: follow });
    if ("problem" in made) {
      setProblem(made.problem);
      return;
    }
    rememberVoice(items);
    try {
      clearDraft();
      for (const key of ["bs:approved-script", OWN_IDEA_KEY, QUICK_KEY]) window.sessionStorage.removeItem(key);
      window.sessionStorage.setItem(AVATAR_PACK_KEY, JSON.stringify(made.person));
      window.sessionStorage.setItem(OWN_IDEA_KEY, JSON.stringify(made.idea));
      window.sessionStorage.setItem(QUICK_KEY, "true");
    } catch {
      setProblem("This browser could not save your choice. Check its storage settings and try again.");
      return;
    }
    startOpening(() => router.push(MAKE_VIDEO));
  }

  return (
    <div className="flex flex-col gap-3">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
        className="relative rounded-3xl border border-hairline bg-cloud"
      >
        <span id="wish-limit" aria-label={`${wish.length} of ${MAX_WISH} characters used`} className={cn("pointer-events-none absolute right-5 top-3.5 text-xs font-medium tabular-nums", wish.length >= MAX_WISH ? "text-destructive" : "text-ink-soft")}>
          {wish.length} / {MAX_WISH}
        </span>
        {hasPicks ? (
          <PickedStrip
            picked={picked}
            title={names.join(", ") || "Your photos"}
            reference={reference}
            onOpen={() => setSheet("assets")}
            onPerson={() => setSheet(hasFace ? "person" : "you")}
            onVoice={() => setSheet("voice")}
            onOpenReference={() => setSheet("reference")}
            onRemove={(item) => pick(picked.filter((other) => other.id !== item.id))}
            onRemoveReference={removeReference}
          />
        ) : library.status === "loading" ? (
          <PickedWaiting />
        ) : null}
        <textarea
          ref={words}
          value={wish}
          onChange={(event) => {
            setProblem(null);
            setWish(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            send();
          }}
          autoFocus
          rows={2}
          maxLength={MAX_WISH}
          aria-label="What is the video about?"
          aria-describedby="wish-limit"
          placeholder={said.sampleWish(names[0] ?? said.mine)}
          className={cn("field-sizing-content block max-h-60 min-h-20 w-full resize-none bg-transparent px-5 text-base leading-6 text-ink placeholder:text-ink-soft focus:outline-none focus-visible:outline-none", hasPicks || library.status === "loading" ? "pt-4" : "pt-10")}
        />
        <div className="relative flex items-center gap-2 p-3">
          <div className="flex items-center">
            <ShapePick value={shape} photo={shownPlaces.find((item) => item.file_kind === "image") ?? shownPlaces[0]} onChange={setShape} />
            <LengthDial value={seconds} onChange={setSeconds} onAuto={() => setSeconds(null)} />
          </div>
          <button
            type="submit"
            disabled={!ready}
            aria-busy={opening || uploading}
            className="ml-auto inline-flex h-10 min-w-28 cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-default disabled:bg-ink/10 disabled:text-ink-soft"
          >
            {opening || uploading ? <Spinner className="size-4" /> : null}
            {opening ? "Opening" : uploading ? "Uploading" : "Make video"}
          </button>
        </div>
      </form>
      {shownProblem ? (
        <p role="alert" className="px-5 text-sm text-destructive">
          {shownProblem}
        </p>
      ) : null}

      {library.status === "error" ? (
        <p role="alert" className="px-5 text-sm text-destructive">
          {library.message}{" "}
          <button type="button" onClick={invalidateLibrary} className="cursor-pointer font-semibold underline underline-offset-2">
            Try again
          </button>
        </p>
      ) : null}

      <StarterRow wish={wish} place={names[0] ?? said.mine} onUse={fillIn} />

      <StartButtons places={shownPlaces} first={needsProperty} onAssets={() => setSheet(needsProperty ? "property" : "assets")} onReference={() => setSheet("reference")} onImport={() => openImport()} />

      <Suspense fallback={null}>
        <WeekIdeas plan={week} onUse={fillIn} />
      </Suspense>

      <AssetPicker
        open={sheet === "assets"}
        cards={cards}
        loading={library.status === "loading"}
        error={library.status === "error" ? library.message : null}
        picked={picked}
        onChange={pick}
        onAdd={() => openImport(true)}
        onClose={() => setSheet(null)}
      />
      {sheet === "setup" || sheet === "property" || sheet === "you" ? <VideoSetup start={sheet === "setup" ? null : sheet} hasPlaces={hasPlaces} onClose={() => setSheet(null)} onDone={(left) => void afterSetup(left)} /> : null}
      <PersonSheet open={sheet === "person" || sheet === "person-then-make"} people={peopleIn(files)} onPick={pickPerson} onClose={() => setSheet(null)} />
      <VoiceSheet open={sheet === "voice" || sheet === "voice-then-make"} voices={usable(files).filter((item) => item.kind === "voice")} onPick={pickVoice} onAdd={() => openImport(true)} onClose={() => setSheet(null)} />
      <ImportSheet open={sheet === "import"} work={own} reference={reference} referenceProblem={referenceProblem} onLink={addLink} onRemoveReference={removeReference} name={name} voice={picked.find((item) => item.kind === "voice") ?? null} face={picked.find((item) => item.kind === "face") ?? null} faces={peopleIn(files)} voices={usable(files).filter((item) => item.kind === "voice")} onPick={(asset) => setChosen(withSaved(picked, asset, files))} onClose={() => setSheet(null)} />
      <ReferenceSheet
        open={sheet === "reference"}
        reference={reference}
        onLink={addLink}
        onUse={() => setSheet(null)}
        onClose={() => setSheet(null)}
      />
    </div>
  );
}
