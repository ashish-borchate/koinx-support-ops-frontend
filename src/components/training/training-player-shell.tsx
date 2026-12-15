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
      <div className="flex min-h-[calc(100vh-4rem)] flex-col">
        <div className="border-b border-border p-4">
          <TrainingSkeleton className="h-6 w-1/2" />
        </div>
        <div className="mx-auto max-w-[760px] flex-1 space-y-4 p-8">
          <TrainingSkeleton className="h-10 w-3/4" />
          <TrainingSkeleton className="h-4 w-full" />
          <TrainingSkeleton className="h-4 w-full" />
          <TrainingSkeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  const data = player.data;

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col lg:flex-row">
      <div className="hidden lg:flex">
        <TrainingOutlineRail
          courseId={courseId}
          data={data}
          collapsed={railCollapsed}
          onToggleCollapse={() => setRailCollapsed((v) => !v)}
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-border bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-9 w-9 shrink-0 px-0 lg:hidden"
            onClick={() => setDrawerOpen(true)}
            aria-label="Course outline"
          >
            <Menu className="size-5" />
          </Button>
          <div className="min-w-0 flex-1">{topBar}</div>
        </header>

        <main
          className={cn(
            "flex-1 overflow-y-auto px-4 py-8 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1 motion-safe:duration-200",
            contentClassName,
          )}
        >
          <div className="mx-auto w-full max-w-[760px]">{children}</div>
        </main>

        <footer className="sticky bottom-0 z-20 border-t border-border bg-background/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80">
          <div className="mx-auto flex max-w-[760px] items-center justify-between gap-3">{footer}</div>
        </footer>
      </div>

      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="left" className="w-[300px] p-0">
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