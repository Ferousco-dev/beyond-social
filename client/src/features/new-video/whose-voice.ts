/** Which voice a person was last given by hand, kept in this browser: person's file id to voice's file id. */
const KEY = "bs:whose-voice";

type Store = Pick<Storage, "getItem" | "setItem">;
type File = { readonly id: string; readonly kind: string };

function browser(): Store | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function pairs(store: Store | null): Record<string, string> {
  try {
    const saved: unknown = JSON.parse(store?.getItem(KEY) ?? "{}");
    if (typeof saved !== "object" || saved === null) return {};
    return Object.fromEntries(Object.entries(saved).filter((pair): pair is [string, string] => typeof pair[1] === "string"));
  } catch {
    return {};
  }
}

/** Marks each person with the voice they were last given. */
export function withOwnVoices<T extends File>(files: readonly T[], store: Store | null = browser()): (T & { readonly own_voice?: string })[] {
  const known = pairs(store);
  return files.map((file) => {
    const voice = file.kind === "face" ? known[file.id] : undefined;
    return voice === undefined ? file : { ...file, own_voice: voice };
  });
}

/** Remembers that this voice was used for this person. */
export function rememberVoice(picked: readonly File[], store: Store | null = browser()): void {
  const face = picked.find((item) => item.kind === "face");
  const voice = picked.find((item) => item.kind === "voice");
  if (!face || !voice) return;
  try {
    store?.setItem(KEY, JSON.stringify({ ...pairs(store), [face.id]: voice.id }));
  } catch {
    return;
  }
}
