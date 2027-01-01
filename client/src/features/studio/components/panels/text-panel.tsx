"use client";

import { Type } from "@/components/icons";

import { addText, textStart } from "../../core/add-text.ts";
import { locate } from "../../core/find.ts";
import { restyleWords } from "../../core/ops.ts";
import { NEW_ITEM_SECONDS } from "../../config";
import { makeId } from "../../lib/format";
import { selectProject, useStudio } from "../../store/editor-store";
import { FontGrid } from "./caption-look-fields";
import { Field } from "./field";

/** Adds text to the video and opens it for typing straight away. */
function add(): void {
  const store = useStudio.getState();
  const id = makeId();
  const start = textStart(store.history.present, store.currentTime, NEW_ITEM_SECONDS);
  const error = store.edit((p) => addText(p, id, start, NEW_ITEM_SECONDS, makeId()));
  if (error) return store.setNotice(error);
  if (start !== store.currentTime) store.seek(start);
  store.typeOn(id);
}

export function TextPanel() {
  const project = useStudio(selectProject);
  const selection = useStudio((s) => s.selection);
  const item = selection ? locate(project, selection)?.item : undefined;
  return (
    <div className="space-y-4 p-3">
      <button type="button" onClick={add} className="btn btn-primary btn-sm w-full">
        <Type className="size-3.5" aria-hidden />
        Add text
      </button>
      {item?.kind === "text" ? (
        <Field label="Font">
          <FontGrid label="Text font" value={item.style.font} onPick={(font) => useStudio.getState().edit((p) => restyleWords(p, item.id, { font }), `${item.id}:font`)} />
        </Field>
      ) : null}
    </div>
  );
}
