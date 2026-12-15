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
  children,
  rightRail,
  contentClassName,
}: {
  courseId: string;
  breadcrumb: ReactNode;
  children: ReactNode;
  rightRail?: ReactNode;
  contentClassName?: string;
}) {
  const player = useTrainingPlayer(courseId);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [wide, setWide] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const onChange = () => {
      if (mq.matches) setRailCollapsed(true);
    };
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1600px)");
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  if (player.isLoading || !player.data) {
    return (
      <div className="flex min-h-[calc(100svh-3rem)] flex-col lg:flex-row">
        <div className="hidden w-[260px] shrink-0 border-r border-border lg:block" />
        <div className="min-w-0 flex-1 px-10 py-4">
          <TrainingSkeleton className="mb-3 h-10 w-full max-w-xl" />
          <TrainingSkeleton className="h-9 w-2/3 max-w-md" />
        </div>
      </div>
    );
  }

  const data = player.data;
  const contentMax = railCollapsed ? "max-w-[1040px]" : "max-w-[min(960px,100%)]";

  return (
    <div className="flex min-h-[calc(100svh-3rem)] w-full">
      <div className="hidden shrink-0 lg:flex">
        {railCollapsed ? (
          <TrainingOutlineCollapsed courseId={courseId} data={data} onExpand={() => setRailCollapsed(false)} />
        ) : (
          <TrainingOutlineRail
            courseId={courseId}
            data={data}
            collapsed={false}
            onToggleCollapse={() => setRailCollapsed(true)}
            className="max-h-[calc(100svh-3rem)]"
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
          <div className={cn("flex h-10 shrink-0 items-center border-b border-border px-10", contentClassName)}>{breadcrumb}</div>

          <div className="flex min-h-0 flex-1">
            <main className="min-w-0 flex-1 overflow-y-auto px-10 py-4 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200">
              <div className={cn("w-full", contentMax)}>{children}</div>
            </main>
            {wide && rightRail ? <div className="hidden min-[1600px]:block">{rightRail}</div> : null}
          </div>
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