import type { AnalysedScene, AnalysisContent } from "../new-video/actions";

import { fromSuggestion } from "./audience.ts";
import { CTA_OPTIONS } from "./options.ts";
import { fits, recommendedLength, spokenText } from "./pacing.ts";
import { EMPTY_FORM, MAX_TURNS, newTurn, type GenerateFormValues } from "./types.ts";

/** The first sentence of the reference's summary, kept short enough to read as a one-line goal. */
function objectiveFrom(analysis: AnalysisContent): string {
  const sentence = analysis.summary.trim().split(/(?<=[.!?])\s/u)[0] ?? "";
  return sentence.length > 120 ? `${sentence.slice(0, 117).trimEnd()}...` : sentence;
}

/** The idea a reference stands for, so the script can be rewritten from it at any length. */
function ideaFrom(analysis: AnalysisContent): string {
  const parts = [
    `My own version of a trending video. It is about: ${analysis.summary.trim()}`,
    analysis.hook.trim() !== "" ? `It opens with: ${analysis.hook.trim()}` : "",
  ].filter(Boolean);
  const idea = parts.join(" ");
  return idea.length > 500 ? `${idea.slice(0, 497).trimEnd()}...` : idea;
}

/** One reference scene as a line the shot writer reads: what is seen, then how it is filmed. */
function sceneLine(scene: AnalysedScene, index: number): string {
  const details = [
    ["Shot", scene.shot],
    ["Camera", scene.camera],
    ["Presenter", scene.presenter],
  ]
    .filter(([, value]) => (value ?? "").trim() !== "")
    .map(([label, value]) => `${label}: ${(value ?? "").trim().replace(/\.$/u, "")}.`);
  return [`Scene ${index + 1}: ${scene.visual}`, ...details].join(" ");
}

/**
 * Whether the words no longer fit the length, so they must be rewritten to it.
 * A reference's voiceover is often far longer than the clip being made.
 */
export function needsRewrite(values: Pick<GenerateFormValues, "dialogue" | "cta" | "seconds">): boolean {
  return !fits(spokenText(values), values.seconds);
}

/**
 * What the form takes from an analysis. Only what the person has not already
 * typed is filled in, so a script that lands late never overwrites their words.
 */
export function valuesFromAnalysis(current: GenerateFormValues, analysis: AnalysisContent): Partial<GenerateFormValues> {
  const main = analysis.scenes.map(sceneLine).join("\n\n");
  const cta = current.cta !== "" ? current.cta : (CTA_OPTIONS[0]?.value ?? "");
  const spoken = spokenText({ dialogue: analysis.voiceover, cta });
  return {
    idea: current.idea.trim() !== "" ? current.idea : ideaFrom(analysis),
    objective: current.objective.trim() !== "" ? current.objective : objectiveFrom(analysis),
    hook: current.hook !== "" ? current.hook : analysis.hook,
    scenes: current.scenes !== "" ? current.scenes : main,
    dialogue: current.dialogue !== "" ? current.dialogue : analysis.voiceover,
    cta,
    visualStyle: current.visualStyle !== "" ? current.visualStyle : [analysis.style, analysis.cameraStyle].filter((part) => part.trim() !== "").join(". "),
    ...(analysis.referenceMediaId ? { referenceMediaId: analysis.referenceMediaId, referenceSeconds: analysis.seconds } : {}),
    audience: analysis.audience ? fromSuggestion(analysis.audience) : current.audience,
    seconds: current.seconds === EMPTY_FORM.seconds ? recommendedLength(spoken, "") : current.seconds,
    ...(analysis.speakers > 1 && current.speakerMode === "single"
      ? { speakerMode: "conversation" as const, turns: Array.from({ length: Math.min(analysis.speakers, MAX_TURNS) }, newTurn) }
      : {}),
  };
}
