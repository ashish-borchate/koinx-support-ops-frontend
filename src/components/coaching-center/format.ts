import { formatCalendarDate } from "@/lib/format";

/** Hub calendar style for coaching timestamps (IST). */
export function formatCoachingDate(iso?: string | null) {
  if (!iso) return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return formatCalendarDate(iso);
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export function formatCoachingDateTime(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

export function sourceKind(sourceType: string): "QA" | "DSAT" | "Manual" {
  if (sourceType === "qa") return "QA";
  if (sourceType === "negative_review") return "DSAT";
  return "Manual";
}

export function dueChip(
  dueAt: string,
  sla: string,
): { label: string; className: string } {
  const due = new Date(dueAt);
  const ms = due.getTime() - Date.now();
  if (sla === "overdue") {
    const days = Math.floor(-ms / 86_400_000);
    const hours = Math.max(1, Math.floor(-ms / 3_600_000));
    const label = days >= 1 ? `Overdue ${days}d` : `Overdue ${hours}h`;
    return {
      label,
      className: "border-red-500/40 bg-red-500/10 text-red-800 dark:text-red-200",
    };
  }
  if (sla === "closed") {
    return { label: "—", className: "hidden" };
  }
  const hours = Math.max(1, Math.ceil(ms / 3_600_000));
  const label = `Due in ${hours}h`;
  const className =
    sla === "due-soon"
      ? "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-100"
      : "border-border/60 bg-muted/40 text-muted-foreground";
  return { label, className };
}