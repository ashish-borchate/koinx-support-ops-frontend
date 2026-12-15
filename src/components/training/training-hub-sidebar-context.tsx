import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { readTrainingHubSidebarPinned, writeTrainingHubSidebarPinned } from "@/lib/training-focus-mode";

type Ctx = {
  pinned: boolean;
  setPinned: (v: boolean) => void;
  togglePinned: () => void;
};

const TrainingHubSidebarContext = createContext<Ctx | null>(null);

export function TrainingHubSidebarProvider({ children }: { children: ReactNode }) {
  const [pinned, setPinnedState] = useState(() => readTrainingHubSidebarPinned());

  const setPinned = useCallback((v: boolean) => {
    setPinnedState(v);
    writeTrainingHubSidebarPinned(v);
  }, []);

  const togglePinned = useCallback(() => {
    setPinnedState((cur) => {
      const next = !cur;
      writeTrainingHubSidebarPinned(next);
      return next;
    });
  }, []);

  const value = useMemo(() => ({ pinned, setPinned, togglePinned }), [pinned, setPinned, togglePinned]);

  return <TrainingHubSidebarContext.Provider value={value}>{children}</TrainingHubSidebarContext.Provider>;
}

export function useTrainingHubSidebar() {
  return useContext(TrainingHubSidebarContext);
}