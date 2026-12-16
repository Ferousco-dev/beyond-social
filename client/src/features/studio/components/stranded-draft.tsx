"use client";

import { clearBackup } from "../hooks/draft-backup";
import { useStudio } from "../store/editor-store";

/** Edits from this device that missed a save made elsewhere: keep them or drop them, never lost silently. */
export function StrandedDraft() {
  const stranded = useStudio((s) => s.stranded);
  const projectId = useStudio((s) => s.projectId);
  if (!stranded || !projectId) return null;
  const use = (): void => {
    useStudio.getState().restoreDraft(stranded.project, stranded.title);
    useStudio.getState().setStranded(null);
  };
  const drop = (): void => {
    clearBackup(projectId);
    useStudio.getState().setStranded(null);
  };
  return (
    <div role="alert" className="ml-auto flex items-center gap-2 rounded-full bg-cloud py-1 pl-3 pr-1 text-xs text-ink">
      <span className="truncate">You have unsaved edits from before. Use them?</span>
      <button type="button" onClick={use} className="btn btn-primary btn-sm">
        Use my edits
      </button>
      <button type="button" onClick={drop} className="btn btn-ghost btn-sm">
        Discard
      </button>
    </div>
  );
}
