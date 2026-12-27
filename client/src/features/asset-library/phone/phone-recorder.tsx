"use client";

import { useState, useSyncExternalStore } from "react";

import { CircleCheck, Loader2 } from "@/components/icons";

import { VoiceRecorder } from "../components/voice-recorder";
import { LongVoiceProvider } from "../long-voice";
import { VoiceScript } from "../components/voice-script";
import { openPhoneLink, type PhoneOpen } from "./actions";
import { secretFromHash } from "./link";
import { sendPhoneRecording } from "./upload";

type Sending = { readonly kind: "idle" } | { readonly kind: "sending" } | { readonly kind: "sent" } | { readonly kind: "failed"; readonly message: string };

const subscribe = (change: () => void): (() => void) => {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
};

const opened = new Map<string, Promise<PhoneOpen>>();
const openOnce = (secret: string): Promise<PhoneOpen> => {
  const known = opened.get(secret);
  if (known) return known;
  const next = openPhoneLink(secret);
  opened.set(secret, next);
  return next;
};

/** The phone side of a QR code: the script, the recorder, and one save. */
export function PhoneRecorder() {
  const secret = useSyncExternalStore(
    subscribe,
    () => secretFromHash(window.location.hash),
    () => undefined,
  );
  const [link, setLink] = useState<{ readonly secret: string; readonly result: PhoneOpen } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState<Sending>({ kind: "idle" });

  if (secret && link?.secret !== secret) {
    void openOnce(secret).then((result) => setLink({ secret, result }));
  }

  if (secret === undefined) return <Opening />;
  if (secret === null) return <Notice text="This link is not complete. Scan the QR code on your computer again." />;
  if (!link || link.secret !== secret) return <Opening />;
  if (link.result.status !== "ok") return <Notice text={link.result.message} />;

  if (sending.kind === "sent") {
    return (
      <div className="flex flex-col items-start gap-2" role="status">
        <CircleCheck className="size-6 text-primary" aria-hidden />
        <h1 className="text-lg font-semibold text-ink">Saved</h1>
        <p className="text-sm text-ink-soft">“{link.result.label}” is in your library. You can go back to your computer.</p>
      </div>
    );
  }

  const send = async (): Promise<void> => {
    if (!file) return;
    setSending({ kind: "sending" });
    const sent = await sendPhoneRecording(secret, file);
    setSending(sent.status === "ok" ? { kind: "sent" } : { kind: "failed", message: sent.message });
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold text-ink">{link.result.label}</h1>
      <VoiceScript />
      <LongVoiceProvider on={link.result.longVoice}>
        <VoiceRecorder onRecorded={setFile} />
      </LongVoiceProvider>
      {sending.kind === "failed" ? (
        <p className="text-sm text-destructive" role="alert">
          {sending.message}
        </p>
      ) : null}
      <button type="button" disabled={!file || sending.kind === "sending"} onClick={() => void send()} className="btn btn-primary btn-md">
        {sending.kind === "sending" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        Save to my library
      </button>
    </div>
  );
}

function Opening() {
  return (
    <p className="flex items-center gap-2 text-sm text-ink-soft" role="status">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      Opening…
    </p>
  );
}

function Notice({ text }: { readonly text: string }) {
  return (
    <p className="text-sm text-ink" role="alert">
      {text}
    </p>
  );
}
