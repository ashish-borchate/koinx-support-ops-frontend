import type { ReactNode } from "react";
import { ApproxBadge } from "@/components/design/approx-badge";
import { formatWhen } from "@/lib/format";
import { cn } from "@/lib/utils";

export type KpiTimingSource = "pdf" | "export_approx" | "none";

export type KpiTimingDisplayContext = {
  timingSource?: KpiTimingSource;
  timingApproxUpdatedAt?: string | null;
  timingExportDelayed?: boolean;
  periodType?: "weekly" | "monthly";
  slaApproxFromWeeklyPdfs?: boolean;
  weeklySlaApproxTooltip?: string | null;
};

export function isKpiTimingApprox(ctx: KpiTimingDisplayContext | undefined): boolean {
  return ctx?.timingSource === "export_approx";
}

export function isKpiSlaApprox(ctx: KpiTimingDisplayContext | undefined): boolean {
  return Boolean(ctx?.slaApproxFromWeeklyPdfs);
}

export function isKpiOverallApprox(ctx: KpiTimingDisplayContext | undefined): boolean {
  return isKpiTimingApprox(ctx) || isKpiSlaApprox(ctx);
}

const KPI_TIMING_ONLY_APPROX_METRIC_IDS = new Set(["frt", "avgResponse", "resolution", "art"]);

export function kpiMetricShowsApproxBadge(metricId: string, ctx: KpiTimingDisplayContext | undefined): boolean {
  if (!ctx) return false;
  if (metricId === "sla") return isKpiSlaApprox(ctx);
  if (metricId === "overall") return isKpiOverallApprox(ctx);
  if (KPI_TIMING_ONLY_APPROX_METRIC_IDS.has(metricId)) return isKpiTimingApprox(ctx);
  return false;
}

export function kpiMetricApproxTooltipText(metricId: string, ctx: KpiTimingDisplayContext): string | null {
  const timing = isKpiTimingApprox(ctx);
  const sla = isKpiSlaApprox(ctx);
  const slaTip = ctx.weeklySlaApproxTooltip?.trim() || null;
  if (metricId === "sla") return slaTip;
  if (metricId === "overall") {
    if (timing && sla && slaTip) {
      return `${kpiTimingApproxTooltipText(ctx)} SLA: ${slaTip}`;
    }
    if (timing) return kpiTimingApproxTooltipText(ctx);
    return slaTip;
  }
  if (KPI_TIMING_ONLY_APPROX_METRIC_IDS.has(metricId) && timing) return kpiTimingApproxTooltipText(ctx);
  return null;
}

export function kpiTimingApproxTooltipText(ctx: KpiTimingDisplayContext): string {
  const periodType = ctx.periodType ?? "weekly";
  const updated =
    ctx.timingApproxUpdatedAt?.trim() ?
      formatWhen(ctx.timingApproxUpdatedAt)
    : "today";
  const officialSchedule =
    periodType === "monthly" ?
      "on the 1st (monthly)"
    : "every Monday (weekly)";
  const delayedNote = ctx.timingExportDelayed
    ? " The daily export is delayed — numbers may be outdated."
    : "";
  return `Approximate KPI timing from the daily Freshdesk account export. Data as of ${updated}.${delayedNote} Official numbers update from the Freshdesk report ${officialSchedule}.`;
}

/** @deprecated Prefer `kpiMetricShowsApproxBadge` on the KPI page; export timing-only ids for legacy callers. */
export const KPI_TIMING_APPROX_METRIC_IDS = new Set(["frt", "avgResponse", "resolution", "art", "overall"]);

export function KpiTimingApproxBadge({
  periodType = "weekly",
  timingApproxUpdatedAt,
  timingExportDelayed = false,
  tooltipOverride,
  className,
  size = "default",
}: {
  periodType?: "weekly" | "monthly";
  timingApproxUpdatedAt?: string | null;
  timingExportDelayed?: boolean;
  tooltipOverride?: string | null;
  className?: string;
  size?: "default" | "sm";
}) {
  const tooltip =
    tooltipOverride?.trim() ||
    kpiTimingApproxTooltipText({
      timingSource: "export_approx",
      timingApproxUpdatedAt,
      timingExportDelayed,
      periodType,
    });
  return (
    <ApproxBadge
      tooltip={tooltip}
      delayed={timingExportDelayed}
      size={size}
      className={className}
      infoAriaLabel="About approximate KPI timing"
    />
  );
}

export function KpiTimingApproxValue({
  value,
  showApprox,
  periodType,
  timingApproxUpdatedAt,
  className,
}: {
  value: ReactNode;
  showApprox: boolean;
  periodType?: "weekly" | "monthly";
  timingApproxUpdatedAt?: string | null;
  className?: string;
}) {
  if (!showApprox) return <>{value}</>;
  return (
    <span className={cn("inline-flex flex-wrap items-center justify-end gap-1", className)}>
      <span>{value}</span>
      <KpiTimingApproxBadge periodType={periodType} timingApproxUpdatedAt={timingApproxUpdatedAt} size="sm" />
    </span>
  );
}