import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { HUB_DRAWER_CLASS } from "@/lib/hub-layout";
import { formatKpiDuration, formatKpiPercent, KpiStatusChips, type KpiStatusChip } from "@/lib/kpi-display";
import { formatNumber } from "@/lib/format";
import { formatKpiTargetThreshold } from "@/lib/kpi-target-format";
import { cn } from "@/lib/utils";
import { MetricBreakdownCardGrid, type MetricBreakdownCardItem } from "@/components/kpi/scorecard-breakdown-panel";
import { KpiTimingPendingCard } from "@/components/kpi/kpi-timing-pending-card";
import { KpiTimingApproxBadge } from "@/components/kpi/kpi-timing-approx-badge";
import { earnedPointsTone } from "@/lib/kpi-metric-tone";

type Scorecard = {
  compositeScore: number | null;
  compositeDisplay: string;
  statusMessage?: string | null;
  compositeRenormalizedWithoutSla?: boolean;
  metrics: Array<{
    id: string;
    label: string;
    actualLabel: string;
    target: number | null;
    weight: number;
    points: number | null;
    pointsDisplay: string;
  }>;
};

export type KpiLeaderboardRow = {
  id: string;
  agentId: string;
  agentName: string;
  hasKpiData: boolean;
  storedEntry?: {
    ticketsHandled: number | null;
    firstResponseHours: number | null;
    averageResponseHours: number | null;
    resolutionHours: number | null;
    slaPercent: number | null;
  };
  ticketsHandled: { value: number | null };
  firstResponseHours: { value: number | null };
  averageResponseHours: { value: number | null };
  resolutionHours: { value: number | null };
  slaPercent: { value: number | null };
  scorecard?: Scorecard;
  reportingStatus?: { complete: boolean; chips: KpiStatusChip[] };
};

export function KpiAgentDrawer({
  row,
  rank,
  qaScore,
  timingMetricsAvailable = true,
  timingPendingMessage,
  timingApprox = false,
  timingApproxUpdatedAt,
  timingExportDelayed = false,
  overallApproxTooltip,
  slaApproxFromWeeklyPdfs = false,
  weeklySlaApproxTooltip,
  periodType = "weekly",
  open,
  onOpenChange,
}: {
  row: KpiLeaderboardRow | null;
  rank: number | null;
  qaScore: number | null;
  timingMetricsAvailable?: boolean;
  timingPendingMessage?: string | null;
  timingApprox?: boolean;
  timingApproxUpdatedAt?: string | null;
  timingExportDelayed?: boolean;
  overallApproxTooltip?: string | null;
  slaApproxFromWeeklyPdfs?: boolean;
  weeklySlaApproxTooltip?: string | null;
  periodType?: "weekly" | "monthly";
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  if (!row) return null;
  const showTiming = timingMetricsAvailable !== false;
  const sc = row.scorecard;

  const cards: MetricBreakdownCardItem[] =
    sc?.metrics.map((m) => {
      const isPercent = m.id === "sla" || m.id === "csat" || m.id === "qa";
      const targetLabel =
        m.target == null
          ? "not configured"
          : isPercent
            ? `${formatNumber(m.target, 0)}%`
            : formatKpiTargetThreshold(m.id, m.target);
      const label =
        m.id === "sla" && slaApproxFromWeeklyPdfs ? (
          <span className="inline-flex flex-wrap items-center gap-1">
            {m.label}
            <KpiTimingApproxBadge periodType={periodType} tooltipOverride={weeklySlaApproxTooltip} size="sm" />
          </span>
        ) : (
          m.label
        );
      return {
        id: m.id,
        label,
        value: m.actualLabel,
        targetLabel,
        weight: m.weight,
        pointsDisplay: m.points != null ? m.pointsDisplay : null,
        tone: m.points != null ? earnedPointsTone(m.points, m.weight) : "neutral",
      };
    }) ?? [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className={cn(
          HUB_DRAWER_CLASS,
          "w-[min(100vw,60vw)] overflow-y-auto p-0 sm:max-w-[60vw]",
        )}
      >
        <div className="p-6 space-y-4">
          <SheetHeader className="text-left">
            <SheetTitle>{row.agentName}</SheetTitle>
            {showTiming && rank != null ? (
              <p className="text-sm text-muted-foreground">Rank #{rank} this period</p>
            ) : null}
          </SheetHeader>
          {!showTiming ? <KpiTimingPendingCard message={timingPendingMessage} /> : null}
          {showTiming ? (
            <div className="flex items-center gap-4">
              <div className="flex flex-col items-center gap-1">
                <div
                  className="flex size-20 items-center justify-center rounded-full border-4 border-primary/30 text-xl font-semibold tabular-nums"
                  aria-label="Overall KPI"
                >
                  {sc?.compositeScore != null ? formatNumber(sc.compositeScore, 1) : sc?.compositeDisplay ?? "—"}
                </div>
                {timingApprox ? (
                  <KpiTimingApproxBadge
                    periodType={periodType}
                    timingApproxUpdatedAt={timingApproxUpdatedAt}
                    timingExportDelayed={timingExportDelayed}
                    tooltipOverride={overallApproxTooltip}
                    size="sm"
                  />
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                {row.reportingStatus?.chips ? <KpiStatusChips chips={row.reportingStatus.chips} /> : null}
                <p className="mt-2 text-xs text-muted-foreground">
                  {formatNumber(row.ticketsHandled.value, 0)} chats · QA{" "}
                  {qaScore != null ? `${formatNumber(qaScore, 1)}/100` : "No QA"}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {formatNumber(row.ticketsHandled.value, 0)} chats · QA{" "}
              {qaScore != null ? `${formatNumber(qaScore, 1)}/100` : "No QA"}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
            {showTiming ? <Mini label="FRT" value={formatKpiDuration(row.firstResponseHours.value)} /> : null}
            {showTiming ? <Mini label="ART" value={formatKpiDuration(row.averageResponseHours?.value)} /> : null}
            {showTiming ? <Mini label="Resolution" value={formatKpiDuration(row.resolutionHours.value)} /> : null}
            <Mini label="SLA" value={formatKpiPercent(row.slaPercent.value)} />
            <Mini label="CSAT" value={sc?.metrics.find((m) => m.id === "csat")?.actualLabel ?? "No data"} />
            <Mini label="QA" value={qaScore != null ? `${formatNumber(qaScore, 1)}/100` : "No QA"} />
          </div>
          {showTiming && cards.length ? (
            <div>
              <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Earned / weight</p>
              <MetricBreakdownCardGrid items={cards} />
            </div>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border bg-muted/20 px-2 py-2">
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className="text-sm font-semibold tabular-nums">{value}</p>
    </div>
  );
}