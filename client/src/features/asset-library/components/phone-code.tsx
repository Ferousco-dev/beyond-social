"use client";

import { useRef, useState } from "react";

import { CircleCheck, Loader2, QrCode } from "@/components/icons";
import { useAttached } from "@/lib/hooks/use-attached";

import { clock } from "../media/voice-audio";
import { makePhoneLink, phoneLinkState } from "../phone/actions";
import { phoneLinkUrl, qrPath } from "../phone/link";

type Step =
  | { readonly kind: "idle" }
  | { readonly kind: "making" }
  | { readonly kind: "showing"; readonly url: string; readonly secondsLeft: number }
  | { readonly kind: "done" }
  | { readonly kind: "expired" }
  | { readonly kind: "failed"; readonly message: string };

const CHECK_EVERY = 3;

/**
 * Record on a phone instead: a QR code that opens a recording page on the
 * phone, for this voice only, for ten minutes, once. The computer waits and
 * shows the voice as soon as the phone saves it.
 */
export function PhoneCode({ label, onSaved }: { readonly label: string; readonly onSaved: () => void }) {
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const timer = useRef<number | null>(null);

  const stop = (): void => {
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
  };

  useAttached(root, () => stop);

  const make = async (): Promise<void> => {
    stop();
    setStep({ kind: "making" });
    const link = await makePhoneLink(label);
    if (link.status !== "ok") return setStep({ kind: "failed", message: link.message });
    const url = phoneLinkUrl(window.location.origin, link.secret);
    const ends = Date.parse(link.expiresAt);
    let ticks = 0;
    const tick = (): void => {
      ticks += 1;
      const secondsLeft = Math.max(0, Math.round((ends - Date.now()) / 1000));
      if (secondsLeft === 0) {
        stop();
        return setStep({ kind: "expired" });
      }
      setStep((current) => (current.kind === "showing" ? { ...current, secondsLeft } : current));
      if (ticks % CHECK_EVERY !== 0) return;
      void phoneLinkState(link.id).then((state) => {
        if (state.status !== "ok" || timer.current === null) return;
        if (state.state === "done") {
          stop();
          setStep({ kind: "done" });
          onSaved();
        }
        if (state.state === "expired") {
          stop();
          setStep({ kind: "expired" });
        }
      });
    };
    setStep({ kind: "showing", url, secondsLeft: Math.round((ends - Date.now()) / 1000) });
    timer.current = window.setInterval(tick, 1000);
  };

  return (
    <div ref={setRoot} className="flex min-h-32 flex-col items-center justify-center gap-3 rounded-xl border border-hairline px-4 py-5 text-center">
      {step.kind === "showing" ? (
        <>
          <QrImage url={step.url} />
          <p className="text-sm text-ink">Scan with your phone camera</p>
          <p className="text-xs tabular-nums text-ink-soft" aria-live="off">
            Works for {clock(step.secondsLeft)}
          </p>
        </>
      ) : step.kind === "done" ? (
        <p className="flex items-center gap-2 text-sm text-ink" role="status">
          <CircleCheck className="size-4 text-primary" aria-hidden />
          Saved from your phone
        </p>
      ) : (
        <>
          {step.kind === "expired" ? <p className="text-sm text-ink-soft">That code expired.</p> : null}
          {step.kind === "failed" ? (
            <p className="text-sm text-destructive" role="alert">
              {step.message}
            </p>
          ) : null}
          <button type="button" disabled={label.trim() === "" || step.kind === "making"} onClick={() => void make()} className="btn btn-primary btn-md">
            {step.kind === "making" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <QrCode className="size-4" aria-hidden />}
            {step.kind === "expired" ? "Make a new code" : "Show QR code"}
          </button>
          {label.trim() === "" ? <p className="text-xs text-ink-soft">Add a label first</p> : null}
        </>
      )}
    </div>
  );
}

function QrImage({ url }: { readonly url: string }) {
  const { size, d } = qrPath(url);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR code to record on your phone" className="size-44 rounded-lg bg-white" shapeRendering="crispEdges">
      <path d={d} fill="#0b1324" />
    </svg>
  );
}
