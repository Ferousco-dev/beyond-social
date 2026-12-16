"use client";

import { useRef, useState, type ClipboardEvent, type DragEvent, type ReactNode } from "react";

import { HeadingThree, HeadingTwo, ImageIcon, LinkIcon, ListBullets, ListNumbers, QuoteMark, TextBold, TextItalic } from "@/components/icons";
import { cn } from "@/lib/utils";

import { altFromFile, applyFormat, insertPicture, type Edit, type Format } from "../editor-format";
import { readingMinutes } from "../markdown";
import { PICTURE_TYPES, uploadBlogPicture } from "../upload";
import { MarkdownView } from "./markdown-view";

const TOOLS: readonly { readonly format: Format; readonly label: string; readonly Icon: (props: { className?: string }) => ReactNode }[] = [
  { format: "h2", label: "Heading", Icon: HeadingTwo },
  { format: "h3", label: "Small heading", Icon: HeadingThree },
  { format: "bold", label: "Bold", Icon: TextBold },
  { format: "italic", label: "Italic", Icon: TextItalic },
  { format: "link", label: "Link", Icon: LinkIcon },
  { format: "bullets", label: "Bulleted list", Icon: ListBullets },
  { format: "numbers", label: "Numbered list", Icon: ListNumbers },
  { format: "quote", label: "Quote", Icon: QuoteMark },
];

const TOOL = "inline-flex size-9 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-cloud hover:text-ink disabled:opacity-40";

/** The post's text: write with a toolbar, drop or paste pictures in, and see it as readers will. */
export function PostBodyEditor({ value, onChange, onError }: { readonly value: string; readonly onChange: (value: string) => void; readonly onError: (message: string) => void }): ReactNode {
  const area = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [uploading, setUploading] = useState(0);

  function commit(edit: Edit): void {
    onChange(edit.value);
    requestAnimationFrame(() => {
      area.current?.focus();
      area.current?.setSelectionRange(edit.start, edit.end);
    });
  }

  function format(kind: Format): void {
    const el = area.current;
    if (!el) return;
    commit(applyFormat(el.value, el.selectionStart, el.selectionEnd, kind));
  }

  async function addPictures(files: readonly File[]): Promise<void> {
    const pictures = files.filter((file) => file.type.startsWith("image/"));
    if (pictures.length === 0) return;
    setTab("write");
    for (const file of pictures) {
      setUploading((count) => count + 1);
      const result = await uploadBlogPicture(file);
      setUploading((count) => count - 1);
      if (!result.ok) {
        onError(result.message);
        continue;
      }
      const el = area.current;
      const at = el ? el.selectionEnd : value.length;
      commit(insertPicture(el ? el.value : value, at, result.src, altFromFile(file.name)));
    }
  }

  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>): void {
    const files = [...event.clipboardData.files];
    if (files.some((file) => file.type.startsWith("image/"))) {
      event.preventDefault();
      void addPictures(files);
    }
  }

  function onDrop(event: DragEvent<HTMLTextAreaElement>): void {
    const files = [...event.dataTransfer.files];
    if (files.length > 0) {
      event.preventDefault();
      void addPictures(files);
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-hairline bg-paper">
      <div className="flex flex-wrap items-center gap-1 border-b border-hairline px-2 py-1.5">
        <div className="flex rounded-full bg-cloud p-0.5" role="tablist" aria-label="Write or preview">
          {(["write", "preview"] as const).map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={tab === name}
              onClick={() => setTab(name)}
              className={cn("h-8 rounded-full px-3.5 text-[13px] font-semibold capitalize transition-colors", tab === name ? "bg-paper text-ink shadow-sm" : "text-ink-soft hover:text-ink")}
            >
              {name}
            </button>
          ))}
        </div>
        <span className="mx-1 h-5 w-px bg-hairline" aria-hidden />
        {TOOLS.map(({ format: kind, label, Icon }) => (
          <button key={kind} type="button" title={label} aria-label={label} disabled={tab !== "write"} onClick={() => format(kind)} className={TOOL}>
            <Icon className="size-[18px]" />
          </button>
        ))}
        <button type="button" title="Picture" aria-label="Add a picture" disabled={tab !== "write"} onClick={() => picker.current?.click()} className={TOOL}>
          <ImageIcon className="size-[18px]" />
        </button>
        <input
          ref={picker}
          type="file"
          multiple
          accept={PICTURE_TYPES.join(",")}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            void addPictures([...(event.target.files ?? [])]);
            event.target.value = "";
          }}
        />
        <span className="ml-auto pr-2 text-xs font-medium text-ink-soft" aria-live="polite">
          {uploading > 0 ? "Uploading picture…" : `${readingMinutes(value)} min read`}
        </span>
      </div>

      {tab === "write" ? (
        <textarea
          ref={area}
          id="blog-content"
          name="content"
          aria-label="Post text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onPaste={onPaste}
          onDrop={onDrop}
          rows={22}
          placeholder={"Start writing. Use the buttons above, or drop a picture in."}
          className="block min-h-[28rem] w-full resize-y bg-transparent px-5 py-4 text-[15.5px] leading-7 text-ink placeholder:text-ink-soft focus:outline-none"
        />
      ) : (
        <div className="min-h-[28rem] bg-canvas px-5 py-8 sm:px-10">
          {value.trim() === "" ? <p className="text-sm text-ink-soft">Nothing written yet.</p> : <MarkdownView source={value} />}
        </div>
      )}
    </div>
  );
}
