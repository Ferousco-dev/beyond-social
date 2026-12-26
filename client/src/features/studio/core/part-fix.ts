import type { FixKind, Swaps } from "../../asset-library/fix.ts";
import type { ServerLongVideo } from "./server-long-video.ts";
import type { LongPart } from "./types.ts";

export interface PartFix {
  readonly fix: FixKind;
  readonly media: string;
  readonly near?: string;
}

/**
 * The files to change before a stopped video can be made, each once. The
 * provider does not say which photo it refused, so a clip made from a face and
 * a room gives both.
 */
export function partFixes(parts: readonly LongPart[], server: ServerLongVideo): PartFix[] {
  const found = parts.flatMap((part, index): PartFix[] => {
    const fault = server.parts[index]?.fault;
    const place = part.imageMediaId !== part.personMediaId ? part.imageMediaId : undefined;
    const near = place ? { near: place } : {};
    if (fault === "voice") return part.personVoiceMediaId ? [{ fix: "voice", media: part.personVoiceMediaId, ...near }] : [];
    if (fault !== "photo") return [];
    return [
      ...(part.personMediaId ? [{ fix: "face" as const, media: part.personMediaId, ...near }] : []),
      ...(place ? [{ fix: "place" as const, media: place, ...near }] : []),
    ];
  });
  return found.filter((one, index) => found.findIndex((other) => other.media === one.media) === index);
}

/** The parts made from the new files, wherever one was replaced. A finished part keeps what it was made from. */
export function withSwaps(parts: readonly LongPart[], swaps: Swaps): LongPart[] {
  const now = (id: string | undefined): string | undefined => (id === undefined ? undefined : (swaps[id] ?? id));
  return parts.map((part) =>
    part.state === "completed"
      ? part
      : {
          ...part,
          ...(part.imageMediaId ? { imageMediaId: now(part.imageMediaId) } : {}),
          ...(part.personMediaId ? { personMediaId: now(part.personMediaId) } : {}),
          ...(part.personVoiceMediaId ? { personVoiceMediaId: now(part.personVoiceMediaId) } : {}),
          ...(part.placeMediaIds ? { placeMediaIds: part.placeMediaIds.map((id) => swaps[id] ?? id) } : {}),
        },
  );
}
