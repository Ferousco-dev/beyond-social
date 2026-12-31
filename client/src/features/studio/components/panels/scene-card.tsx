import { useState } from "react";
import { priceLabel } from "@/features/billing/price-label";
import { Loader2 } from "@/components/icons";

import { ErrorHelp } from "@/components/billing/error-help";
import { inCharacters } from "@/features/generate-form/words-in";
import { useLibrary } from "@/features/asset-library/use-library";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

import { GenerationProgress } from "../generation-progress";
import { personChoices, pictureChoices, remakeLook, remakePerson, roomBehind, savedVoice, talkingLook, type SceneLook } from "../../core/scene-person.ts";
import { secondsToSay, tooManyWords } from "../../core/scene-words.ts";
import { mediaId } from "../../lib/media-ref";
import { selectProject, useStudio } from "../../store/editor-store";
import { type SceneProposal } from "../../hooks/use-assistant";

const BOX = "mt-1.5 block w-full resize-none field-sizing-content rounded-2xl bg-cloud px-3 py-2 text-sm font-normal text-ink placeholder:text-ink-soft focus-visible:outline-none";

/** Brings the card into view from its top, where the words are, again once its choices have loaded. */
const intoView = (node: HTMLDivElement | null): void => node?.parentElement?.scrollIntoView({ block: "start" });

/** A proposed AI scene. Nothing is made or charged until the person presses Generate. */
export function SceneCard({ scene, onEdit, onConfirm, onDismiss }: { scene: SceneProposal; onEdit: (words: { readonly prompt: string; readonly says: string }) => void; onConfirm: (look: SceneLook) => void; onDismiss: () => void }) {
  const project = useStudio(selectProject);
  const library = useLibrary();
  const savedFaces = library.status === "ready"
    ? library.assets.filter((asset) => asset.kind === "face" && asset.file_kind === "image" && Boolean(asset.consent_at)).map((asset) => ({ mediaId: asset.media_id, label: asset.label }))
    : [];
  const projectImages = (project?.assets ?? [])
    .filter((asset) => asset.kind === "image")
    .flatMap((asset) => {
      const id = mediaId(asset.src);
      return id ? [{ mediaId: id, label: asset.name }] : [];
    });
  const own = remakePerson(project, scene.replaces);
  const people = personChoices(project, [...(own ? [{ mediaId: own, label: "Same person as this video" }] : []), ...savedFaces], projectImages);
  const savedPlaces = library.status === "ready"
    ? library.assets.filter((asset) => asset.kind === "environment" && asset.file_kind === "image").map((asset) => ({ mediaId: asset.media_id, label: asset.label }))
    : [];
  const pictures = pictureChoices(savedPlaces, projectImages);
  const [picked, setPicked] = useState<string | null>(null);
  const [picture, setPicture] = useState("");
  const [prompt, setPrompt] = useState(scene.prompt);
  const [says, setSays] = useState(scene.says);
  const talks = says.trim() !== "";
  const person = picked ?? own ?? (talks ? (savedFaces[0]?.mediaId ?? "") : "");
  const most = tooManyWords(says, scene.replaces ? scene.seconds : secondsToSay(says, scene.asked ?? scene.seconds));
  const room = talks && person !== "" ? roomBehind(project, scene.replaces, person) : undefined;
  const voice = library.status === "ready" ? savedVoice(library.assets, library.groups, person) : undefined;
  const look = (): SceneLook => (talks ? talkingLook(project, scene, person, picture, voice) : remakeLook(project, scene.replaces, person, picture));
  const keep = (): void => onEdit({ prompt, says });
  if (scene.state === "dismissed") return <p className="text-xs text-ink-soft">Scene skipped.</p>;
  return (
    <div className="w-full space-y-2 rounded-xl border border-hairline bg-canvas p-3">
      <p className="text-xs text-ink-soft">{scene.replaces ? "Scene again" : "New scene"} · {scene.seconds}s</p>
      {scene.state === "ready" ? (
        <>
          <label className="block text-xs font-medium text-ink-soft">
            They say
            <textarea value={says} onChange={(event) => setSays(event.target.value)} onBlur={keep} maxLength={400} rows={2} placeholder="No talking" className={BOX} />
          </label>
          {most !== null ? <p role="alert" className="text-xs text-destructive">Keep it to {inCharacters(says) ? `${most * 2} characters` : `${most} words`}.</p> : null}
          <label className="block text-xs font-medium text-ink-soft">
            What happens
            <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} onBlur={keep} maxLength={500} rows={2} className={BOX} />
          </label>
        </>
      ) : (
        <>
          {scene.says ? <p className="text-sm font-medium text-ink">{scene.says}</p> : null}
          <p className="text-sm text-ink">{scene.prompt}</p>
        </>
      )}
      {people.length > 0 && scene.state === "ready" ? (
        <label className="block text-xs font-medium text-ink-soft">
          Person
          <Select
            value={person}
            onValueChange={setPicked}
            className="mt-1.5 h-10"
            options={[...people.map((choice) => ({ value: choice.mediaId, label: choice.label })), { value: "", label: "No one in particular" }]}
          />
        </label>
      ) : null}
      {pictures.length > 0 && scene.state === "ready" ? (
        <label className="block text-xs font-medium text-ink-soft">
          Picture
          <Select
            value={picture}
            onValueChange={setPicture}
            className="mt-1.5 h-10"
            options={[{ value: "", label: room ? "Same place" : "None" }, ...pictures.map((choice) => ({ value: choice.mediaId, label: choice.label }))]}
          />
        </label>
      ) : null}
      {scene.state === "ready" ? (
        <div key={`${people.length}-${pictures.length}`} ref={intoView} className="flex items-center gap-2">
          <Button size="sm" disabled={scene.credits === null || most !== null || prompt.trim() === "" || library.status === "loading"} onClick={() => onConfirm(look())}>
            {scene.pricing ? "Checking the price" : scene.credits === null ? "Price unavailable. Ask again" : priceLabel("Generate", scene.credits)}
          </Button>
          <Button size="sm" variant="ghost" onClick={onDismiss}>
            Skip
          </Button>
        </div>
      ) : null}
      {scene.state === "working" ? (
        <div role="status">
          <p className="flex items-center gap-2 text-xs text-ink-soft">
            <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden />
            Generating…
          </p>
          <GenerationProgress reported={0} running clips={1} label="Scene generation" />
        </div>
      ) : null}
      {scene.state === "done" ? <p className="text-xs text-success">{scene.replaces ? "Swapped on the timeline." : "Added to the timeline."}</p> : null}
      {scene.state === "failed" ? (
        <p role="alert" className="text-xs text-destructive">
          {scene.message} <ErrorHelp code={scene.code} className="font-medium text-ink underline underline-offset-2" />
        </p>
      ) : null}
    </div>
  );
}
