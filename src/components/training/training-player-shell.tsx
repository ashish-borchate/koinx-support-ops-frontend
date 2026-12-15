import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Menu } from "lucide-react";
import { api } from "@/lib/api";
import type { TrainingPlayerResponse } from "@/lib/training-player-types";
import { TrainingOutlineRail } from "@/components/training/training-outline-rail";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { TrainingSkeleton } from "@/components/training/training-skeleton";
import { cn } from "@/lib/utils";

export function useTrainingPlayer(courseId: string | undefined) {
  return useQuery({
    queryKey: ["training", "player", courseId],
    queryFn: () => api<TrainingPlayerResponse>(`/api/training/courses/${courseId}/player`),
    enabled: Boolean(courseId),
  });
}

const READING_MAX = "max-w-[720px]";

export function TrainingPlayerShell({
  courseId,
  topBar,
  footer,
  children,
  contentClassName,
}: {
  courseId: string;
  topBar: ReactNode;
  footer: ReactNode;
  children: ReactNode;
  contentClassName?: string;
}) {
  const player = useTrainingPlayer(courseId);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const onChange = () => {
      if (mq.matches) setRailCollapsed(true);
    };
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  if (player.isLoading || !player.data) {
    return (
      <div className="flex min-h-[calc(100svh-3rem)] flex-col">
        <div className="h-12 border-b border-border px-6">
          <TrainingSkeleton className="mt-3 h-5 w-1/2" />
        </div>
        <div className={cn("mx-auto flex-1 space-y-3 px-6 py-6", READING_MAX, "w-full")}>
          <TrainingSkeleton className="h-9 w-3/4" />
          <TrainingSkeleton className="h-4 w-full" />
          <TrainingSkeleton className="h-48 w-full" />
        </div>
      </div>
    );
  }

  const data = player.data;

  return (
    <div className="flex min-h-[calc(100svh-3rem)] flex-col lg:flex-row">
      <div className="hidden lg:flex">
        <TrainingOutlineRail
          courseId={courseId}
          data={data}
          collapsed={railCollapsed}
          onToggleCollapse={() => setRailCollapsed((v) => !v)}
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-12 shrink-0 items-center gap-2 border-b border-border bg-background px-4 lg:px-6">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-8 shrink-0 px-0 lg:hidden"
            onClick={() => setDrawerOpen(true)}
            aria-label="Course outline"
          >
            <Menu className="size-4" />
          </Button>
          <div className="flex h-10 min-w-0 flex-1 items-center">{topBar}</div>
        </header>

        <main
          className={cn(
            "flex-1 overflow-y-auto px-6 py-4 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1 motion-safe:duration-200",
            contentClassName,
          )}
        >
          <div className={cn("mx-auto w-full", READING_MAX)}>{children}</div>
        </main>

        <footer className="sticky bottom-0 z-20 shrink-0 border-t border-border bg-background px-6 py-2">
          <div className={cn("mx-auto flex h-14 w-full items-center justify-between gap-2", READING_MAX)}>{footer}</div>
        </footer>
      </div>

      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="left" className="w-[280px] p-0">
          <SheetTitle className="sr-only">Course outline</SheetTitle>
          <TrainingOutlineRail
            courseId={courseId}
            data={data}
            collapsed={false}
            onToggleCollapse={() => setDrawerOpen(false)}
            className="h-full w-full border-0"
          />
        </SheetContent>
      </Sheet>
    </div>
  );
}