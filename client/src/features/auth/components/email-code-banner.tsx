"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";

import { X } from "@/components/icons";
import { Spinner } from "@/components/ui/spinner";
import { creditsChanged } from "@/features/billing/live-balance";
import { useWindowEvent } from "@/lib/hooks/use-event";
import { cn } from "@/lib/utils";

import { confirmEmailAction, sendEmailCodeAction } from "../actions";
import { EMAIL_CODE_EVENT } from "../email-code";
import { OtpInput } from "./otp-input";

const CODE_LENGTH = 6;

/**
 * A small floating note until the person types the code we emailed, and the box they type
 * it in. Pressing Generate opens the same box, over the page, so nothing they
 * wrote is lost.
 */
export function EmailCodeBanner({ email, verified, overHeader = false }: { readonly email: string; readonly verified: boolean; /** Sits on the top bar, for a page whose top bar is empty in the middle. */ readonly overHeader?: boolean }): ReactNode {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState<{ readonly bad: boolean; readonly text: string } | null>(null);
  const [checking, startChecking] = useTransition();
  const [sending, startSending] = useTransition();
  const proven = verified || done;

  useWindowEvent(EMAIL_CODE_EVENT, (event) => {
    if (proven && !event.detail.certain) return;
    event.preventDefault();
    setOpen(true);
  });

  function send(): void {
    setNotice(null);
    startSending(async () => {
      const result = await sendEmailCodeAction().catch(() => null);
      setNotice(
        result?.status === "success"
          ? { bad: false, text: "Sent. Check your inbox." }
          : { bad: true, text: result?.message ?? "We could not send the code. Check your connection and try again." },
      );
    });
  }

  function type(next: string): void {
    setCode(next);
    setNotice(null);
    if (next.length !== CODE_LENGTH || checking) return;
    startChecking(async () => {
      const result = await confirmEmailAction({ code: next }).catch(() => null);
      if (result?.status !== "success") {
        setCode("");
        setNotice({ bad: true, text: result?.message ?? "We could not check the code. Check your connection and try again." });
        return;
      }
      setDone(true);
      setOpen(false);
      creditsChanged();
      router.refresh();
    });
  }

  return (
    <>
      {proven ? null : (
        <div
          role="status"
          className={cn(
            "fixed left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-full border border-hairline bg-paper py-1 pl-4 pr-1 text-[13px] font-medium text-ink shadow-[0_8px_28px_-8px_rgb(0_0_0/0.28)] animate-in fade-in-0 slide-in-from-top-4 duration-300 motion-reduce:animate-none",
            overHeader ? "top-[calc(env(safe-area-inset-top)+3.5rem)] sm:top-[calc(env(safe-area-inset-top)+0.375rem)] lg:left-[calc(50%+var(--sidebar-w,276px)/2)]" : "top-[calc(env(safe-area-inset-top)+4rem)]",
          )}
        >
          Check your inbox for your code
          <button type="button" onClick={() => setOpen(true)} className="btn btn-primary btn-sm">
            Enter code
          </button>
        </div>
      )}
      <Dialog.Root
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          setCode("");
          setNotice(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/50 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
          <Dialog.Content
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              if (event.currentTarget instanceof HTMLElement) event.currentTarget.querySelector("input")?.focus();
            }}
            className="fixed left-1/2 top-1/2 z-[60] w-[min(400px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-hairline bg-paper p-6 text-ink shadow-2xl focus:outline-none"
          >
            <Dialog.Close asChild>
              <button type="button" aria-label="Close" className="absolute right-2.5 top-2.5 inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-cloud hover:text-ink focus-visible:bg-cloud focus-visible:text-ink focus-visible:outline-none pointer-coarse:size-11">
                <X className="size-[18px]" aria-hidden />
              </button>
            </Dialog.Close>
            <Dialog.Title className="text-lg font-semibold tracking-tight">Enter your code</Dialog.Title>
            <Dialog.Description className="mb-5 mt-1 text-sm text-ink-soft">
              We sent it to <span className="break-all font-medium text-ink">{email}</span>
            </Dialog.Description>
            <OtpInput value={code} onChange={type} disabled={checking} length={CODE_LENGTH} />
            <div className="mt-4 flex min-h-8 items-center justify-between gap-3">
              <p role={notice?.bad ? "alert" : "status"} className={notice?.bad ? "text-sm text-destructive" : "text-sm text-ink-soft"}>
                {checking ? <Spinner className="size-4" /> : (notice?.text ?? "")}
              </p>
              <button type="button" onClick={send} disabled={sending || checking} className="btn btn-ghost btn-sm shrink-0">
                {sending ? "Sending…" : "Send again"}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
