import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { clearLegacyTrainingHubSidebarStorage } from "@/lib/training-focus-mode";

type Ctx = {
  pinned: boolean;
  setPinned: (v: boolean) => void;
  togglePinned: () => void;
};

const TrainingHubSidebarContext = createContext<Ctx | null>(null);

export function TrainingHubSidebarProvider({ children }: { children: ReactNode }) {
  const [pinned, setPinnedState] = useState(false);

  useEffect(() => {
    clearLegacyTrainingHubSidebarStorage();
    setPinnedState(false);
  }, []);

  const setPinned = useCallback((v: boolean) => {
    setPinnedState(v);
  }, []);

  const togglePinned = useCallback(() => {
    setPinnedState((cur) => !cur);
  }, []);

  const value = useMemo(() => ({ pinned, setPinned, togglePinned }), [pinned, setPinned, togglePinned]);

  return <TrainingHubSidebarContext.Provider value={value}>{children}</TrainingHubSidebarContext.Provider>;
}

export function useTrainingHubSidebar() {
  return useContext(TrainingHubSidebarContext);
}