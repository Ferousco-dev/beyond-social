"use client";

import { type ReactNode } from "react";

import { Plus, X } from "@/components/icons";
import { Spinner } from "@/components/ui/spinner";

import { givenName, MAX_FILES, type HomeFile, type HomeKind } from "../setup";
import { FieldError, PHOTO_TYPES, VIDEO_TYPES } from "./setup-parts";

export interface Waiting {
  readonly key: string;
  readonly url: string;
  readonly kind: HomeKind;
}

const WORDS = {
  photo: { legend: "Photos, 3 or more", add: "Add photos", example: "Living room", accept: PHOTO_TYPES },
  video: { legend: "Videos, if you have any", add: "Add videos", example: "Walk-through", accept: VIDEO_TYPES },
} as const;

function Picture({ kind, url, name }: { readonly kind: HomeKind; readonly url: string; readonly name: string }): ReactNode {
  return kind === "video" ? <video src={`${url}#t=0.1`} muted playsInline preload="metadata" aria-label={name} /> : <img src={url} alt={name} loading="lazy" decoding="async" />;
}

/** The photos or the videos of a property. The person names each one, and the script reads those names. */
export function HomeFiles({
  kind,
  files,
  waiting,
  names,
  error,
  onType,
  onNamed,
  onAdd,
  onRemove,
}: {
  readonly kind: HomeKind;
  readonly files: readonly HomeFile[];
  readonly waiting: readonly Waiting[];
  readonly names: Readonly<Record<string, string>>;
  readonly error?: string;
  readonly onType: (id: string, name: string) => void;
  readonly onNamed: (file: HomeFile) => void;
  readonly onAdd: (files: readonly File[]) => void;
  readonly onRemove: (file: HomeFile) => void;
}): ReactNode {
  const words = WORDS[kind];
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="bs-legend">
        {words.legend} <span>(please name each one)</span>
      </legend>
      <div className="bs-strip">
        {files.length + waiting.length > 0 ? (
          <ul className="bs-photos">
            {files.map((file, index) => {
              const name = names[file.id] ?? givenName(file.label);
              const called = name || `${kind} ${index + 1}`;
              return (
                <li key={file.id}>
                  <div className="bs-photo">
                    <Picture kind={kind} url={file.url} name={called} />
                    <button type="button" aria-label={`Remove ${called}`} onClick={() => onRemove(file)}>
                      <X className="size-4" aria-hidden />
                    </button>
                  </div>
                  <input
                    className="bs-photo-name"
                    aria-label={`Name of ${kind} ${index + 1}`}
                    aria-invalid={error && name.trim() === "" ? true : undefined}
                    placeholder={words.example}
                    maxLength={40}
                    value={name}
                    onChange={(event) => onType(file.id, event.target.value)}
                    onBlur={() => onNamed(file)}
                  />
                </li>
              );
            })}
            {waiting.map((item) => (
              <li key={item.key} aria-busy="true">
                <div className="bs-photo" data-waiting="true">
                  <Picture kind={kind} url={item.url} name="" />
                  <Spinner className="absolute size-5" />
                </div>
                <span>Adding</span>
              </li>
            ))}
          </ul>
        ) : null}
        {files.length + waiting.length < MAX_FILES[kind] ? (
          <label className="bs-photo-add" data-bad={error ? "true" : undefined}>
            <Plus className="size-5" aria-hidden />
            {files.length + waiting.length > 0 ? "Add" : words.add}
            <input
              type="file"
              multiple
              accept={words.accept}
              className="sr-only"
              aria-label={words.add}
              onChange={(event) => {
                onAdd([...(event.target.files ?? [])]);
                event.target.value = "";
              }}
            />
          </label>
        ) : null}
      </div>
      <FieldError>{error}</FieldError>
    </fieldset>
  );
}
