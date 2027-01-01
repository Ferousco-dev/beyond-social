"use client";

import { useCallback, useRef, useState } from "react";

import { useOnMount } from "@/lib/hooks/use-page-effects";

import { saveMemory } from "@/features/memory/actions";
import { creditsChanged } from "@/features/billing/live-balance";
import { waitForJob } from "@/lib/go-api/wait-for-job";
import { notify } from "@/components/ui/undo-toast";

import { adoptVideo, askAssistant, quoteScene, resolveMediaUrls, sceneStatus, watchClip } from "@/lib/parallel-calls/calls";
import { jobSettled } from "../core/job-state.ts";
import { startScene } from "../assist-actions";
import { spokenPrompt } from "@/features/generate-form/long-video";
import { secondsToSay } from "../core/scene-words.ts";
import { applyOperations, type Request, type SceneRequest } from "../core/assist.ts";
import { describeProject } from "../core/describe.ts";
import { replyRuns } from "../core/reply-runs.ts";
import { locate } from "../core/find.ts";
import { type SceneLook } from "../core/scene-person.ts";
import { type Project } from "../core/types.ts";
import { makeId } from "../lib/format";
import { mediaId, resolveSrc } from "../lib/media-ref";
import { captionWholeVideo } from "../lib/caption-video";
import { placeGeneratedVideo } from "../lib/place-generated";
import { onSayThis } from "../lib/say-this-bus";
import { useStudio } from "../store/editor-store";
import { EDITOR_JOB_WAIT_MS } from "../core/job-timing.ts";

export interface SceneProposal extends SceneRequest {
  /** What it will cost, or null if the price could not be read. */
  readonly credits: number | null;
  /** The price is being read again after a change. */
  readonly pricing?: boolean;
  readonly state: "ready" | "working" | "done" | "failed" | "dismissed";
  readonly message?: string;
  readonly code?: string;
}

/** A fact the assistant suggests keeping. Nothing is saved until the user agrees. */
export interface RememberProposal {
  readonly fact: string;
  readonly state: "ready" | "saving" | "saved" | "dismissed" | "failed";
  readonly message?: string;
}

/** The assistant asks to watch a clip. Watching costs credits, so it waits for the person to agree. */
export interface WatchProposal {
  readonly itemId: string;
  readonly state: "ready" | "working" | "done" | "dismissed";
}

interface AssistantMessage {
  readonly id: string;
  readonly role: "user" | "assistant";
  readonly content: string;
  readonly scene?: SceneProposal;
  readonly remember?: RememberProposal;
  readonly watch?: WatchProposal;
  /** The project right after this reply's edits, so they can be undone while nothing else has changed. */
  readonly edited?: Project;
}

const HISTORY_TURNS = 10;

interface Assistant {
  messages: readonly AssistantMessage[];
  busy: boolean;
  error: string | null;
  errorCode: string | undefined;
  send: (text: string) => Promise<void>;
  editScene: (id: string, words: { readonly prompt: string; readonly says: string }) => Promise<void>;
  confirmScene: (id: string, look: SceneLook) => Promise<void>;
  dismissScene: (id: string) => void;
  confirmRemember: (id: string) => Promise<void>;
  dismissRemember: (id: string) => void;
  confirmWatch: (id: string) => Promise<void>;
  dismissWatch: (id: string) => void;
  /** Drops the reply on its way, so it never changes the video. */
  stop: () => void;
}

export function useAssistant(): Assistant {
  const [messages, setMessages] = useState<readonly AssistantMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | undefined>(undefined);
  const alive = useRef(true);
  const runs = useRef(replyRuns()).current;
  useOnMount(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  });

  const add = useCallback((message: Omit<AssistantMessage, "id">): string => {
    const id = makeId();
    setMessages((current) => [...current, { id, ...message }]);
    return id;
  }, []);
  const patchScene = useCallback((id: string, patch: Partial<SceneProposal>): void => {
    setMessages((current) => current.map((m) => (m.id === id && m.scene ? { ...m, scene: { ...m.scene, ...patch } } : m)));
  }, []);

  const patchRemember = useCallback((id: string, patch: Partial<RememberProposal>): void => {
    setMessages((current) => current.map((m) => (m.id === id && m.remember ? { ...m, remember: { ...m.remember, ...patch } } : m)));
  }, []);

  const patchWatch = useCallback((id: string, patch: Partial<WatchProposal>): void => {
    setMessages((current) => current.map((m) => (m.id === id && m.watch ? { ...m, watch: { ...m.watch, ...patch } } : m)));
  }, []);

  const confirmRemember = useCallback(
    async (id: string): Promise<void> => {
      const fact = messages.find((m) => m.id === id)?.remember?.fact;
      if (!fact) return;
      patchRemember(id, { state: "saving", message: undefined });
      const saved = await saveMemory(fact);
      patchRemember(id, saved.ok ? { state: "saved" } : { state: "failed", message: saved.message });
    },
    [messages, patchRemember],
  );

  const watch = useCallback(
    async (itemId: string): Promise<void> => {
      const { history, mediaUrls, setClipNote } = useStudio.getState();
      const item = locate(history.present, itemId)?.item;
      let url = item && "src" in item ? resolveSrc(item.src, mediaUrls) : "";
      if (!url.startsWith("https://") && item && "src" in item) {
        const id = mediaId(item.src);
        if (id) {
          const links = await resolveMediaUrls([id]);
          url = links[id]?.url ?? "";
        }
      }
      if (!url.startsWith("https://")) return void add({ role: "assistant", content: "That clip is not ready to watch yet. Try again in a moment." });
      const result = await watchClip(url);
      if (!result.ok) return void add({ role: "assistant", content: result.message });
      setClipNote(itemId, result.notes.slice(0, 1200));
      add({ role: "assistant", content: `I watched it:\n${result.notes}` });
    },
    [add],
  );

  const propose = useCallback(
    async ({ prompt, seconds, asked, says, onCamera, replaces }: SceneRequest): Promise<void> => {
      const credits = await quoteScene(seconds, says !== "");
      add({ role: "assistant", content: "", scene: { prompt, seconds, ...(asked === undefined ? {} : { asked }), says, ...(onCamera === undefined ? {} : { onCamera }), ...(replaces ? { replaces } : {}), credits, state: "ready" } });
    },
    [add],
  );

  /** Keeps what the person changed on the card. Talking and length are what a clip costs, so its price is read again when either changes. */
  const editScene = useCallback(
    async (id: string, words: { readonly prompt: string; readonly says: string }): Promise<void> => {
      const scene = messages.find((m) => m.id === id)?.scene;
      if (!scene || scene.state !== "ready") return;
      const says = words.says.trim();
      const seconds = scene.replaces ? scene.seconds : secondsToSay(says, scene.asked ?? scene.seconds);
      const same = seconds === scene.seconds && (says !== "") === (scene.says !== "") && scene.credits !== null;
      const turnedOn = scene.says === "" && says !== "" ? { onCamera: true } : {};
      patchScene(id, { prompt: words.prompt.trim(), says, seconds, ...turnedOn, ...(same ? {} : { credits: null, pricing: true }) });
      if (!same) patchScene(id, { credits: await quoteScene(seconds, says !== ""), pricing: false });
    },
    [messages, patchScene],
  );

  useOnMount(() => onSayThis((request) => void propose(request)));

  const askToWatch = useCallback(
    (itemId: string): void => void add({ role: "assistant", content: "", watch: { itemId, state: "ready" } }),
    [add],
  );

  const confirmWatch = useCallback(
    async (id: string): Promise<void> => {
      const proposal = messages.find((m) => m.id === id)?.watch;
      if (!proposal || proposal.state !== "ready") return;
      patchWatch(id, { state: "working" });
      try {
        await watch(proposal.itemId);
      } finally {
        creditsChanged();
        patchWatch(id, { state: "done" });
      }
    },
    [messages, patchWatch, watch],
  );

  const handle = useCallback(
    async (request: Request, wanted: () => boolean): Promise<void> => {
      if (request.kind === "watch") return askToWatch(request.itemId);
      if (request.kind === "scene") return propose(request);
      const made = await captionWholeVideo(useStudio.getState().history.present, () => undefined, wanted);
      if (made.kind === "done" || made.kind === "failed") add({ role: "assistant", content: made.message });
    },
    [add, askToWatch, propose],
  );

  const send = useCallback(
    async (text: string): Promise<void> => {
      const message = text.trim();
      if (!message || busy) return;
      setError(null);
      setErrorCode(undefined);
      setBusy(true);
      useStudio.getState().startChat();
      const ticket = runs.start();
      const history = messages
        .filter((m) => m.content)
        .slice(-HISTORY_TURNS)
        .map((m) => ({ role: m.role, content: m.content.slice(0, 1000) }));
      add({ role: "user", content: message });
      const { history: h, currentTime, clipNotes, selection } = useStudio.getState();
      const result = await askAssistant({ message, history, state: describeProject(h.present, currentTime, clipNotes, null, selection), projectId: useStudio.getState().projectId ?? undefined }).catch(
        () => ({ ok: false as const, message: "Could not reach the assistant. Check your connection and try again.", code: undefined }),
      );
      creditsChanged();
      if (!runs.wanted(ticket)) return;
      if (!result.ok) {
        setBusy(false);
        setErrorCode(result.code);
        return setError(result.message);
      }

      // Edits apply together as one undo step, to whatever the project is now.
      const store = useStudio.getState();
      let summary = result.reply;
      const applied = applyOperations(store.history.present, result.operations, makeId);
      const changed = applied.project !== store.history.present;
      if (changed) store.edit(() => ({ ok: true, value: applied.project }));
      if (applied.seek !== null) store.seek(applied.seek);
      if (applied.failures.length > 0) summary += ` (${applied.failures.length} of ${result.operations.length} changes could not be made: ${applied.failures[0]})`;
      if (summary) add({ role: "assistant", content: summary, ...(changed ? { edited: useStudio.getState().history.present } : {}) });
      if (result.remember) add({ role: "assistant", content: "", remember: { fact: result.remember, state: "ready" } });
      try {
        for (const request of applied.requests) {
          if (!runs.wanted(ticket)) return;
          await handle(request, () => runs.wanted(ticket));
        }
      } catch {
        if (runs.wanted(ticket)) setError("Something did not finish. Check your connection and try again.");
      }
      if (runs.wanted(ticket)) setBusy(false);
    },
    [messages, busy, add, handle, runs],
  );

  const confirmScene = useCallback(
    async (id: string, look: SceneLook): Promise<void> => {
      const scene = messages.find((m) => m.id === id)?.scene;
      if (!scene || scene.state !== "ready" || scene.credits === null || scene.prompt === "") return;
      patchScene(id, { state: "working", message: undefined });
      // The message id doubles as the idempotency key, so a double press makes one scene.
      const started = await startScene({
        prompt: scene.says ? spokenPrompt(scene.prompt, scene.says) : scene.prompt,
        seconds: scene.seconds,
        key: `scene-${id}`,
        sound: scene.says !== "",
        ...look,
        placeMediaIds: look.placeMediaIds ? [...look.placeMediaIds] : undefined,
      });
      creditsChanged();
      if (!started.ok) return patchScene(id, { state: "failed", message: started.message, code: started.code });

      const status = await waitForJob({
        jobId: started.jobId,
        check: () => sceneStatus(started.jobId),
        isDone: (s) => jobSettled(s.state),
        timeoutMs: EDITOR_JOB_WAIT_MS,
        alive: () => alive.current,
      });
      if (status === null) {
        if (alive.current) patchScene(id, { state: "failed", message: "This is taking longer than usual. It will appear in Projects when it finishes." });
        return;
      }
      if (status.state === "failed" || status.state === "error") {
        creditsChanged();
        return patchScene(id, { state: "failed", message: status.message });
      }
      if (status.state !== "done") return;
      // The provider's link expires and cannot be exported from, so the clip is copied first.
      const copied = await adoptVideo(started.jobId);
      if (!copied.ok) return patchScene(id, { state: "failed", message: copied.message, code: copied.code });
      const placed = placeGeneratedVideo(copied.mediaId, scene.seconds, "AI scene", 1, scene.says ? true : undefined, scene.replaces);
      if (placed.error) return patchScene(id, { state: "failed", message: placed.error });
      patchScene(id, { state: "done" });
      notify(scene.replaces ? "Scene ready. It took the old one's place." : "Scene ready. It is at the end of your timeline.");
    },
    [messages, patchScene],
  );

  return {
    messages,
    busy,
    error,
    errorCode,
    send,
    editScene,
    confirmScene,
    dismissScene: (id) => patchScene(id, { state: "dismissed" }),
    confirmRemember,
    dismissRemember: (id) => patchRemember(id, { state: "dismissed" }),
    confirmWatch,
    dismissWatch: (id) => patchWatch(id, { state: "dismissed" }),
    stop: () => {
      if (!busy) return;
      runs.stop();
      setBusy(false);
      add({ role: "assistant", content: "Stopped." });
    },
  };
}
