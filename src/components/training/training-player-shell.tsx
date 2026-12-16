import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { TrainingPlayerResponse } from "@/lib/training-player-types";
import {
  TrainingOutlineDrawer,
  readOutlinePinned,
  writeOutlinePinned,
} from "@/components/training/training-outline-drawer";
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
  courseBar,
  toolbar,
  children,
  rightRail,
  contentClassName,
}: {
  courseId: string;
  courseBar?: (ctx: { openOutline: () => void }) => ReactNode;
  toolbar?: ReactNode;
  children: ReactNode;
  rightRail?: ReactNode;
  contentClassName?: string;
}) {
  const player = useTrainingPlayer(courseId);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pinned, setPinned] = useState(() => readOutlinePinned(courseId));

  useEffect(() => {
    setPinned(readOutlinePinned(courseId));
  }, [courseId]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  if (player.isLoading || !player.data) {
    return (
      <div className="w-full px-10 py-4">
        <TrainingSkeleton className="mb-3 h-10 w-full" />
        <TrainingSkeleton className="h-9 w-2/3" />
      </div>
    );
  }

  const data = player.data;

  return (
    <div className="relative z-[1] flex min-h-[calc(100svh-3rem)] w-full">
      {pinned ? (
        <div className="sticky top-0 hidden max-h-[calc(100svh-3rem)] shrink-0 self-start overflow-hidden lg:block">
          <TrainingOutlineDrawer
            open
            onOpenChange={setDrawerOpen}
            courseId={courseId}
            data={data}
            pinned={pinned}
            onPinnedChange={(v) => {
              setPinned(v);
              writeOutlinePinned(courseId, v);
            }}
            asPanel
          />
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        {courseBar ? courseBar({ openOutline: () => setDrawerOpen(true) }) : null}

        {toolbar ? (
          <div
            className={cn(
              "flex min-h-12 shrink-0 items-center border-b border-border bg-background px-6 py-2 sm:px-10",
              contentClassName,
            )}
          >
            {toolbar}
          </div>
        ) : null}

        <div className="flex min-h-0 flex-1">
          <main
            className={cn(
              "min-w-0 flex-1 overflow-y-auto px-6 py-6 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200 sm:px-10",
              contentClassName,
            )}
          >
            {children}
          </main>
          {rightRail ? <div className="hidden shrink-0 min-[1440px]:block">{rightRail}</div> : null}
        </div>
      </div>

      {!pinned ? (
        <TrainingOutlineDrawer
          open={drawerOpen}
          onOpenChange={setDrawerOpen}
          courseId={courseId}
          data={data}
          pinned={pinned}
          onPinnedChange={(v) => {
            setPinned(v);
            writeOutlinePinned(courseId, v);
          }}
        />
      ) : null}
    </div>
  );
}
