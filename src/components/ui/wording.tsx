"use client";

import { createContext, useCallback, useContext } from "react";

/** Only the phrases the school has actually reworded are sent to the browser. */
const Overrides = createContext<Record<string, string>>({});

export function WordingProvider({ overrides, children }: { overrides: Record<string, string>; children: React.ReactNode }) {
  return <Overrides.Provider value={overrides}>{children}</Overrides.Provider>;
}

/** For screens and pop-ups that run in the browser: tx("Original text") gives the school's wording, or the original. */
export function useTx() {
  const map = useContext(Overrides);
  return useCallback((original: string) => map[original] ?? original, [map]);
}
