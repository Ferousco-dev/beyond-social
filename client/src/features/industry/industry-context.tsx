"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

import { wordsFor, type PlaceWords } from "./words";

interface IndustryValue {
  readonly industry: string;
  readonly words: PlaceWords;
  readonly choose: (industry: string) => void;
}

const Industry = createContext<IndustryValue>({ industry: "", words: wordsFor(""), choose: () => undefined });

/** What the signed-in person does, for every screen below it. A new choice shows at once. */
export function IndustryProvider({ initial, children }: { readonly initial: string; readonly children: ReactNode }): ReactNode {
  const [industry, choose] = useState(initial);
  const value = useMemo(() => ({ industry, words: wordsFor(industry), choose }), [industry]);
  return <Industry.Provider value={value}>{children}</Industry.Provider>;
}

export const useIndustry = (): IndustryValue => useContext(Industry);
