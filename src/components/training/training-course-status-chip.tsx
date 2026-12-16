import { cn } from "@/lib/utils";

export type TrainingCourseStatus = "draft" | "published" | "hidden" | "archived";

export function trainingCourseStatus(input: {
  isPublished: boolean;
  isHiddenFromLibrary: boolean;
  isArchived: boolean;
}): TrainingCourseStatus {
  if (input.isArchived) return "archived";
  if (input.isHiddenFromLibrary) return "hidden";
  if (input.isPublished) return "published";
  return "draft";
}

const STYLES: Record<TrainingCourseStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  published: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
  hidden: "bg-amber-500/15 text-amber-900 dark:text-amber-100",
  archived: "bg-muted/60 text-muted-foreground",
};

const LABELS: Record<TrainingCourseStatus, string> = {
  draft: "Draft",
  published: "Published",
  hidden: "Hidden",
  archived: "Archived",
};

export function TrainingCourseStatusChip({
  status,
  className,
}: {
  status: TrainingCourseStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center rounded-md px-2 text-[11px] font-medium leading-none",
        STYLES[status],
        className,
      )}
    >
      {LABELS[status]}
    </span>
  );
}