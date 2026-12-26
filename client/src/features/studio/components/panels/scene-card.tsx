import { useState } from "react";
import { priceLabel } from "@/features/billing/price-label";
import { Loader2 } from "@/components/icons";

import { ErrorHelp } from "@/components/billing/error-help";
import { useLibrary } from "@/features/asset-library/use-library";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

import { GenerationProgress } from "../generation-progress";
import { personChoices, pictureChoices, remakeLook, remakePerson, type SceneLook } from "../../core/scene-person.ts";
import { mediaId } from "../../lib/media-ref";
import { selectProject, useStudio } from "../../store/editor-store";
import { type SceneProposal } from "../../hooks/use-assistant";

/** A proposed AI scene. Nothing is made or charged until the person presses Generate. */
export function SceneCard({ scene, onConfirm, onDismiss }: { scene: SceneProposal; onConfirm: (look: SceneLook) => void; onDismiss: () => void }) {
  const project = useStudio(selectProject);
  const library = useLibrary();
  const savedFaces = library.status === "ready"
    ? library.assets.filter((asset) => asset.kind === "face" && asset.file_kind === "image").map((asset) => ({ mediaId: asset.media_id, label: asset.label }))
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
  const person = picked ?? own ?? "";
  if (scene.state === "dismissed") return <p className="text-xs text-ink-soft">Scene skipped.</p>;
  return (
    <div className="w-full space-y-2 rounded-xl border border-hairline bg-canvas p-3">
      <p className="text-xs text-ink-soft">{scene.replaces ? "Scene again" : "New scene"} · {scene.seconds}s</p>
      <p className="text-sm text-ink">{scene.prompt}</p>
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
            options={[{ value: "", label: "None" }, ...pictures.map((choice) => ({ value: choice.mediaId, label: choice.label }))]}
          />
        </label>
      ) : null}
      {scene.state === "ready" ? (
        <div className="flex items-center gap-2">
          <Button size="sm" disabled={scene.credits === null} onClick={() => onConfirm(remakeLook(project, scene.replaces, person, picture))}>
            {scene.credits === null ? "Price unavailable. Ask again" : priceLabel("Generate", scene.credits)}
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
