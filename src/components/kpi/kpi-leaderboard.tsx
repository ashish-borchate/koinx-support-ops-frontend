import { type ReactNode, useMemo, useState } from "react";
import { DataTableShell, SectionHeader } from "@/components/bits";
import { formatKpiDuration, formatKpiPercent, KpiStatusChips } from "@/lib/kpi-display";
import { formatNumber } from "@/lib/format";
import { compareKpiTone, kpiToneBorder, type KpiMetricTone } from "@/lib/kpi-metric-tone";
import { cn } from "@/lib/utils";
import type { KpiLeaderboardRow } from "@/components/kpi/kpi-agent-drawer";
import { KpiTimingApproxBadge } from "@/components/kpi/kpi-timing-approx-badge";

type KpiScoringConfig = {
  scoringConfigured: boolean;
  targets: Record<string, number | null>;
  targetsExplicit: Record<string, boolean>;
};

type SortKey = "score" | "chats" | "frt" | "art" | "resolution" | "sla" | "csat" | "qa";

function metricCell(tone: KpiMetricTone, children: ReactNode) {
  return (
    <td className={cn("px-3 py-2.5 text-right tabular-nums", kpiToneBorder[tone], "border border-transparent")}>
      {children}
    </td>
  );
}

export function KpiLeaderboard({
  rows,
  qaByAgent,
  scoringConfig,
  workloadLabel,
  timingMetricsAvailable = true,
  timingApprox = false,
  timingApproxUpdatedAt,
  timingExportDelayed = false,
  periodType = "weekly",
  onRowClick,
}: {
  rows: KpiLeaderboardRow[];
  qaByAgent: Record<string, number>;
  scoringConfig: KpiScoringConfig;
  workloadLabel: string | null;
  timingMetricsAvailable?: boolean;
  timingApprox?: boolean;
  timingApproxUpdatedAt?: string | null;
  timingExportDelayed?: boolean;
  periodType?: "weekly" | "monthly";
  onRowClick: (row: KpiLeaderboardRow) => void;
}) {
  const showTiming = timingMetricsAvailable !== false;
  const [sortKey, setSortKey] = useState<SortKey>(showTiming ? "score" : "csat");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const sorted = useMemo(() => {
    const list = [...rows];
    const val = (row: KpiLeaderboardRow): number | null => {
      switch (sortKey) {
        case "score":
          return row.scorecard?.compositeScore ?? null;
        case "chats":
          return row.ticketsHandled.value;
        case "frt":
          return row.firstResponseHours.value;
        case "art":
          return row.averageResponseHours?.value ?? null;
        case "resolution":
          return row.resolutionHours.value;
        case "sla":
          return row.slaPercent.value;
        case "csat": {
          const label = row.scorecard?.metrics.find((m) => m.id === "csat")?.actualLabel;
          if (!label || label === "No surveys" || label === "No data") return null;
          const n = Number.parseFloat(label.replace("%", ""));
          return Number.isFinite(n) ? n : null;
        }
        case "qa":
          return qaByAgent[row.agentId] ?? null;
        default:
          return null;
      }
    };
    list.sort((a, b) => {
      const av = val(a) ?? -1;
      const bv = val(b) ?? -1;
      return sortDir === "desc" ? bv - av : av - bv;
    });
    return list;
  }, [qaByAgent, rows, sortDir, sortKey]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const th = (key: SortKey, label: string, align: "left" | "right" = "right") => (
    <th
      className={cn("cursor-pointer px-3 py-3 font-medium hover:text-foreground", align === "right" && "text-right")}
      onClick={() => toggleSort(key)}
    >
      {label}
    </th>
  );

  const goal = (key: keyof KpiScoringConfig["targets"]) =>
    scoringConfig.scoringConfigured && scoringConfig.targetsExplicit[key] ? scoringConfig.targets[key] : null;

  function csatCell(row: KpiLeaderboardRow) {
    const m = row.scorecard?.metrics.find((x) => x.id === "csat");
    if (!m) return "No data";
    if (m.actualLabel === "No surveys") return <span className="text-muted-foreground">No surveys</span>;
    if (m.actualLabel === "No data") return <span className="text-muted-foreground">No data</span>;
    return m.actualLabel;
  }

  return (
    <section>
      <SectionHeader title="Agent leaderboard" action={workloadLabel ? <span className="text-xs text-muted-foreground">{workloadLabel}</span> : null} />
      <DataTableShell className="overflow-x-auto">
        <table className="w-full min-w-[56rem] text-sm">
          <thead className="border-b bg-muted/20 text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-3 text-left font-medium">Agent</th>
              {showTiming ? (
                <th
                  className="cursor-pointer px-3 py-3 text-right font-medium hover:text-foreground"
                  onClick={() => toggleSort("score")}
                >
                  <span className="inline-flex items-center justify-end gap-1">
                    Overall KPI
                    {timingApprox ? (
                      <KpiTimingApproxBadge
                        periodType={periodType}
                        timingApproxUpdatedAt={timingApproxUpdatedAt}
                        timingExportDelayed={timingExportDelayed}
                        size="sm"
                      />
                    ) : null}
                  </span>
                </th>
              ) : null}
              {th("chats", "Chats")}
              {showTiming ? th("frt", "FRT") : null}
              {showTiming ? th("art", "ART") : null}
              {showTiming ? th("resolution", "Resolution") : null}
              {th("sla", "SLA")}
              {th("csat", "CSAT")}
              {th("qa", "QA")}
              <th className="px-3 py-3 text-left font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((row) => {
              const score = row.scorecard?.compositeScore;
              const qa = qaByAgent[row.agentId];
              const csatMetric = row.scorecard?.metrics.find((m) => m.id === "csat");
              const csatVal =
                csatMetric && csatMetric.actualLabel !== "No surveys" && csatMetric.actualLabel !== "No data"
                  ? Number.parseFloat(csatMetric.actualLabel.replace("%", ""))
                  : null;
              const frtTone = compareKpiTone(row.firstResponseHours.value, goal("firstResponseHours"), "lte");
              const artTone = compareKpiTone(row.averageResponseHours?.value ?? null, goal("averageResponseHours"), "lte");
              const resTone = compareKpiTone(row.resolutionHours.value, goal("resolutionHours"), "lte");
              const slaTone = compareKpiTone(row.slaPercent.value, goal("slaPercent"), "gte");
              const csatTone = compareKpiTone(Number.isFinite(csatVal!) ? csatVal : null, goal("csatPercent"), "gte");
              const qaTone = compareKpiTone(qa ?? null, goal("qaPercent"), "gte");
              return (
                <tr
                  key={row.id}
                  className="cursor-pointer border-t border-border/50 hover:bg-muted/25"
                  onClick={() => onRowClick(row)}
                >
                  <td className="whitespace-nowrap px-3 py-2.5 font-medium">{row.agentName}</td>
                  {showTiming ? (
                    <td className="px-3 py-2.5 text-right">
                      <span
                        className="mr-2 inline-block h-2 w-16 overflow-hidden rounded-full bg-muted align-middle"
                        aria-hidden
                      >
                        <span
                          className={cn("block h-full rounded-full", score != null ? "bg-emerald-500" : "bg-muted-foreground/20")}
                          style={{ width: `${Math.min(100, Math.max(0, score ?? 0))}%` }}
                        />
                      </span>
                      <span
                        className="ml-2 tabular-nums"
                        title={row.scorecard?.statusMessage ?? undefined}
                      >
                        {score != null ? formatNumber(score, 1) : row.scorecard?.compositeDisplay === "—" ? "—" : row.scorecard?.compositeDisplay ?? "—"}
                      </span>
                    </td>
                  ) : null}
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {row.hasKpiData ? formatNumber(row.ticketsHandled.value, 0) : "—"}
                  </td>
                  {showTiming ? metricCell(frtTone, formatKpiDuration(row.firstResponseHours.value)) : null}
                  {showTiming ? metricCell(artTone, formatKpiDuration(row.averageResponseHours?.value)) : null}
                  {showTiming ? metricCell(resTone, formatKpiDuration(row.resolutionHours.value)) : null}
                  {metricCell(slaTone, formatKpiPercent(row.slaPercent.value))}
                  {metricCell(csatTone, csatCell(row))}
                  {metricCell(qaTone, qa != null ? `${formatNumber(qa, 1)}/100` : "No QA")}
                  <td className="px-3 py-2.5">
                    {row.reportingStatus?.chips ? <KpiStatusChips chips={row.reportingStatus.chips} /> : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </DataTableShell>
    </section>
  );
}