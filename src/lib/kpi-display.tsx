import { formatDurationHours, formatNumber } from "@/lib/format";

export function formatKpiDuration(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value) || value <= 0) return "No data";
  return formatDurationHours(value);
}

export function formatKpiPercent(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "No data";
  return `${formatNumber(value, value % 1 === 0 ? 0 : 1)}%`;
}

export type KpiStatusChip = { id: string; label: string; tone: "missing" | "neutral" | "info" };

export function KpiStatusChips({ chips }: { chips: KpiStatusChip[] }) {
  return (
    <div className="flex flex-wrap gap-1">
      {chips.map((c) => (
        <span
          key={c.id}
          className={
            c.tone === "missing"
              ? "rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-900 dark:text-amber-100"
              : c.tone === "info"
                ? "rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground"
                : c.id === "complete"
                  ? "rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-800 dark:text-emerald-200"
                  : "rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground"
          }
        >
          {c.label}
        </span>
      ))}
    </div>
  );
}