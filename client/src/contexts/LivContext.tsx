import { createContext, ReactNode, useContext, useState } from "react";

export type LivPageContext = { bookType: string; pageNumber: number; layout: string; textBlocks: string[]; familyComments: string[]; collaborationActivity?: string[] } | undefined;
const LivContext = createContext<{ pageContext: LivPageContext; setPageContext: (context: LivPageContext) => void } | undefined>(undefined);

export function LivContextProvider({ children }: { children: ReactNode }) {
  const [pageContext, setPageContext] = useState<LivPageContext>();
  return <LivContext.Provider value={{ pageContext, setPageContext }}>{children}</LivContext.Provider>;
}

export function useLivContext() {
  const context = useContext(LivContext);
  if (!context) throw new Error("useLivContext must be used inside LivContextProvider");
  return context;
}
