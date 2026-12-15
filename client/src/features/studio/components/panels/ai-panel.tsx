"use client";

import { ArrowUp, Lightbulb, Undo2 } from "@/components/icons";
import { useState, type FormEvent } from "react";

import { ErrorHelp } from "@/components/billing/error-help";
import { cn } from "@/lib/utils";

import { useAssistant } from "../../hooks/use-assistant";
import { selectProject, useStudio } from "../../store/editor-store";
import { RememberCard } from "./remember-card";
import { SceneCard } from "./scene-card";

const SUGGESTIONS = [
  "Watch my clip and tell me what happens",
  "Add the next scene",
  "Add a title at the start",
  "Cut the clip in half at the playhead",
  "Speed up the clip to 1.5x",
];

/** Brings the end of the chat into view. The end marker is keyed by the message count, so it runs when a message arrives. */
const scrollIntoView = (node: HTMLLIElement | null): void => node?.scrollIntoView({ block: "end" });

export function AiPanel() {
  const { messages, busy, error, errorCode, send, confirmScene, dismissScene, confirmRemember, dismissRemember, clear } = useAssistant();
  const [draft, setDraft] = useState("");
  // An AI change can be undone only while it is still the latest edit.
  const present = useStudio(selectProject);


  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const text = draft;
    setDraft("");
    void send(text);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-2 text-center">
            <Lightbulb className="size-7 text-primary" strokeWidth={1.5} aria-hidden />
            <p className="text-base font-medium text-ink">Edit by asking</p>
            <p className="text-sm text-ink-soft">Ask to cut, trim, add text, adjust speed, or generate a scene.</p>
            <div className="flex flex-wrap justify-center gap-1.5">
              {SUGGESTIONS.map((text) => (
                <button
                  key={text}
                  type="button"
                  onClick={() => void send(text)}
                  className="cursor-pointer rounded-full border border-hairline px-2.5 py-1 text-xs text-ink-soft transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-primary"
                >
                  {text}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ul aria-live="polite" className="space-y-3">
            {messages.map((m) => (
              <li key={m.id} className={cn("flex", m.role === "user" && "justify-end")}>
                {m.scene ? (
                  <SceneCard scene={m.scene} onConfirm={(imageMediaId) => void confirmScene(m.id, imageMediaId)} onDismiss={() => dismissScene(m.id)} />
                ) : m.remember ? (
                  <RememberCard proposal={m.remember} onSave={() => void confirmRemember(m.id)} onDismiss={() => dismissRemember(m.id)} />
                ) : (
                  <div className={cn("flex max-w-[90%] flex-col gap-1", m.role === "user" ? "items-end" : "items-start")}>
                    {/* guard-allow: no-black-action-buttons (your own chat bubble, not a button) */}
                    <p className={cn("whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm", m.role === "user" ? "bg-ink text-paper" : "bg-cloud text-ink")}>
                      {m.content}
                    </p>
                    {m.edited && m.edited === present ? (
                      <button type="button" onClick={() => useStudio.getState().undo()} className="inline-flex cursor-pointer items-center gap-1 px-1 text-xs text-ink-soft hover:text-ink">
                        <Undo2 className="size-3.5" aria-hidden />
                        Undo this change
                      </button>
                    ) : null}
                  </div>
                )}
              </li>
            ))}
            {busy ? <li className="text-sm text-ink-soft">Working…</li> : null}
            <li key={`end-${messages.length}-${busy}`} ref={scrollIntoView} aria-hidden />
          </ul>
        )}
      </div>
      {error ? (
        <p role="alert" className="shrink-0 px-3 pb-2 text-xs text-destructive">
          {error} <ErrorHelp code={errorCode} className="font-medium text-ink underline underline-offset-2" />
        </p>
      ) : null}
      <div className="shrink-0 p-2">
        <form
          onSubmit={submit}
          className="relative rounded-lg border border-hairline bg-canvas transition-colors focus-within:border-primary"
        >
          <label htmlFor="assistant-input" className="sr-only">
            Ask for an edit
          </label>
          <textarea
            id="assistant-input"
            value={draft}
            rows={2}
            maxLength={1000}
            placeholder="Ask for an edit"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            className="block max-h-40 min-h-16 w-full resize-none bg-transparent py-3 pl-3 pr-12 text-sm text-ink placeholder:text-ink-soft focus-visible:outline-none"
          />
          <button
            type="submit"
            disabled={busy || draft.trim() === ""}
            aria-label="Send"
            className="absolute bottom-2 right-2 inline-flex size-7 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowUp className="size-4" aria-hidden />
          </button>
        </form>
        {messages.length > 0 ? (
          <div className="mt-1.5 flex justify-end px-1 text-[11px] leading-4 text-ink-soft">
            <button type="button" onClick={clear} className="shrink-0 cursor-pointer hover:text-ink">
              Clear
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
