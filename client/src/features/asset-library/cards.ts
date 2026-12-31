import { givenName } from "./labels.ts";
import { IMPORT_KIND } from "./types.ts";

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

/** What was brought in for one video keeps its name and notes, and gets no card. */
export const isImport = (group: { readonly kind: string }): boolean => group.kind === IMPORT_KIND;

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
export function cardsOf<G extends Group, F extends Filed>(every: readonly G[], files: readonly F[]): readonly { readonly group: G; readonly items: readonly F[] }[] {
  const groups = every.filter((group) => !isImport(group));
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
 * what shows it, and the photos no property holds, imported ones with them. A face or a voice is a
 * person wherever it was filed.
 */
export function shelvesOf<G extends Group, F extends Filed>(
  groups: readonly G[],
  files: readonly F[],
): { readonly people: readonly F[]; readonly properties: readonly { readonly group: G; readonly items: readonly F[] }[]; readonly unsorted: readonly F[] } {
  const homes = groups.filter((group) => group.kind !== "person" && !isImport(group));
  const held = new Set(homes.map((group) => group.id));
  const shown = files.filter((file) => !isPerson(file));
  return {
    people: files.filter(isPerson),
    properties: homes.map((group) => ({ group, items: shown.filter((file) => file.group_id === group.id) })),
    unsorted: shown.filter((file) => !file.group_id || !held.has(file.group_id)),
  };
}

interface Copy {
  readonly id: string;
  readonly kind?: string;
  readonly label?: string;
  readonly file_key?: string;
}

/** Whether two files are one picture, uploaded once or more. A person is only ever themselves. */
export function samePicture(a: Copy, b: Copy): boolean {
  return a.id === b.id || (Boolean(a.file_key) && a.file_key === b.file_key && a.kind === "environment" && b.kind === "environment");
}

/** Every import a picture came with, so none is out of reach behind a copy of it. */
export function importsOf<G extends { readonly id: string; readonly kind: string }, F extends Copy & { readonly group_id?: string | null }>(file: F, files: readonly F[], groups: readonly G[]): readonly G[] {
  const homes = new Set(files.filter((other) => samePicture(other, file)).map((other) => other.group_id));
  return groups.filter((group) => isImport(group) && homes.has(group.id));
}

/** What is ticked, as the copies on screen. A ticked copy that a property has since hidden is the property's one. */
export function tickedOn<F extends Copy>(ids: readonly string[], files: readonly F[], onScreen: readonly F[]): readonly F[] {
  return ids.flatMap((id) => {
    const file = files.find((other) => other.id === id);
    if (!file) return [];
    return onScreen.find((other) => other.id === id) ?? onScreen.find((other) => samePicture(other, file)) ?? file;
  });
}

/**
 * The same picture uploaded for two videos is shown once, with every copy of
 * it. A ticked copy is the one shown, then one the person named, then the first.
 */
export function onceEach<F extends Copy>(files: readonly F[], ticked: readonly string[] = []): readonly { readonly shown: F; readonly copies: readonly F[] }[] {
  const seen = new Map<string, F[]>();
  for (const file of files) {
    const key = file.file_key || file.id;
    const copies = seen.get(key);
    if (copies) copies.push(file);
    else seen.set(key, [file]);
  }
  return [...seen.values()].flatMap((copies) => {
    const shown = copies.find((copy) => ticked.includes(copy.id)) ?? copies.find((copy) => givenName(copy.label ?? "") !== "") ?? copies[0];
    return shown ? [{ shown, copies }] : [];
  });
}

/** What goes when a picture is deleted: it, and its copies no property holds. A copy filed in another property stays there. */
export function deletedWith<F extends Copy>(file: F, unsorted: readonly F[]): readonly F[] {
  if (!file.file_key || file.kind === "face" || file.kind === "voice") return [file];
  return [file, ...unsorted.filter((other) => other.id !== file.id && other.file_key === file.file_key)];
}

/** Loose photos that no property already shows. */
export function notInProperties<F extends Copy>(unsorted: readonly F[], properties: readonly { readonly items: readonly F[] }[]): readonly F[] {
  const held = new Set(properties.flatMap((property) => property.items.map((file) => file.file_key)).filter(Boolean));
  return unsorted.filter((file) => !held.has(file.file_key));
}
