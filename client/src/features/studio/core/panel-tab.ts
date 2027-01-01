export type PanelTab = "inspector" | "ai";

/**
 * Which side panel shows. Picking something on the timeline opens its settings,
 * unless the person is in the middle of a chat or chose a panel for that pick.
 */
export function panelTab(chosen: { readonly tab: PanelTab; readonly selection: string | null } | null, selection: string | null, chatting: boolean): PanelTab {
  if (chosen && (chatting || chosen.selection === selection)) return chosen.tab;
  return selection !== null && !chatting ? "inspector" : "ai";
}
