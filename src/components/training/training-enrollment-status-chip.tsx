import { cn } from "@/lib/utils";

const STYLES: Record<string, string> = {
  not_started: "bg-muted text-muted-foreground",
  in_progress: "bg-sky-500/15 text-sky-800 dark:text-sky-200",
  completed: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
  overdue: "bg-red-500/15 text-red-800 dark:text-red-200",
};

const LABELS: Record<string, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  completed: "Completed",
  overdue: "Overdue",
};

export function TrainingEnrollmentStatusChip({ status }: { status: string }) {
  const key = status in LABELS ? status : "not_started";
  return (
    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium", STYLES[key])}>
      {LABELS[key]}
    </span>
  );
}