interface Filed {
  readonly kind: string;
  readonly group_id?: string | null;
}

interface Group {
  readonly id: string;
  readonly kind: string;
}

const isPerson = (file: Filed): boolean => file.kind === "face" || file.kind === "voice";

/**
 * The assets to show, each with everything a video of it uses. The face and
 * voice saved at setup are in every one, and give way to an asset's own. They
 * get a card of their own only when nothing else would show what is in there.
 */
export function cardsOf<G extends Group, F extends Filed>(groups: readonly G[], files: readonly F[]): readonly { readonly group: G; readonly items: readonly F[] }[] {
  const inside = (group: G): readonly F[] => files.filter((file) => file.group_id === group.id);
  const setup = groups.find((group) => group.kind === "person");
  const shared = setup ? inside(setup).filter(isPerson) : [];
  const alone = groups.every((group) => group === setup);
  return groups
    .filter((group) => group !== setup || alone || inside(group).some((file) => !isPerson(file)))
    .map((group) => {
      const own = inside(group);
      if (group === setup) return { group, items: own };
      return { group, items: [...shared.filter((file) => !own.some((mine) => mine.kind === file.kind)), ...own] };
    });
}
