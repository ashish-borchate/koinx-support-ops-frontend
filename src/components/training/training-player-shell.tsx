import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Menu } from "lucide-react";
import { api } from "@/lib/api";
import type { TrainingPlayerResponse } from "@/lib/training-player-types";
import { TrainingOutlineRail } from "@/components/training/training-outline-rail";
import { TrainingOutlineCollapsed } from "@/components/training/training-outline-collapsed";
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
  breadcrumb,
  footer,
  children,
  rightRail,
  contentClassName,
}: {
  courseId: string;
  breadcrumb?: ReactNode | null;
  footer?: ReactNode;
  children: ReactNode;
  rightRail?: ReactNode;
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
      <div className="flex min-h-[calc(100svh-3rem)] flex-col lg:flex-row">
        <div className="hidden w-[280px] shrink-0 border-r border-border lg:block" />
        <div className="min-w-0 flex-1 px-10 py-4">
          <TrainingSkeleton className="mb-3 h-10 w-full max-w-xl" />
          <TrainingSkeleton className="h-9 w-2/3 max-w-md" />
        </div>
      </div>
    );
  }

  const data = player.data;

  return (
    <div className="relative z-[1] flex min-h-[calc(100svh-3rem)] w-full">
      <div className="hidden shrink-0 lg:flex">
        {railCollapsed ? (
          <TrainingOutlineCollapsed courseId={courseId} data={data} onExpand={() => setRailCollapsed(false)} />
        ) : (
          <TrainingOutlineRail
            courseId={courseId}
            data={data}
            collapsed={false}
            onToggleCollapse={() => setRailCollapsed(true)}
            className="max-h-[calc(100svh-3rem)] lg:sticky lg:top-0"
          />
        )}
      </div>

      <div className="flex min-w-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border px-10 lg:hidden">
            <Button type="button" variant="ghost" size="sm" className="h-8 w-8 px-0" onClick={() => setDrawerOpen(true)} aria-label="Course outline">
              <Menu className="size-4" />
            </Button>
          </div>
          {breadcrumb ? (
            <div className={cn("flex min-h-12 shrink-0 items-center border-b border-border px-6 py-2 sm:px-10", contentClassName)}>
              {breadcrumb}
            </div>
          ) : null}

          <div className="flex min-h-0 flex-1">
            <main
              className={cn(
                "min-w-0 flex-1 overflow-y-auto px-6 py-6 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200 sm:px-10",
                footer && "pb-28",
              )}
            >
              <div className="w-full min-[2000px]:max-w-[1280px]">{children}</div>
            </main>
            {rightRail ? <div className="hidden shrink-0 lg:block xl:w-[220px]">{rightRail}</div> : null}
          </div>

          {footer ? (
            <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-border bg-background/95 px-4 py-2.5 backdrop-blur-md sm:px-6 lg:left-[var(--training-rail-width,280px)]">
              <div className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center justify-between gap-2">{footer}</div>
            </div>
          ) : null}
        </div>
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