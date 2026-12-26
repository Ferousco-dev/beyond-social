import { type CSSProperties, type ReactNode } from "react";

import { givenName } from "@/features/asset-library/labels";
import { type LibraryAsset } from "@/features/asset-library/types";
import { cn } from "@/lib/utils";

import { type Scene } from "../ideas";
import { PickedMedia } from "./picked-media";

const at = (index: number): CSSProperties => ({ "--at": index }) as CSSProperties;

/** Always three pictures, going round again when there are fewer. */
function three(places: readonly LibraryAsset[]): readonly LibraryAsset[] {
  return [0, 1, 2].flatMap((index) => places[index % places.length] ?? []);
}

/** A few seconds of what an idea makes, played with the person's own rooms and face. */
export function IdeaScene({ scene, places, face }: { scene: Scene; places: readonly LibraryAsset[]; face: LibraryAsset | undefined }): ReactNode {
  const shown = three(places);
  const room = shown[0];
  if (!room) return null;
  return (
    <span aria-hidden className="relative block aspect-[16/10] overflow-hidden rounded-t-2xl bg-cloud">
      {scene === "tour" ? <Tour rooms={shown} /> : scene === "reasons" ? <Reasons rooms={shown} /> : <Talk room={room} face={face} />}
    </span>
  );
}

/** Room to room, each one named as it arrives. */
function Tour({ rooms }: { rooms: readonly LibraryAsset[] }): ReactNode {
  return (
    <>
      {rooms.map((room, index) => {
        const name = givenName(room.label);
        return (
          <span key={index} className="bs-tour-room absolute inset-0 overflow-hidden" style={at(index)}>
            <span className="bs-tour-drift absolute inset-0">
              <PickedMedia asset={room} />
            </span>
            {name ? <span className="absolute bottom-3 left-3 max-w-[70%] truncate rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white">{name}</span> : null}
          </span>
        );
      })}
      <span className="absolute inset-x-3 top-3 flex gap-1">
        {rooms.map((_, index) => (
          <span key={index} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/35">
            <span className="bs-tour-bar block size-full origin-left rounded-full bg-white" />
          </span>
        ))}
      </span>
    </>
  );
}

/** One, two, three: each reason opens up in turn. */
function Reasons({ rooms }: { rooms: readonly LibraryAsset[] }): ReactNode {
  return (
    <span className="absolute inset-0 flex gap-0.5">
      {rooms.map((room, index) => (
        <span key={index} className="bs-reason relative min-w-0 overflow-hidden" style={at(index)}>
          <span className="absolute inset-y-0 left-1/2 w-60 -translate-x-1/2">
            <PickedMedia asset={room} />
          </span>
          <span className="bs-reason-shade absolute inset-0 bg-black" style={at(index)} />
          <span className="bs-reason-number absolute bottom-3 left-3 text-[34px] font-bold leading-none tracking-[-0.04em] text-white [text-shadow:0_1px_10px_rgb(0_0_0/0.55)]" style={at(index)}>
            {index + 1}
          </span>
        </span>
      ))}
    </span>
  );
}

/** The person talks over their room, and someone messages them. */
function Talk({ room, face }: { room: LibraryAsset; face: LibraryAsset | undefined }): ReactNode {
  return (
    <>
      <span className="bs-talk-room absolute inset-0">
        <PickedMedia asset={room} />
      </span>
      {face ? (
        <span className="absolute bottom-3 left-3 size-16">
          <span className="bs-talk-ring absolute inset-0 rounded-full bg-primary" />
          <span className="bs-talk-face absolute inset-0 overflow-hidden rounded-full border-2 border-white">
            <PickedMedia asset={face} />
          </span>
        </span>
      ) : null}
      <span className="bs-talk-message absolute right-3 top-3 origin-bottom-right rounded-2xl rounded-br-md bg-white px-3 py-2 text-xs font-medium text-[#0d0d0d] shadow-[0_4px_16px_rgb(0_0_0/0.25)]">Can I come and see it?</span>
      <span className={cn("bs-talk-message bs-talk-reply absolute bottom-3 right-3 origin-bottom-left rounded-2xl rounded-bl-md bg-primary px-3 py-2 text-xs font-medium text-white shadow-[0_4px_16px_rgb(0_0_0/0.25)]")}>Yes, Saturday?</span>
    </>
  );
}
