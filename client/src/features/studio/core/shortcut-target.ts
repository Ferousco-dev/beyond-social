/** What the editor needs to know about the focused element to decide who a key press belongs to. */
export interface FocusLook {
  readonly tag: string;
  readonly editable: boolean;
  readonly inDialog: boolean;
}

const TEXT_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);
const PRESSABLE_TAGS = new Set(["BUTTON", "A", "SUMMARY"]);

/** True when the key belongs to the focused element or an open dialog, not to the timeline. */
export function keyBelongsToPage(look: FocusLook, key: string): boolean {
  if (look.inDialog || look.editable || TEXT_TAGS.has(look.tag)) return true;
  return key === " " && PRESSABLE_TAGS.has(look.tag);
}
