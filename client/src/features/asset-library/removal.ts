import { inTurns } from "../../lib/in-turns.ts";

const AT_ONCE = 4;

interface Gone {
  readonly id: string;
  readonly label: string;
}

/**
 * Deleting files with Undo, each one once however often it is listed. Until it is done, putting back means all of them.
 * After that it means only the ones that could not be deleted, so nothing
 * that is really gone comes back on screen.
 */
export function removal<T extends Gone>(listed: readonly T[], count: number, erase: (file: T) => Promise<boolean>, putBack: (files: readonly T[]) => void) {
  const gone = [...new Map(listed.map((file) => [file.id, file])).values()];
  let toPutBack: readonly T[] = gone;
  return {
    message: `${count === 1 ? `“${gone[0]?.label ?? ""}”` : `${count} files`} deleted`,
    onUndo: (): void => putBack(toPutBack),
    commit: async (): Promise<string | null> => {
      const left: T[] = [];
      await inTurns(gone, AT_ONCE, async (file) => {
        if (!(await erase(file).catch(() => false))) left.push(file);
      });
      toPutBack = left;
      if (left.length === 0) return null;
      return left.length === 1 ? `“${left[0]?.label ?? ""}” could not be deleted, so it was put back.` : `${left.length} files could not be deleted, so they were put back.`;
    },
  };
}
