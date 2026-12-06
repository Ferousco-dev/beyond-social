/** What autosave looks at each time the editor changes. Projects are immutable, so identity is equality. */
export interface SaveLook {
  readonly present: unknown;
  readonly saved: unknown;
  readonly title: string;
  /** A drag is in progress: its moves are previews, saved only once it ends. */
  readonly dragging: boolean;
}

/**
 * Whether this change should start the autosave timer.
 *
 * While a drag runs, each move replaces the project and is ignored here. Letting go then changes
 * nothing but the drag itself, so the end of a drag has to be noticed on its own, or a trim or
 * move made by dragging is never saved.
 */
export function shouldScheduleSave(now: SaveLook, before: SaveLook): boolean {
  if (now.dragging) return false;
  if (now.present !== before.present || now.title !== before.title) return true;
  return before.dragging && now.present !== now.saved;
}
