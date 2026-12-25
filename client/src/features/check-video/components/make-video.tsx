"use client";

import { type Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { ArrowLeft } from "@/components/icons";
import { GenerateFormShell } from "@/features/generate-form/generate-form-shell";
import { useOnMount } from "@/lib/hooks/use-page-effects";

import { arrival } from "../saved";
import { CheckPage } from "./check-page";
import { CheckShapes } from "./check-shapes";

/**
 * A video sent from New Video is checked line by line. One that copies a
 * reference video, or an unfinished one from before, opens the full form. With
 * nothing in progress, New Video is where a video starts.
 */
export function MakeVideo({ balance, proPrice }: { balance: number | null; proPrice: string | null }): ReactNode {
  const [kind, setKind] = useState<"check" | "form" | null>(null);
  const router = useRouter();
  useOnMount(() => {
    if (kind !== null) return;
    const now = arrival();
    if (now === "nothing") router.replace("/dashboard/new" as Route);
    else setKind(now);
  });

  if (kind === "form") {
    return (
      <div className="mx-auto w-full max-w-5xl">
        <BackToBox />
        <h1 className="mb-6 mt-5 text-xl font-semibold tracking-tight text-ink">Configure video</h1>
        <GenerateFormShell balance={balance} proPrice={proPrice} />
      </div>
    );
  }
  return (
    <div className="mx-auto w-full max-w-[760px]">
      <div className="mb-5">
        <BackToBox />
      </div>
      <h1 className="sr-only">Check your video</h1>
      {kind === "check" ? (
        <CheckPage balance={balance} proPrice={proPrice} />
      ) : (
        <>
          <div className="mb-4 h-11" />
          <CheckShapes />
        </>
      )}
    </div>
  );
}

function BackToBox(): ReactNode {
  return (
    <Link
      href={"/dashboard/new" as Route}
      prefetch
      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline bg-paper pl-2.5 pr-3.5 text-xs font-medium text-ink transition-colors hover:bg-cloud focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink/40"
    >
      <ArrowLeft className="size-3.5" aria-hidden />
      New Video
    </Link>
  );
}
