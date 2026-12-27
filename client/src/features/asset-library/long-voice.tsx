"use client";

import { createContext, useContext, type ReactNode } from "react";

const LongVoice = createContext(false);

/** Tells every voice recorder below it to ask for the whole passage, about a minute. */
export function LongVoiceProvider({ on, children }: { readonly on: boolean; readonly children: ReactNode }) {
  return <LongVoice.Provider value={on}>{children}</LongVoice.Provider>;
}

/** Whether a voice recording here should be the whole passage. */
export const useLongVoice = (): boolean => useContext(LongVoice);
