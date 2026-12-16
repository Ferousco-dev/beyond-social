/**
 * How a video can open. The values match the server's autofill.HookKinds, and
 * hook-kinds.test.ts keeps the two lists the same. An empty value lets the AI
 * pick the opening that suits the idea.
 */
export const HOOK_KINDS = [
  { value: "", label: "AI picks" },
  { value: "question", label: "Question" },
  { value: "bold-claim", label: "Bold claim" },
  { value: "problem", label: "Problem" },
  { value: "before-after", label: "Before and after" },
  { value: "story", label: "Story" },
  { value: "list", label: "Number list" },
  { value: "myth", label: "Myth buster" },
] as const;

export type HookKind = (typeof HOOK_KINDS)[number]["value"];

/** A saved draft may hold a kind that no longer exists; it becomes the AI's pick. */
export function hookKindOf(value: unknown): HookKind {
  return HOOK_KINDS.find((kind) => kind.value === value)?.value ?? "";
}
