"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";

import { Spinner } from "@/components/ui/spinner";
import { useOnMount } from "@/lib/hooks/use-page-effects";
import { AuthHeader } from "@/features/auth/components/auth-header";

import { screenFor, type Screen, type Setup } from "../setup";
import { SetupProgress } from "./setup-parts";
import { StepProperty } from "./step-property";
import { StepYou } from "./step-you";

export function SetupFlow({ initial }: { readonly initial: Setup }): ReactNode {
  const [setup, setSetup] = useState(initial);
  const [screen, setScreen] = useState<Screen>(() => screenFor(initial));

  function open(next: Screen): void {
    setScreen(next);
    window.scrollTo({ top: 0 });
  }

  switch (screen) {
    case "you":
      return <StepYou setup={setup} onSaved={setSetup} onNext={() => open("property")} />;
    case "property":
      return <StepProperty setup={setup} onSaved={setSetup} onBack={() => open("you")} onNext={() => open("ready")} />;
    case "ready":
      return <Ready setup={setup} />;
  }
}

const NEW_VIDEO = "/dashboard/new";

function Ready({ setup }: { readonly setup: Setup }): ReactNode {
  const [cover] = setup.photos;
  const router = useRouter();
  const [opening, startOpening] = useTransition();
  useOnMount(() => router.prefetch(NEW_VIDEO));

  return (
    <>
      <SetupProgress at={4} />
      <AuthHeader title="You're ready" subtitle="Your face and your property are saved." />
      <div className="bs-ready">
        {cover ? <img src={cover.url} alt={setup.home_name} className="bs-ready-place" /> : null}
        <div className="bs-ready-line">
          {setup.face ? <img src={setup.face.url} alt={setup.name} className="bs-ready-face" /> : null}
          <p>
            <strong>{setup.name}</strong>
            <span>
              {setup.home_name}, {setup.photos.length} photos
            </span>
          </p>
        </div>
      </div>
      <button type="button" className="bs-setup-next mt-6" disabled={opening} aria-busy={opening} onClick={() => startOpening(() => router.push(NEW_VIDEO))}>
        {opening ? <Spinner className="size-4" /> : null}
        {opening ? "Opening" : "Make my first video"}
      </button>
    </>
  );
}
