"use client";

import { useState } from "react";

import { Trash2 } from "@/components/icons";
import { deferWithUndo } from "@/components/ui/undo-toast";

import { removeCastMember, renameCastMember } from "../actions";
import { castPicture, castTitle, nameToSave, orDown } from "../cast-view";
import { MAX_CAST_NAME, type CastMember } from "../types";

const SERVICE_DOWN = "The service is not available right now. Try again in a few minutes.";

/** The people and places already drawn for this person's videos, to name or remove. */
export function CastRow({ initial }: { initial: readonly CastMember[] }) {
  const [cast, setCast] = useState<readonly CastMember[]>(initial);
  const [error, setError] = useState<string | null>(null);

  if (cast.length === 0) return null;

  function rename(member: CastMember, name: string): void {
    setError(null);
    setCast((current) => current.map((m) => (m.id === member.id ? { ...m, name } : m)));
    void orDown(renameCastMember(member.id, name)).then((result) => {
      if (result.status === "ok") return;
      setCast((current) => current.map((m) => (m.id === member.id ? { ...m, name: member.name } : m)));
      setError(result.status === "error" ? result.message : SERVICE_DOWN);
    });
  }

  function remove(member: CastMember): void {
    setError(null);
    setCast((current) => current.filter((m) => m.id !== member.id));
    const putBack = (): void => setCast((current) => (current.some((m) => m.id === member.id) ? current : [member, ...current]));
    deferWithUndo({
      message: `“${castTitle(member)}” removed`,
      onUndo: putBack,
      commit: async () => {
        const result = await orDown(removeCastMember(member.id));
        if (result.status === "ok") return null;
        putBack();
        return `“${castTitle(member)}” could not be removed, so they were put back.`;
      },
    });
  }

  return (
    <section aria-labelledby="cast-heading" className="mt-6 flex flex-col gap-3">
      <h2 id="cast-heading" className="flex items-baseline gap-2 text-sm font-semibold text-ink">
        Cast
        <span className="text-xs font-normal tabular-nums text-ink-soft">{cast.length}</span>
      </h2>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
        {cast.map((member) => (
          <CastTile key={member.id} member={member} onRename={(name) => rename(member, name)} onRemove={() => remove(member)} />
        ))}
      </ul>
    </section>
  );
}

function CastTile({ member, onRename, onRemove }: { member: CastMember; onRename: (name: string) => void; onRemove: () => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(member.name);
  const title = castTitle(member);

  function commit(): void {
    setEditing(false);
    const name = nameToSave(draft, member.name);
    if (name === null) setDraft(member.name);
    else onRename(name);
  }

  return (
    <li className="group flex flex-col overflow-hidden rounded-xl border border-hairline bg-paper">
      <div
        role="img"
        aria-label={title}
        title={member.look}
        className="relative aspect-[4/5] bg-cloud bg-cover bg-center"
        style={{ backgroundImage: `url(${JSON.stringify(castPicture(member))})` }}
      >
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${title}`}
          className="absolute right-2 top-2 inline-flex size-8 cursor-pointer items-center justify-center rounded-full bg-paper text-ink shadow-card opacity-100 transition-opacity hover:text-destructive focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-primary sm:opacity-0 sm:group-hover:opacity-100"
        >
          <Trash2 className="size-4" aria-hidden />
        </button>
      </div>
      <div className="p-3">
        {editing ? (
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") commit();
              if (event.key === "Escape") {
                setDraft(member.name);
                setEditing(false);
              }
            }}
            maxLength={MAX_CAST_NAME}
            aria-label="Name"
            autoFocus
            className="-mx-1 h-7 w-full rounded-md border border-hairline bg-paper px-1 text-sm font-medium text-ink focus:border-ink/30 focus:outline-none focus:ring-4 focus:ring-ink/5"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraft(member.name);
              setEditing(true);
            }}
            title="Rename"
            className="-mx-1 block max-w-full cursor-text truncate rounded-md px-1 text-left text-sm font-medium text-ink hover:bg-cloud focus-visible:outline-2 focus-visible:outline-primary"
          >
            {title}
          </button>
        )}
      </div>
    </li>
  );
}
