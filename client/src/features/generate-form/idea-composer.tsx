"use client";

import { Film, ImageIcon, Loader2, Plus, X } from "@/components/icons";
import Image from "next/image";
import { useRef, useState, type KeyboardEvent } from "react";

import { uploadGroupFile } from "@/features/asset-groups/upload";
import { standardType } from "@/lib/file-type";
import { cn } from "@/lib/utils";

import { attachmentKind, attachmentProblem, MAX_ATTACHMENTS, type IdeaAttachment } from "./attachments.ts";

interface Uploading {
  readonly key: string;
  readonly kind: IdeaAttachment["kind"];
  readonly name: string;
  readonly bytes: number;
  readonly preview: string;
}

/** Local previews of files added on this visit. After a reload a file shows as its icon and name. */
const previews = new Map<string, string>();

/**
 * The idea box with a + to add photos or videos, like a chat composer. Files
 * upload as soon as they are picked; the AI looks at each one when it writes
 * the video, and a photo can become the video's first frame.
 */
export function IdeaComposer({
  id,
  value,
  onChange,
  attachments,
  onAttachmentsChange,
  onUploadingChange,
  placeholder,
  rows = 3,
  maxLength,
  invalid = false,
  autoFocus = false,
  label,
  dataTour,
  onKeyDown,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  attachments: readonly IdeaAttachment[];
  onAttachmentsChange: (attachments: IdeaAttachment[]) => void;
  onUploadingChange?: (uploading: boolean) => void;
  placeholder: string;
  rows?: number;
  maxLength: number;
  invalid?: boolean;
  autoFocus?: boolean;
  label: string;
  dataTour?: string;
  onKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<readonly Uploading[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const latest = useRef(attachments);
  latest.current = attachments;

  function track(next: readonly Uploading[]): void {
    setUploading(next);
    onUploadingChange?.(next.length > 0);
  }

  async function add(files: FileList | null): Promise<void> {
    if (!files) return;
    setProblem(null);
    let started: Uploading[] = [...uploading];
    for (const file of Array.from(files)) {
      const type = standardType(file.type, file.name);
      const reason = attachmentProblem({ type, size: file.size }, [...latest.current, ...started]);
      const kind = attachmentKind(type);
      if (reason !== null || kind === null) {
        setProblem(reason);
        continue;
      }
      const entry: Uploading = { key: crypto.randomUUID(), kind, name: file.name, bytes: file.size, preview: URL.createObjectURL(file) };
      started = [...started, entry];
      track(started);
      void uploadGroupFile(file).then((result) => {
        started = started.filter((item) => item.key !== entry.key);
        track(started);
        if (result.status !== "ok") {
          URL.revokeObjectURL(entry.preview);
          setProblem(`${file.name} could not be added. ${result.message}`);
          return;
        }
        previews.set(result.mediaId, entry.preview);
        onAttachmentsChange([...latest.current, { mediaId: result.mediaId, kind, name: file.name, bytes: file.size }]);
      });
    }
  }

  function remove(mediaId: string): void {
    const preview = previews.get(mediaId);
    if (preview) URL.revokeObjectURL(preview);
    previews.delete(mediaId);
    setProblem(null);
    onAttachmentsChange(latest.current.filter((item) => item.mediaId !== mediaId));
  }

  const full = attachments.length + uploading.length >= MAX_ATTACHMENTS;
  const empty = attachments.length === 0 && uploading.length === 0;

  return (
    <div className="flex flex-col gap-1.5">
      <div
        className={cn(
          "flex flex-col rounded-xl border bg-paper transition-colors focus-within:border-ink/30 focus-within:ring-4 focus-within:ring-ink/5",
          invalid ? "border-destructive" : "border-hairline",
        )}
      >
        {empty ? null : (
          <ul aria-label="Attached files" className="flex flex-wrap gap-2 px-3 pt-3">
            {attachments.map((item) => (
              <FileTile key={item.mediaId} kind={item.kind} name={item.name} preview={previews.get(item.mediaId)} onRemove={() => remove(item.mediaId)} />
            ))}
            {uploading.map((item) => (
              <FileTile key={item.key} kind={item.kind} name={item.name} preview={item.preview} busy />
            ))}
          </ul>
        )}
        <textarea
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          rows={rows}
          maxLength={maxLength}
          autoFocus={autoFocus}
          placeholder={placeholder}
          aria-label={label}
          aria-invalid={invalid}
          data-tour={dataTour}
          className="field-sizing-content min-h-16 w-full resize-none bg-transparent px-3 pt-2.5 text-sm leading-6 text-ink placeholder:text-ink-soft/70 focus:outline-none"
        />
        <div className="flex items-center gap-2 px-2 pb-2">
          <button
            type="button"
            onClick={() => picker.current?.click()}
            disabled={full}
            aria-label="Add a photo or video"
            title={full ? `You can add up to ${MAX_ATTACHMENTS} files` : "Add a photo or video"}
            className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-hairline bg-paper text-ink-soft transition-colors hover:border-ink/30 hover:text-ink focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="size-4" aria-hidden />
          </button>
          <span className="text-xs text-ink-soft">
            {empty ? "Add a photo or video of your product, yourself or your place" : uploading.length > 0 ? "Adding your files…" : "These are looked at when your video is written"}
          </span>
          <input
            ref={picker}
            type="file"
            accept="image/*,video/*"
            multiple
            hidden
            onChange={(event) => {
              void add(event.target.files);
              event.target.value = "";
            }}
          />
        </div>
      </div>
      {problem ? (
        <p role="alert" className="text-xs text-destructive">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

function FileTile({ kind, name, preview, busy = false, onRemove }: { kind: IdeaAttachment["kind"]; name: string; preview?: string; busy?: boolean; onRemove?: () => void }) {
  const Icon = kind === "video" ? Film : ImageIcon;
  return (
    <li className="relative size-16 shrink-0 overflow-hidden rounded-lg border border-hairline bg-canvas" title={name}>
      {preview && kind === "image" ? (
        <Image src={preview} alt={name} fill unoptimized sizes="64px" className="object-cover" />
      ) : preview ? (
        <video src={preview} muted playsInline preload="metadata" aria-label={name} className="size-full object-cover" />
      ) : (
        <span className="flex size-full flex-col items-center justify-center gap-0.5 px-1 text-ink-soft">
          <Icon className="size-4" aria-hidden />
          <span className="w-full truncate text-center text-[10px]">{name}</span>
        </span>
      )}
      {kind === "video" && preview ? (
        <span className="absolute bottom-1 left-1 inline-flex rounded bg-paper/85 p-0.5 text-ink">
          <Film className="size-3" aria-hidden />
        </span>
      ) : null}
      {busy ? (
        <span className="absolute inset-0 flex items-center justify-center bg-paper/60">
          <Loader2 className="size-4 animate-spin text-ink motion-reduce:animate-none" aria-label={`Adding ${name}`} />
        </span>
      ) : null}
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${name}`}
          className="absolute right-1 top-1 inline-flex size-5 cursor-pointer items-center justify-center rounded-full border border-hairline bg-paper text-ink shadow-sm hover:text-destructive focus-visible:outline-2 focus-visible:outline-primary"
        >
          <X className="size-3" aria-hidden />
        </button>
      ) : null}
    </li>
  );
}
