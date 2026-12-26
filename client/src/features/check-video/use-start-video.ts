"use client";

import { type Route } from "next";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { askForEmailCode, needsEmailCode } from "@/features/auth/email-code";
import { creditsChanged } from "@/features/billing/live-balance";
import { attemptFor, type Attempt } from "@/features/generate-form/attempt";
import { clearDraft } from "@/features/generate-form/draft";
import { startGeneration } from "@/features/generate-form/start-generation";
import { type GenerateFormValues } from "@/features/generate-form/types";
import { emailWhenReady } from "@/features/settings/preferences";
import { createEditorProject } from "@/features/studio/actions";
import { fitGeneration } from "@/features/studio/core/fit-generation.ts";
import { type ProjectGeneration } from "@/features/studio/core/types";

import { ATTEMPT_KEY, UNSAVED_KEY, keep, kept } from "./kept-start";
import { totalSeconds, type CheckLine } from "./lines";

/**
 * Makes the video exactly as it was checked, then opens the editor on it.
 * Pressing again after a slow or lost answer is the same purchase, and so is
 * pressing again after a reload, so nobody pays twice for one video.
 */
export function useStartVideo(): { readonly starting: boolean; readonly problem: string | null; readonly start: (values: GenerateFormValues, lines: readonly CheckLine[]) => Promise<void> } {
  const router = useRouter();
  const attempt = useRef<Attempt | null>(null);
  const unsaved = useRef<ProjectGeneration | null>(null);
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  /** Whether the editor is opening on the paid video. */
  async function open(generation: ProjectGeneration, title: string): Promise<boolean> {
    unsaved.current = generation;
    keep(UNSAVED_KEY, generation);
    const project = await createEditorProject({ title, generation });
    if (!project.ok) {
      setProblem(`Your video has started and is paid for, but its project did not save. ${project.message}`);
      return false;
    }
    unsaved.current = null;
    keep(UNSAVED_KEY, null);
    keep(ATTEMPT_KEY, null);
    clearDraft();
    router.push(`/editor/${project.value}?job=${generation.jobId}&script=${encodeURIComponent(generation.script)}` as Route);
    return true;
  }

  async function start(values: GenerateFormValues, lines: readonly CheckLine[]): Promise<void> {
    if (starting) return;
    const title = (values.title.trim() || "New video").slice(0, 120).trim();
    setProblem(null);
    setStarting(true);
    let opening = false;
    try {
      const paid = unsaved.current ?? kept<ProjectGeneration>(UNSAVED_KEY);
      if (paid) {
        opening = await open(paid, title);
        return;
      }
      const video = { ...values, seconds: totalSeconds(lines), notifyEmail: emailWhenReady() };
      attempt.current = attemptFor(attempt.current ?? kept<Attempt>(ATTEMPT_KEY), { video, lines }, () => crypto.randomUUID());
      keep(ATTEMPT_KEY, attempt.current);
      const started = await startGeneration(video, attempt.current.key, { seconds: lines.map((line) => line.seconds), parts: lines });
      creditsChanged();
      if (!started.ok) {
        if (!started.unsure) {
          attempt.current = null;
          keep(ATTEMPT_KEY, null);
        }
        if (needsEmailCode(started.code) && askForEmailCode(true)) return;
        setProblem(started.message);
        return;
      }
      opening = await open(fitGeneration(started.generation), title);
    } catch {
      setProblem("We could not confirm that worked. Try again: you are never charged twice for the same video.");
    } finally {
      if (!opening) setStarting(false);
    }
  }

  return { starting, problem, start };
}
