"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";

import { Spinner } from "@/components/ui/spinner";
import { AuthHeader } from "@/features/auth/components/auth-header";
import { TextField } from "@/features/auth/components/text-field";

import { finishSetup, savePerson } from "../actions";
import { type Setup } from "../setup";
import { FieldError } from "./setup-parts";

/** The name and phone of someone whose account has none yet, such as one made before sign-up asked. */
export function SetupFlow({ initial }: { readonly initial: Setup }): ReactNode {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [phone, setPhone] = useState(initial.phone);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  function submit(): void {
    setProblem(null);
    startSaving(async () => {
      try {
        const saved = await savePerson({ name, phone });
        const finished = saved.ok ? await finishSetup() : saved;
        if (!finished.ok) return setProblem(finished.message);
        router.push("/dashboard/new");
      } catch {
        setProblem("We could not save that. Check your connection and try again.");
      }
    });
  }

  return (
    <>
      <AuthHeader title="Your details" />
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <TextField id="name" label="Name" autoComplete="name" maxLength={40} placeholder="Alvin Tan" value={name} onChange={(event) => setName(event.target.value)} />
        <TextField id="phone" label="Phone" type="tel" autoComplete="tel" maxLength={20} placeholder="+65 8123 4567" value={phone} onChange={(event) => setPhone(event.target.value)} />
        <FieldError>{problem}</FieldError>
        <button type="submit" disabled={saving} aria-busy={saving} className="bs-setup-next">
          {saving ? <Spinner className="size-4" /> : null}
          {saving ? "Saving" : "Continue"}
        </button>
      </form>
    </>
  );
}
