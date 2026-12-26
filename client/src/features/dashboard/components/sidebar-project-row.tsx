"use client";

import * as Dialog from "@radix-ui/react-dialog";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { CheckCircle2, CircleDashed, FileVideo, Loader2, MoreHorizontal } from "@/components/icons";
import { type Route } from "next";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";

import { deferWithUndo } from "@/components/ui/undo-toast";
import { type SidebarProject } from "@/lib/dashboard/data";
import { type RowStatus } from "@/lib/dashboard/generating";
import { cn } from "@/lib/utils";

import { deleteProject, renameProject } from "../project-actions";

export function SidebarProjectRow({
  item,
  status,
  onNavigate,
}: {
  item: SidebarProject;
  status?: RowStatus;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [renameOpen, setRenameOpen] = useState(false);
  const [title, setTitle] = useState(item.title);
  // What the row shows: the new name or the removal appear at once and are
  // undone if the server refuses them.
  const [shownTitle, setShownTitle] = useState(item.title);
  const [removed, setRemoved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const descriptionId = useId();
  const Icon = item.kind === "video" ? FileVideo : CircleDashed;

  async function rename(event: FormEvent<HTMLFormElement>): Promise<void> {
    if (item.kind === "draft") return;
    event.preventDefault();
    const previous = shownTitle;
    setError(null);
    setShownTitle(title.trim());
    setRenameOpen(false);
    const result = await renameProject(item.id, title);
    if (!result.ok) {
      setShownTitle(previous);
      setError(result.message);
      setRenameOpen(true);
      return;
    }
    router.refresh();
  }

  /** Hides the project at once and deletes it for real once Undo has had its window. */
  function remove(): void {
    if (item.kind === "draft") return;
    setError(null);
    setRemoved(true);
    // The open project is going away, so leave it now rather than sit on a page that will not load.
    if (pathname === item.href) router.push("/dashboard/new");
    deferWithUndo({
      message: `“${shownTitle}” deleted`,
      onUndo: () => setRemoved(false),
      commit: async () => {
        const result = await deleteProject(item.id);
        if (!result.ok) return `“${shownTitle}” could not be deleted, so it was put back. ${result.message}`;
        router.refresh();
        return null;
      },
    });
  }

  if (removed) return null;

  return (
    <li className="flex min-w-0 items-center gap-1">
      <Link
        href={item.href as Route}
        onClick={onNavigate}
        aria-current={pathname === item.href ? "page" : undefined}
        title={shownTitle}
        className={cn(
          "flex min-h-9 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
          pathname === item.href ? "bg-cloud font-medium text-ink" : "text-ink-soft hover:bg-cloud hover:text-ink",
        )}
      >
        {status?.kind === "generating" ? (
          <Loader2 className="size-3.5 shrink-0 animate-spin text-primary motion-reduce:animate-none" aria-hidden />
        ) : status?.kind === "done" ? (
          <CheckCircle2 className="size-3.5 shrink-0 text-success" aria-label="Ready" />
        ) : (
          <Icon className="size-3.5 shrink-0" aria-label={item.kind === "draft" ? "Unfinished" : undefined} aria-hidden={item.kind !== "draft"} />
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate">{shownTitle}</span>
          {status?.kind === "generating" ? (
            <span className="flex items-center gap-2 pb-1 text-xs text-ink-soft">
              Generating…
              <span
                role="progressbar"
                aria-label={`${shownTitle} progress`}
                aria-valuenow={status.progress}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-1 min-w-8 flex-1 overflow-hidden rounded-full bg-hairline"
              >
                <span className="block h-full rounded-full bg-primary transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${Math.max(4, status.progress)}%` }} />
              </span>
            </span>
          ) : null}
        </span>
      </Link>
      {item.kind !== "draft" ? (
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button type="button" aria-label={`Actions for ${shownTitle}`} className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-cloud hover:text-ink focus-visible:bg-cloud focus-visible:text-ink focus-visible:outline-none pointer-coarse:size-11">
              <MoreHorizontal className="size-4" aria-hidden />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-36 rounded-lg border border-hairline bg-paper p-1 text-ink shadow-card">
              <DropdownMenu.Item onSelect={() => { setTitle(shownTitle); setError(null); setRenameOpen(true); }} className="cursor-pointer rounded-md px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-cloud">Rename</DropdownMenu.Item>
              <DropdownMenu.Item onSelect={() => remove()} className="cursor-pointer rounded-md px-2.5 py-2 text-sm text-destructive outline-none data-[highlighted]:bg-cloud">Delete</DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      ) : null}

      <Dialog.Root open={renameOpen} onOpenChange={setRenameOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
          <Dialog.Content aria-describedby={`${descriptionId}-rename`} className="fixed left-1/2 top-1/2 z-50 w-[min(420px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-hairline bg-paper p-5 shadow-card">
            <Dialog.Title className="text-base font-semibold text-ink">Rename project</Dialog.Title>
            <Dialog.Description id={`${descriptionId}-rename`} className="mt-1 text-sm text-ink-soft">Choose a name that is easy to find later.</Dialog.Description>
            <form onSubmit={(event) => void rename(event)} className="mt-4 space-y-3">
              <label className="block text-sm font-medium text-ink">
                Project name
                <input autoFocus value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} className="mt-1.5 h-10 w-full rounded-md border border-hairline bg-paper px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-primary" />
              </label>
              {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
              <div className="flex justify-end gap-2">
                <Dialog.Close asChild><button type="button" className="min-h-10 rounded-md px-3 text-sm text-ink hover:bg-cloud">Cancel</button></Dialog.Close>
                <button type="submit" disabled={title.trim() === ""} className="btn btn-primary btn-md">
                  Save name
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </li>
  );
}