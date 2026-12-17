import { type ReactNode, useMemo, useState } from "react";
import { DataTableShell, SectionHeader } from "@/components/bits";
import { formatKpiDuration } from "@/lib/kpi-display";
import { formatNumber } from "@/lib/format";
import { compareKpiTone, kpiToneBorder, type KpiMetricTone } from "@/lib/kpi-metric-tone";
import { cn } from "@/lib/utils";
import type { KpiLeaderboardRow } from "@/components/kpi/kpi-agent-drawer";
import { KpiSlaValue, kpiSlaEmptyReason } from "@/components/kpi/kpi-sla-display";
import { KpiTimingApproxBadge } from "@/components/kpi/kpi-timing-approx-badge";
import { TEAM_KPI_COMPOSITE_TOOLTIP } from "@/lib/kpi-team-composite";

export const KPI_SLA_PENDING_COMPOSITE_TOOLTIP = "SLA pending Freshdesk weekly report";

type KpiScoringConfig = {
  scoringConfigured: boolean;
  targets: Record<string, number | null>;
  targetsExplicit: Record<string, boolean>;
};

type SortKey = "score" | "chats" | "frt" | "art" | "resolution" | "sla" | "csat" | "qa";

type StoredEntry = KpiLeaderboardRow["storedEntry"];

function storedOrMetric(
  row: KpiLeaderboardRow,
  key: "ticketsHandled" | "firstResponseHours" | "averageResponseHours" | "resolutionHours" | "slaPercent",
): number | null {
  const fromMetric = row[key]?.value;
  if (fromMetric != null && Number.isFinite(fromMetric)) return fromMetric;
  const stored = row.storedEntry as StoredEntry | undefined;
  if (!stored) return null;
  const fromStored = stored[key];
  return fromStored != null && Number.isFinite(fromStored) ? fromStored : null;
}

function metricCell(tone: KpiMetricTone, children: ReactNode, options?: { muted?: boolean }) {
  const showTint = !options?.muted && tone !== "neutral";
  return (
    <td
      className={cn(
        "px-3 py-2.5 text-right tabular-nums",
        showTint && kpiToneBorder[tone],
        showTint && "border border-transparent",
      )}
    >
      {children}
    </td>
  );
}

export function KpiLeaderboard({
  rows,
  qaByAgent,
  scoringConfig,
  workloadLabel,
  teamCompositeScore,
  teamKpiTarget,
  teamCompositeApprox = false,
  teamCompositeSlaPending = false,
  timingMetricsAvailable = true,
  timingApprox = false,
  timingApproxUpdatedAt,
  timingExportDelayed = false,
  overallApproxTooltip,
  periodType = "weekly",
  onRowClick,
}: {
  rows: KpiLeaderboardRow[];
  qaByAgent: Record<string, number>;
  scoringConfig: KpiScoringConfig;
  workloadLabel: string | null;
  teamCompositeScore?: number | null;
  teamKpiTarget?: number | null;
  teamCompositeApprox?: boolean;
  teamCompositeSlaPending?: boolean;
  timingMetricsAvailable?: boolean;
  timingApprox?: boolean;
  timingApproxUpdatedAt?: string | null;
  timingExportDelayed?: boolean;
  overallApproxTooltip?: string | null;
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
          return storedOrMetric(row, "ticketsHandled");
        case "frt":
          return storedOrMetric(row, "firstResponseHours");
        case "art":
          return storedOrMetric(row, "averageResponseHours");
        case "resolution":
          return storedOrMetric(row, "resolutionHours");
        case "sla":
          return storedOrMetric(row, "slaPercent");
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

  const teamMet =
    teamCompositeScore != null && teamKpiTarget != null ? teamCompositeScore >= teamKpiTarget : null;
  const teamHeader =
    teamCompositeScore != null && teamKpiTarget != null ? (
      <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1 whitespace-nowrap text-xs text-muted-foreground">
        <span className="cursor-help tabular-nums text-foreground" title={TEAM_KPI_COMPOSITE_TOOLTIP}>
          Team KPI {formatNumber(teamCompositeScore, 1)}/100 · target {teamKpiTarget}
        </span>
        <span
          className={cn(
            "inline-block size-2 shrink-0 rounded-full",
            teamMet === true && "bg-emerald-500",
            teamMet === false && "bg-rose-500",
            teamMet == null && "bg-muted-foreground/40",
          )}
          aria-hidden
        />
        {teamCompositeApprox || teamCompositeSlaPending ? (
          <KpiTimingApproxBadge
            periodType={periodType}
            timingApproxUpdatedAt={timingApproxUpdatedAt}
            timingExportDelayed={timingExportDelayed}
            tooltipOverride={
              teamCompositeSlaPending ? KPI_SLA_PENDING_COMPOSITE_TOOLTIP : overallApproxTooltip
            }
            size="sm"
          />
        ) : null}
        {workloadLabel ? <span>· {workloadLabel}</span> : null}
      </div>
    ) : workloadLabel ? (
      <span className="whitespace-nowrap text-xs text-muted-foreground">{workloadLabel}</span>
    ) : null;

  return (
    <section className="mt-8">
      <SectionHeader title="Agent leaderboard" action={teamHeader} className="mb-3" />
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
                  <span className="inline-flex w-full items-center justify-end gap-1">
                    Overall KPI
                    {timingApprox ? (
                      <KpiTimingApproxBadge
                        periodType={periodType}
                        timingApproxUpdatedAt={timingApproxUpdatedAt}
                        timingExportDelayed={timingExportDelayed}
                        tooltipOverride={overallApproxTooltip}
                        size="sm"
                      />
                    ) : null}
                  </span>
                </th>
              ) : null}
              {th("chats", "Chats", "right")}
              {showTiming ? th("frt", "FRT") : null}
              {showTiming ? th("art", "ART") : null}
              {showTiming ? th("resolution", "Resolution") : null}
              {th("sla", "SLA", "right")}
              {th("csat", "CSAT")}
              {th("qa", "QA")}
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
              const frtVal = storedOrMetric(row, "firstResponseHours");
              const artVal = storedOrMetric(row, "averageResponseHours");
              const resVal = storedOrMetric(row, "resolutionHours");
              const slaVal = storedOrMetric(row, "slaPercent");
              const chatsVal = storedOrMetric(row, "ticketsHandled");
              const frtTone = compareKpiTone(frtVal, goal("firstResponseHours"), "lte");
              const artTone = compareKpiTone(artVal, goal("averageResponseHours"), "lte");
              const resTone = compareKpiTone(resVal, goal("resolutionHours"), "lte");
              const slaTone = compareKpiTone(slaVal, goal("slaPercent"), "gte");
              const csatTone = compareKpiTone(Number.isFinite(csatVal!) ? csatVal : null, goal("csatPercent"), "gte");
              const qaTone = compareKpiTone(qa ?? null, goal("qaPercent"), "gte");
              const csatMuted =
                !csatMetric ||
                csatMetric.actualLabel === "No surveys" ||
                csatMetric.actualLabel === "No data";
              const qaMuted = qa == null;
              return (
                <tr
                  key={row.id}
                  className="cursor-pointer border-t border-border/50 hover:bg-muted/25"
                  onClick={() => onRowClick(row)}
                >
                  <td className="whitespace-nowrap px-3 py-2.5 font-medium">{row.agentName}</td>
                  {showTiming ? (
                    <td className="px-3 py-2.5 text-right">
                      <span className="inline-flex items-center justify-end gap-1.5">
                        <span
                          className="mr-1 inline-block h-2 w-16 overflow-hidden rounded-full bg-muted align-middle"
                          aria-hidden
                        >
                          <span
                            className={cn("block h-full rounded-full", score != null ? "bg-emerald-500" : "bg-muted-foreground/20")}
                            style={{ width: `${Math.min(100, Math.max(0, score ?? 0))}%` }}
                          />
                        </span>
                        <span className="tabular-nums" title={row.scorecard?.statusMessage ?? undefined}>
                          {score != null ? formatNumber(score, 1) : row.scorecard?.compositeDisplay === "—" ? "—" : row.scorecard?.compositeDisplay ?? "—"}
                        </span>
                        {row.scorecard?.compositeRenormalizedWithoutSla ? (
                          <KpiTimingApproxBadge
                            periodType={periodType}
                            timingApproxUpdatedAt={timingApproxUpdatedAt}
                            timingExportDelayed={timingExportDelayed}
                            tooltipOverride={KPI_SLA_PENDING_COMPOSITE_TOOLTIP}
                            size="sm"
                          />
                        ) : null}
                      </span>
                    </td>
                  ) : null}
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {row.hasKpiData || chatsVal != null ? formatNumber(chatsVal, 0) : "—"}
                  </td>
                  {showTiming ? metricCell(frtTone, formatKpiDuration(frtVal), { muted: frtVal == null }) : null}
                  {showTiming ? metricCell(artTone, formatKpiDuration(artVal), { muted: artVal == null }) : null}
                  {showTiming ? metricCell(resTone, formatKpiDuration(resVal), { muted: resVal == null }) : null}
                  {metricCell(
                    slaTone,
                    <KpiSlaValue
                      value={slaVal}
                      muted={slaVal == null}
                      emptyReason={kpiSlaEmptyReason({
                        slaPendingWeekly: teamCompositeSlaPending,
                        ticketsHandled: chatsVal,
                      })}
                      className="inline-block max-w-[11rem] text-right"
                    />,
                    { muted: slaVal == null },
                  )}
                  {metricCell(csatTone, csatCell(row), { muted: csatMuted })}
                  {metricCell(
                    qaTone,
                    qa != null ? `${formatNumber(qa, 1)}/100` : "No QA",
                    { muted: qaMuted },
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </DataTableShell>
    </section>
  );
}