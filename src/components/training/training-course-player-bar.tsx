import { List, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TrainingProgressRing } from "@/components/training/training-progress-ring";
import { courseProgressPct } from "@/lib/training-course-utils";
import type { TrainingPlayerResponse } from "@/lib/training-player-types";
import { cn } from "@/lib/utils";

export function TrainingCoursePlayerBar({
  data,
  onOpenOutline,
  subtitle,
  onPrev,
  onNext,
  prevDisabled,
  nextDisabled,
  className,
}: {
  data: TrainingPlayerResponse;
  onOpenOutline: () => void;
  subtitle?: string | null;
  onPrev?: () => void;
  onNext?: () => void;
  prevDisabled?: boolean;
  nextDisabled?: boolean;
  className?: string;
}) {
  const pct = Math.max(data.enrollment?.progressPct ?? 0, courseProgressPct(data));

  return (
    <div
      className={cn(
        "flex h-12 shrink-0 items-center gap-3 border-b border-border bg-background px-6 text-[13px] sm:gap-4 sm:px-10",
        className,
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-8 shrink-0 gap-1.5 px-2 text-[13px] font-medium"
        onClick={onOpenOutline}
      >
        <List className="size-4" />
        <span className="hidden sm:inline">Course outline</span>
      </Button>
      <span className="hidden text-muted-foreground sm:inline" aria-hidden>
        ·
      </span>
      <p className="min-w-0 flex-1 truncate font-medium text-foreground" title={data.course.title}>
        {data.course.title}
      </p>
      <button
        type="button"
        className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={onOpenOutline}
        aria-label={`Course progress ${Math.round(pct)} percent`}
      >
        <TrainingProgressRing pct={pct} size={36} stroke={4} />
      </button>
      {subtitle ? (
        <p className="hidden min-w-0 max-w-[min(40vw,320px)] truncate text-muted-foreground lg:block" title={subtitle}>
          {subtitle}
        </p>
      ) : null}
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <Button type="button" variant="outline" size="sm" className="h-8 gap-1 px-2 text-xs" disabled={prevDisabled} onClick={onPrev}>
          <ChevronLeft className="size-3.5" />
          <span className="hidden sm:inline">Prev</span>
        </Button>
        <Button type="button" variant="outline" size="sm" className="h-8 gap-1 px-2 text-xs" disabled={nextDisabled} onClick={onNext}>
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}