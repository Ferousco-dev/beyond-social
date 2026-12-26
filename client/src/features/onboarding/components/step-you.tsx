"use client";

import { useState, type ReactNode } from "react";

import { Check, Mic } from "@/components/icons";
import { Spinner } from "@/components/ui/spinner";
import { uploadGroupFile } from "@/features/asset-groups/upload";
import { VOICE_SCRIPT_PARTS } from "@/features/asset-library/components/voice-script";
import { VoiceRecorder } from "@/features/asset-library/components/voice-recorder";
import { toVoiceWav } from "@/features/asset-library/media/to-voice-wav";
import { AuthHeader } from "@/features/auth/components/auth-header";
import { TextField } from "@/features/auth/components/text-field";

import { addFile, savePerson, type SetupResult } from "../actions";
import { type Setup } from "../setup";
import { FieldError, PHOTO_TYPES, SetupProgress } from "./setup-parts";

interface Problems {
  readonly face?: string;
  readonly voice?: string;
  readonly name?: string;
  readonly phone?: string;
  readonly permission?: string;
  readonly form?: string;
}

const UNREACHABLE = "We could not save that. Check your connection and try again.";

export function StepYou({ setup, onSaved, onNext }: { readonly setup: Setup; readonly onSaved: (setup: Setup) => void; readonly onNext: () => void }): ReactNode {
  const [name, setName] = useState(setup.name);
  const [phone, setPhone] = useState(setup.phone);
  const [face, setFace] = useState<{ readonly file: File; readonly url: string } | null>(null);
  const [voice, setVoice] = useState<File | null>(null);
  const [recording, setRecording] = useState(false);
  const [reading, setReading] = useState(false);
  const [permission, setPermission] = useState(setup.face !== null && setup.voice !== null);
  const [problems, setProblems] = useState<Problems>({});
  const [saving, setSaving] = useState(false);

  const hasVoice = voice !== null || setup.voice !== null;
  const picture = face?.url ?? setup.face?.url;

  async function save(slot: "face" | "voice", file: File): Promise<SetupResult> {
    const uploaded = await uploadGroupFile(file);
    if (uploaded.status !== "ok") return { ok: false, message: uploaded.message };
    return addFile({ slot, mediaId: uploaded.mediaId, permission });
  }

  function keepVoice(file: File | null): void {
    setVoice(file);
    if (file) setProblems((current) => ({ ...current, voice: undefined }));
  }

  async function pickVoice(file: File): Promise<void> {
    setReading(true);
    const made = await toVoiceWav(file, "My voice.wav");
    setReading(false);
    if (!made.ok) return setProblems((current) => ({ ...current, voice: made.message }));
    setRecording(false);
    keepVoice(made.file);
  }

  async function submit(): Promise<void> {
    const found: Problems = {
      ...(picture ? {} : { face: "Add a photo of your face." }),
      ...(name.trim() === "" ? { name: "Type your name." } : {}),
      ...(phone.trim().length < 7 ? { phone: "Type your phone number." } : {}),
      ...(voice || setup.voice ? {} : { voice: "Record your voice." }),
      ...(permission ? {} : { permission: "Tick this to continue." }),
    };
    setProblems(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      const person = await savePerson({ name, phone });
      if (!person.ok) return setProblems({ form: person.message });
      onSaved(person.setup);
      if (face) {
        const saved = await save("face", face.file);
        if (!saved.ok) return setProblems({ face: saved.message });
        setFace(null);
        onSaved(saved.setup);
      }
      if (voice) {
        const saved = await save("voice", voice);
        if (!saved.ok) return setProblems({ voice: saved.message });
        setVoice(null);
        onSaved(saved.setup);
      }
      onNext();
    } catch {
      setProblems({ form: UNREACHABLE });
    } finally {
      setSaving(false);
    }
  }

  const upload = (
    <label className="btn btn-ghost btn-sm ml-auto shrink-0 cursor-pointer">
      {reading ? <Spinner className="size-4" /> : null}
      Upload a recording
      <input
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.ogg"
        className="sr-only"
        disabled={reading || saving}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void pickVoice(file);
        }}
      />
    </label>
  );

  return (
    <>
      <SetupProgress at={2} />
      <AuthHeader title="Add yourself" subtitle="You are the person in your videos." />
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="flex flex-col items-center gap-2">
          <label className="bs-face" data-filled={picture ? "true" : undefined} data-bad={problems.face ? "true" : undefined}>
            {picture ? (
              <img src={picture} alt="Your photo" className="size-full object-cover" />
            ) : (
              <>
                <svg viewBox="0 0 148 148" className="absolute inset-0 size-full" aria-hidden>
                  <circle cx="74" cy="56" r="25" fill="#b9c8e2" />
                  <path d="M22 148c0-32 23-54 52-54s52 22 52 54z" fill="#b9c8e2" />
                </svg>
                <span className="bs-face-add">Add photo</span>
              </>
            )}
            <input
              type="file"
              accept={PHOTO_TYPES}
              className="sr-only"
              aria-label="Face photo"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                setFace({ file, url: URL.createObjectURL(file) });
                setProblems((current) => ({ ...current, face: undefined }));
              }}
            />
          </label>
          <FieldError>{problems.face}</FieldError>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="name" label="Name" autoComplete="name" maxLength={40} placeholder="Alvin Tan" value={name} error={problems.name} onChange={(event) => setName(event.target.value)} />
          <TextField id="phone" label="Phone" type="tel" autoComplete="tel" maxLength={20} placeholder="+65 8123 4567" value={phone} error={problems.phone} onChange={(event) => setPhone(event.target.value)} />
        </div>

        {recording ? (
          <div className="flex flex-col gap-3">
            <div className="bs-script" tabIndex={0} role="region" aria-label="Words to read">
              {VOICE_SCRIPT_PARTS.map((part) => (
                <p key={part.tone}>{part.text.replace("[your name]", name.trim() || "[your name]")}</p>
              ))}
            </div>
            <VoiceRecorder onRecorded={keepVoice} action={upload} />
          </div>
        ) : (
          <div className="bs-row" data-bad={problems.voice ? "true" : undefined}>
            <span className="flex items-center gap-2.5">
              {hasVoice ? <Check className="size-5 text-[#0066ff]" aria-hidden /> : <Mic className="size-5" aria-hidden />}
              {hasVoice ? "Your voice is ready" : "Your voice"}
            </span>
            <button type="button" className="btn btn-secondary btn-md" onClick={() => setRecording(true)}>
              {hasVoice ? "Record again" : "Record"}
            </button>
          </div>
        )}
        <div className="-mt-2 flex items-center justify-between gap-3">
          <FieldError>{problems.voice}</FieldError>
          {recording ? null : upload}
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="bs-tick">
            <input type="checkbox" checked={permission} onChange={(event) => setPermission(event.target.checked)} />
            I can use this face and voice
          </label>
          <FieldError>{problems.permission}</FieldError>
        </div>

        <FieldError>{problems.form}</FieldError>
        <button type="submit" disabled={saving || reading} aria-busy={saving} className="bs-setup-next">
          {saving ? <Spinner className="size-4" /> : null}
          {saving ? "Saving" : "Continue"}
        </button>
      </form>
    </>
  );
}
