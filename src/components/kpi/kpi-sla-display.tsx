import { formatKpiPercent } from "@/lib/kpi-display";
import { cn } from "@/lib/utils";

export type KpiSlaEmptyReason = "pending_weekly" | "no_tickets" | "missing";

const COPY: Record<KpiSlaEmptyReason, { line: string; tip: string }> = {
  pending_weekly: {
    line: "SLA pending: weekly report arrives Monday",
    tip: "Freshdesk SLA % is filled from the weekly Agent Performance PDF after it is imported (usually Monday).",
  },
  no_tickets: {
    line: "No tickets this period",
    tip: "This agent had no scored tickets in the selected period, so SLA % is not calculated.",
  },
  missing: {
    line: "SLA not recorded",
    tip: "SLA was not imported or calculated for this period yet.",
  },
};

export function kpiSlaEmptyReason(opts: {
  slaPendingWeekly?: boolean;
  ticketsHandled?: number | null;
}): KpiSlaEmptyReason {
  if (opts.slaPendingWeekly) return "pending_weekly";
  if (opts.ticketsHandled === 0) return "no_tickets";
  return "missing";
}

export function KpiSlaValue({
  value,
  emptyReason,
  className,
  muted,
}: {
  value: number | null | undefined;
  emptyReason?: KpiSlaEmptyReason;
  className?: string;
  muted?: boolean;
}) {
  if (value != null && !Number.isNaN(value)) {
    return <span className={className}>{formatKpiPercent(value)}</span>;
  }
  const reason = emptyReason ?? "missing";
  const { line, tip } = COPY[reason];
  return (
    <span
      className={cn(
        "cursor-help text-left text-xs leading-snug",
        muted ? "text-muted-foreground" : "text-foreground",
        className,
      )}
      title={tip}
      aria-label={`${line}. ${tip}`}
    >
      {line}
    </span>
  );
}