"use client";

import { Lightbulb, SlidersHorizontal, type IconComponent } from "@/components/icons";
import dynamic from "next/dynamic";
import { useState } from "react";

import { useOpened } from "@/lib/hooks/use-opened";
import { useOnMount } from "@/lib/hooks/use-page-effects";

import { cn } from "@/lib/utils";

import { panelTab, type PanelTab as Tab } from "../core/panel-tab.ts";
import { onSayThis } from "../lib/say-this-bus";
import { useStudio } from "../store/editor-store";
import { AiPanel } from "./panels/ai-panel";
const InspectorPanel = dynamic(() => import("./panels/inspector-panel").then((m) => m.InspectorPanel), {
  loading: () => <div className="m-3 h-32 animate-pulse rounded-lg bg-cloud" aria-hidden />,
});

const TABS: ReadonlyArray<{ id: Tab; label: string; Icon: IconComponent }> = [
  { id: "ai", label: "Chat", Icon: Lightbulb },
  { id: "inspector", label: "Editor", Icon: SlidersHorizontal },
];

export function RightPanel() {
  const selection = useStudio((s) => s.selection);
  const chatting = useStudio((s) => s.chatting);
  const [chosen, setChosen] = useState<{ readonly tab: Tab; readonly selection: string | null } | null>(null);
  const tab = panelTab(chosen, selection, chatting);
  const setTab = (next: Tab): void => setChosen({ tab: next, selection: useStudio.getState().selection });
  const opened = useOpened(tab);
  useOnMount(() => onSayThis(() => setTab("ai")));
  return (
    <section aria-label="Chat and editor" data-tour="studio-ai" className="flex h-full min-h-0 flex-col overflow-hidden rounded-md border border-hairline bg-paper">
      <div role="tablist" className="flex h-11 shrink-0 items-center gap-1 border-b border-hairline px-2">
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn("inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-primary [&_svg]:size-4", tab === id ? "bg-cloud text-ink" : "text-ink-soft hover:text-ink")}
          >
            <Icon aria-hidden />
            {label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {opened.has("inspector") ? (
          <div hidden={tab !== "inspector"} className="h-full">
            <InspectorPanel />
          </div>
        ) : null}
        {opened.has("ai") ? (
          <div hidden={tab !== "ai"} className="h-full">
            <AiPanel />
          </div>
        ) : null}
      </div>
    </section>
  );
}
