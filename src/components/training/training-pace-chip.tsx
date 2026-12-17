import { cn } from "@/lib/utils";

export function TrainingPaceChip({ pace }: { pace: string }) {
  const label =
    pace === "on_track"
      ? "On track"
      : pace === "behind"
        ? "Behind"
        : pace === "overdue"
          ? "Overdue"
          : pace === "done"
            ? "Done"
            : pace;
  const cls =
    pace === "on_track"
      ? "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300"
      : pace === "behind"
        ? "bg-amber-500/15 text-amber-900 dark:text-amber-200"
        : pace === "overdue"
          ? "bg-red-500/12 text-red-700 dark:text-red-300"
          : "bg-muted text-muted-foreground";
  return <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium", cls)}>{label}</span>;
}

export function TrainingFeedbackTypeChip({ type }: { type: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    doubt: { label: "❓ Doubt", cls: "bg-sky-500/12 text-sky-900" },
    problem: { label: "🐞 Problem", cls: "bg-red-500/12 text-red-800" },
    suggestion: { label: "💡 Suggestion", cls: "bg-violet-500/12 text-violet-900" },
  };
  const m = map[type] || map.doubt;
  return <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium", m.cls)}>{m.label}</span>;
}