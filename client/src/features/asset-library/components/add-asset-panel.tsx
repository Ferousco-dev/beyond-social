"use client";

import { useId, useRef, useState } from "react";
import { Upload, X } from "@/components/icons";

import { Chip } from "@/components/ui/choice-chips";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";

import { FramePicker } from "./frame-picker";
import { PhoneCode } from "./phone-code";
import { VoiceRecorder } from "./voice-recorder";
import { VoiceScript } from "./voice-script";
import { toVoiceWav } from "../media/to-voice-wav";
import {
  ASSET_KINDS,
  KIND_META,
  planFile,
  type AssetKind,
  type LibraryGroup,
} from "../types";

type VoiceWay = "record" | "phone" | "upload";

/**
 * Adding one asset: what it is, a clear label, and the file. The label is
 * asked for up front because it is how the asset is found when making a video.
 */
export function AddAssetPanel({
  initialKind,
  lockKind = false,
  kinds = ASSET_KINDS,
  groups = [],
  initialGroupId = null,
  name = "",
  onAdd,
  onPhoneSaved,
  onClose,
}: {
  initialKind: AssetKind;
  /** Opened from a single kind's tab, so there is nothing to choose. */
  lockKind?: boolean;
  /** What can be added here, such as only a face or a voice for a person. */
  kinds?: readonly AssetKind[];
  groups?: readonly LibraryGroup[];
  /** Opened from a group, so the asset goes into it unless changed. */
  initialGroupId?: string | null;
  /** The person's first name, said in the words a voice reads. */
  name?: string;
  onAdd: (
    kind: AssetKind,
    label: string,
    file: File,
    groupId: string | null,
  ) => void;
  /** The phone saved a voice itself, so the library needs to show it. */
  onPhoneSaved: () => void;
  onClose: () => void;
}) {
  const labelId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<AssetKind>(initialKind);
  const [label, setLabel] = useState("");
  const [groupId, setGroupId] = useState<string | null>(initialGroupId);
  const [source, setSource] = useState<File | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [voiceWay, setVoiceWay] = useState<VoiceWay>("record");
  const [dragging, setDragging] = useState(false);
  const meta = KIND_META[kind];
  const plan = source ? planFile(kind, source) : null;
  const recording = kind === "voice" && voiceWay === "record";
  const byPhone = kind === "voice" && voiceWay === "phone";
  const ready = label.trim() !== "" && file !== null && !preparing;

  function reset(): void {
    setSource(null);
    setFile(null);
    setProblem(null);
  }

  function pick(next: File | undefined): void {
    if (!next) return;
    setSource(next);
    setProblem(null);
    const planned = planFile(kind, next);
    if (planned.use === "as-is") setFile(next);
    else setFile(null);
    if (planned.use === "refused") setProblem(planned.message);
    if (planned.use === "sound") {
      setPreparing(true);
      void toVoiceWav(next, next.name).then((made) => {
        setPreparing(false);
        if (made.ok) setFile(made.file);
        else setProblem(made.message);
      });
    }
    if (label.trim() === "")
      setLabel(
        next.name
          .replace(/\.[^.]+$/u, "")
          .replace(/[-_]+/gu, " ")
          .slice(0, 60),
      );
  }

  return (
    <section
      aria-label="Add an asset"
      className="rounded-2xl bg-paper p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-ink">
            Add {kind === "other" ? "an asset" : `a ${meta.singular}`}
          </h2>
          <p className="mt-0.5 text-xs text-ink-soft">{meta.hint}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-cloud hover:text-ink focus-visible:bg-cloud focus-visible:text-ink focus-visible:outline-none"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>

      {lockKind ? null : (
        <div
          className="mt-4 flex flex-wrap gap-2"
          role="group"
          aria-label="Kind"
        >
          {kinds.map((item) => (
            <Chip
              key={item}
              selected={kind === item}
              onClick={() => {
                setKind(item);
                reset();
              }}
            >
              {KIND_META[item].plural.replace(/s$/u, "")}
            </Chip>
          ))}
        </div>
      )}

      {kind === "voice" ? <VoiceScript name={name} /> : null}

      {kind === "voice" ? (
        <div
          className="mt-4 flex flex-wrap gap-2"
          role="group"
          aria-label="How to add your voice"
        >
          <Chip
            selected={voiceWay === "record"}
            onClick={() => {
              setVoiceWay("record");
              reset();
            }}
          >
            Record here
          </Chip>
          <Chip
            selected={voiceWay === "phone"}
            onClick={() => {
              setVoiceWay("phone");
              reset();
            }}
          >
            Scan a QR code with your phone
          </Chip>
          <Chip
            selected={voiceWay === "upload"}
            onClick={() => {
              setVoiceWay("upload");
              reset();
            }}
          >
            Upload a file
          </Chip>
        </div>
      ) : null}

      <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        {byPhone ? (
          <PhoneCode label={label} onSaved={onPhoneSaved} />
        ) : recording ? (
          <VoiceRecorder onRecorded={setFile} />
        ) : source && plan?.use === "frame" ? (
          <div className="flex flex-col gap-2">
            <FramePicker
              key={`${source.name}:${source.size}:${source.lastModified}`}
              video={source}
              onFrame={setFile}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="btn btn-ghost btn-sm self-start"
            >
              Choose another file
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              pick(event.dataTransfer.files[0]);
            }}
            className={cn(
              "flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center transition-colors focus-visible:outline-2 focus-visible:outline-primary",
              dragging
                ? "border-primary bg-primary/5"
                : "border-hairline hover:bg-cloud/60",
            )}
          >
            <Upload className="size-5 text-ink-soft" aria-hidden />
            {source ? (
              <span className="max-w-full truncate text-sm font-medium text-ink">
                {source.name}
              </span>
            ) : (
              <span className="text-sm text-ink">
                <span className="font-medium">Choose a file</span> or drop it
                here
              </span>
            )}
            <span
              className={cn(
                "text-xs",
                problem ? "text-destructive" : "text-ink-soft",
              )}
            >
              {problem ??
                (preparing
                  ? "Taking the sound out…"
                  : source
                    ? "Click to choose another"
                    : meta.formats)}
            </span>
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept={meta.accept}
          className="hidden"
          onChange={(event) => pick(event.target.files?.[0])}
        />

        <div className="flex flex-col gap-1.5">
          <label htmlFor={labelId} className="text-sm font-medium text-ink">
            Name
          </label>
          <input
            id={labelId}
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            maxLength={60}
            placeholder={meta.example}
            className="h-11 rounded-[10px] border border-hairline bg-paper px-3 text-sm text-ink placeholder:text-ink-soft focus:outline-none focus:border-ink/30"
          />
          {groups.length > 0 && !byPhone ? (
            <div className="mt-1 flex flex-col gap-1.5">
              <span className="text-sm font-medium text-ink">Group</span>
              <Select
                aria-label="Group"
                options={[
                  { value: "", label: "No group" },
                  ...groups.map((g) => ({ value: g.id, label: g.name })),
                ]}
                value={groupId ?? ""}
                onValueChange={(next) => setGroupId(next === "" ? null : next)}
              />
            </div>
          ) : null}
          {byPhone ? null : (
            <button
              type="button"
              disabled={!ready}
              onClick={() => {
                if (file) onAdd(kind, label.trim(), file, groupId);
              }}
              className="btn btn-primary btn-md mt-auto"
            >
              Add
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
