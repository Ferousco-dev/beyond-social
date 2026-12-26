"use client";

import { useRef, useState, type ReactNode } from "react";

import { ChevronLeft, Upload } from "@/components/icons";
import { Chip } from "@/components/ui/choice-chips";
import { PhoneCode } from "@/features/asset-library/components/phone-code";
import { VoiceRecorder } from "@/features/asset-library/components/voice-recorder";
import { VoiceScript } from "@/features/asset-library/components/voice-script";
import { toVoiceWav } from "@/features/asset-library/media/to-voice-wav";
import { KIND_META, planFile } from "@/features/asset-library/types";
import { cn } from "@/lib/utils";

type Way = "record" | "phone" | "upload";

const WAYS: readonly { readonly way: Way; readonly label: string }[] = [
  { way: "record", label: "Record" },
  { way: "phone", label: "Use my phone" },
  { way: "upload", label: "Upload" },
];

/**
 * A voice for the video: the words to read with the person's own name in
 * them, then one way to give it. It is named for them, so nothing is typed.
 */
export function VoiceStep({ name, onVoice, onPhoneSaved, onBack }: { name: string; onVoice: (label: string, file: File) => void; onPhoneSaved: () => void; onBack: () => void }): ReactNode {
  const picker = useRef<HTMLInputElement>(null);
  const [way, setWay] = useState<Way>("record");
  const [file, setFile] = useState<File | null>(null);
  const [chosen, setChosen] = useState("");
  const [preparing, setPreparing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const label = name ? `${name}'s voice` : "My voice";

  function change(next: Way): void {
    setWay(next);
    setFile(null);
    setChosen("");
    setProblem(null);
  }

  function pick(next: File | undefined): void {
    if (!next) return;
    setProblem(null);
    setFile(null);
    setChosen(next.name);
    const plan = planFile("voice", next);
    if (plan.use === "refused") return setProblem(plan.message);
    if (plan.use !== "sound") return setFile(next);
    setPreparing(true);
    void toVoiceWav(next, next.name).then((made) => {
      setPreparing(false);
      if (made.ok) setFile(made.file);
      else setProblem(made.message);
    });
  }

  const use = (
    <button type="button" disabled={!file} onClick={() => file && onVoice(label, file)} className="btn btn-primary btn-md ml-auto">
      Use this voice
    </button>
  );

  return (
    <div className="flex flex-col gap-4">
      <VoiceScript name={name} bare />
      <div role="group" aria-label="How to add your voice" className="flex flex-wrap gap-2">
        {WAYS.map((item) => (
          <Chip key={item.way} selected={way === item.way} onClick={() => change(item.way)}>
            {item.label}
          </Chip>
        ))}
      </div>
      {way === "record" ? (
        <VoiceRecorder onRecorded={setFile} action={use} />
      ) : way === "phone" ? (
        <PhoneCode label={label} onSaved={onPhoneSaved} />
      ) : (
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => picker.current?.click()}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              pick(event.dataTransfer.files[0]);
            }}
            className="flex h-24 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-[1.5px] border-dashed border-ink/20 px-4 text-sm font-medium text-ink transition-colors hover:bg-cloud focus-visible:border-primary focus-visible:outline-none"
          >
            <Upload className="size-5 text-ink-soft" aria-hidden />
            <span className="max-w-full truncate">{chosen || "Choose a recording"}</span>
            <span className={cn("text-xs font-normal", problem ? "text-destructive" : "text-ink-soft")}>{problem ?? (preparing ? "Taking the sound out" : chosen ? "" : KIND_META.voice.formats)}</span>
          </button>
          <input
            ref={picker}
            type="file"
            accept={KIND_META.voice.accept}
            className="hidden"
            aria-label="Choose a recording"
            onChange={(event) => {
              pick(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <div className="flex">{use}</div>
        </div>
      )}
      <div>
        <button type="button" onClick={onBack} className="btn btn-ghost btn-md">
          <ChevronLeft aria-hidden />
          Back
        </button>
      </div>
    </div>
  );
}
