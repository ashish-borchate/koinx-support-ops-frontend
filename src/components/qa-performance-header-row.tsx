import type { ReactNode } from "react";
import { QaChecklistWeightageButton } from "@/components/qa-checklist-weightage-button";
import { QaScoringChecklistButton } from "@/components/qa-scoring-checklist-button";
import { QaPerformanceHeader } from "@/components/qa-section-shell";
import { cn } from "@/lib/utils";

export function QaPageContainer({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("mx-auto w-full max-w-[1400px] space-y-5 px-0", className)}>{children}</div>;
}

/** Title left; Scoring checklist + weightage (+ optional controls) right. */
export function QaPerformanceHeaderRow({
  className,
  controls,
}: {
  className?: string;
  controls?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 border-b border-border/50 pb-4 lg:flex-row lg:items-start lg:justify-between",
        className,
      )}
    >
      <QaPerformanceHeader className="mb-0 min-w-0 shrink" />
      <div className="flex w-full min-w-0 flex-wrap items-center justify-end gap-2">
        <QaScoringChecklistButton />
        <QaChecklistWeightageButton />
        {controls}
      </div>
    </div>
  );
}