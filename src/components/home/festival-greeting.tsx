"use client";

import { createContext, useContext } from "react";

const FestivalGreetingContext = createContext<string | null>(null);

/** Today's festival wish, decided in the customer layout. Null on normal days. */
export function FestivalGreetingProvider({
  greeting,
  children,
}: Readonly<{ greeting: string | null; children: React.ReactNode }>) {
  return <FestivalGreetingContext.Provider value={greeting}>{children}</FestivalGreetingContext.Provider>;
}

export function useFestivalGreeting(): string | null {
  return useContext(FestivalGreetingContext);
}
