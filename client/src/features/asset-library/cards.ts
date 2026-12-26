import type { SavedReference } from "./types.ts";

interface Filed {
  readonly kind: string;
  readonly group_id?: string | null;
  readonly consent_at?: string | null;
}

interface Group {
  readonly id: string;
  readonly kind: string;
  readonly shared_voice?: boolean;
}

interface Referenced {
  readonly id: string;
  readonly kind: string;
  readonly reference: SavedReference | null;
  readonly shared_reference: boolean;
}

/** The video an asset's movement follows: its own, else the shared one unless it was taken off here. */
export function referenceOf(groups: readonly Referenced[], id: string): { readonly reference: SavedReference; readonly shared: boolean } | null {
  const group = groups.find((other) => other.id === id);
  if (group?.reference) return { reference: group.reference, shared: false };
  const shared = groups.find((other) => other.kind === "person")?.reference;
  return shared && group?.shared_reference ? { reference: shared, shared: true } : null;
}

const isPerson = (file: Filed): boolean => file.kind === "face" || file.kind === "voice";

/** The face and voice saved at setup, which every asset starts with. */
export function sharedPerson<G extends Group, F extends Filed>(groups: readonly G[], files: readonly F[]): readonly F[] {
  const setup = groups.find((group) => group.kind === "person");
  return setup ? files.filter((file) => file.group_id === setup.id && isPerson(file)) : [];
}

/**
 * The assets to show, each with everything a video of it uses. The face and
 * voice saved at setup are in every one. They give way to an asset's own once
 * its consent is given, and the voice can be taken off one asset. They get a
 * card of their own only when nothing else would show what is in there.
 */
export function cardsOf<G extends Group, F extends Filed>(groups: readonly G[], files: readonly F[]): readonly { readonly group: G; readonly items: readonly F[] }[] {
  const inside = (group: G): readonly F[] => files.filter((file) => file.group_id === group.id);
  const setup = groups.find((group) => group.kind === "person");
  const shared = sharedPerson(groups, files);
  const alone = groups.every((group) => group === setup);
  return groups
    .filter((group) => group !== setup || alone || inside(group).some((file) => !isPerson(file)))
    .map((group) => {
      const own = inside(group);
      if (group === setup) return { group, items: own };
      const used = shared.filter((file) => (file.kind !== "voice" || group.shared_voice !== false) && !own.some((mine) => mine.kind === file.kind && mine.consent_at !== null));
      return { group, items: [...used, ...own] };
    });
}

/**
 * Everything saved, with nothing left outside: the people, each property with
 * what shows it, and the photos no property holds. A face or a voice is a
 * person wherever it was filed.
 */
export function shelvesOf<G extends Group, F extends Filed>(
  groups: readonly G[],
  files: readonly F[],
): { readonly people: readonly F[]; readonly properties: readonly { readonly group: G; readonly items: readonly F[] }[]; readonly unsorted: readonly F[] } {
  const homes = groups.filter((group) => group.kind !== "person");
  const held = new Set(homes.map((group) => group.id));
  const shown = files.filter((file) => !isPerson(file));
  return {
    people: files.filter(isPerson),
    properties: homes.map((group) => ({ group, items: shown.filter((file) => file.group_id === group.id) })),
    unsorted: shown.filter((file) => !file.group_id || !held.has(file.group_id)),
  };
}
