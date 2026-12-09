import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { Empty } from "@/components/bits";
import { StatTile, type StatTileTone } from "@/components/design/stat-tile";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { attentionChipTone } from "./attention-chip-styles";
import type { MetricDrillDown, TeamDashboard } from "./types";
import { fmtNum } from "./types";

function GuidesCell({ done, required, scheduleOff }: { done: number; required: number; scheduleOff: boolean }) {
  if (scheduleOff) {
    return (
      <span className="inline-flex rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
        Off
      </span>
    );
  }
  return <>{done}/{required}</>;
}

export function TeamOverviewSkeleton() {
  return (
    <div className="animate-pulse space-y-3">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-24 rounded-xl bg-muted/40" />
        ))}
      </div>
      <div className="h-52 rounded-xl border bg-muted/30" />
    </div>
  );
}

type SummaryFilter = "all" | "guides" | "qa" | "kpi" | "followups" | "overdue";

type Props = {
  data: TeamDashboard;
  onSelectAgent: (agentId: string) => void;
  onOpenDetails: (agentId: string, metric: MetricDrillDown) => void;
};

export function TeamOverviewView({ data, onSelectAgent, onOpenDetails }: Props) {
  const [summaryFilter, setSummaryFilter] = useState<SummaryFilter>("all");
  const rows = useMemo(() => {
    const list = [...data.comparison].sort((a, b) => a.name.localeCompare(b.name));
    switch (summaryFilter) {
      case "guides":
        return list.filter((r) => (r.pgCompliancePercent ?? 100) < 100);
      case "qa":
        return list.filter((r) => r.qaAverage != null);
      case "kpi":
        return list.filter((r) => r.kpiScore != null);
      case "overdue":
        return list.filter((r) => r.riOverdueNow > 0);
      case "followups":
        return list.filter((r) => r.openTeamAttention > 0);
      default:
        return list;
    }
  }, [data.comparison, summaryFilter]);

  const o = data.overview;
  const kpiAvg = useMemo(() => {
    const scores = data.comparison.map((r) => r.kpiScore).filter((v): v is number => v != null);
    if (!scores.length) return null;
    return scores.reduce((a, b) => a + b, 0) / scores.length;
  }, [data.comparison]);

  const pgPct = typeof o.pgCompliancePercent === "number" ? o.pgCompliancePercent : null;
  const qaTeam = typeof o.qaAverageTeam === "number" ? o.qaAverageTeam : null;
  const attentionOpen = Number(o.teamAttentionOpen ?? 0);
  const overdueTotal = Number(o.riOverdueNowTotal ?? 0);

  const tiles: { id: SummaryFilter; label: string; value: string; tone: StatTileTone }[] = [
    {
      id: "guides",
      label: "Guide compliance",
      value: pgPct != null ? `${formatNumber(pgPct, 1)}%` : "—",
      tone: pgPct != null && pgPct < 100 ? "warning" : "success",
    },
    {
      id: "qa",
      label: "QA average",
      value: qaTeam != null ? formatNumber(qaTeam, 1) : "—",
      tone: "default",
    },
    {
      id: "kpi",
      label: "KPI average",
      value: kpiAvg != null ? formatNumber(kpiAvg, 1) : "—",
      tone: "default",
    },
    {
      id: "followups",
      label: "Open follow-ups",
      value: String(attentionOpen),
      tone: attentionOpen > 0 ? "warning" : "success",
    },
    {
      id: "overdue",
      label: "Overdue",
      value: String(overdueTotal),
      tone: overdueTotal > 0 ? "critical" : "success",
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        {tiles.map((tile) => (
          <StatTile
            key={tile.id}
            label={tile.label}
            value={tile.value}
            tone={tile.tone}
            onClick={() => setSummaryFilter((f) => (f === tile.id ? "all" : tile.id))}
            className={cn(summaryFilter === tile.id && "ring-2 ring-primary/40")}
          />
        ))}
      </div>

      {rows.length === 0 ? (
        <Empty title="No agents" body="No support-scope agents match this filter." />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-[var(--shadow-card)]">
          <table className="w-full min-w-[1100px] text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                <th className="px-3 py-2 font-medium">Agent</th>
                <th className="px-3 py-2 font-medium text-right">Guides</th>
                <th className="px-3 py-2 font-medium text-right">Compliance</th>
                <th className="px-3 py-2 font-medium text-right">Feedback</th>
                <th className="px-3 py-2 font-medium text-right">Issues</th>
                <th className="px-3 py-2 font-medium text-right">QA</th>
                <th className="px-3 py-2 font-medium text-right">KPI</th>
                <th className="px-3 py-2 font-medium text-right">Overdue</th>
                <th className="px-3 py-2 font-medium">Attention</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.agentId}
                  className="cursor-pointer border-b last:border-0 hover:bg-muted/30"
                  onClick={() => onSelectAgent(row.agentId)}
                >
                  <td className="whitespace-nowrap px-3 py-2 font-medium text-primary">{row.name}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    <GuidesCell
                      done={row.pgAuditsDone}
                      required={row.pgAuditsRequired}
                      scheduleOff={row.pgScheduleOff}
                    />
                  </td>
                  <td className={cn("px-3 py-2 text-right tabular-nums", tonePg(row.pgCompliancePercent))}>
                    {row.pgCompliancePercent != null ? `${formatNumber(row.pgCompliancePercent, 0)}%` : "—"}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{row.productFeedbackSubmitted ?? "—"}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{row.riResolved}</td>
                  <td className="px-3 py-2 text-right tabular-nums" onClick={(e) => { e.stopPropagation(); onOpenDetails(row.agentId, "qa"); }}>
                    <WeeklyMetric value={fmtNum(row.qaAverage)} fromThisWeek={row.qaFromThisWeek} />
                  </td>
                  <td className="px-3 py-2 text-right" onClick={(e) => { e.stopPropagation(); onOpenDetails(row.agentId, "kpi"); }}>
                    <KpiBar
                      score={row.kpiScore}
                      label={row.kpiComposite ?? "—"}
                      fromThisWeek={row.kpiFromThisWeek}
                    />
                  </td>
                  <td className={cn("px-3 py-2 text-right tabular-nums", row.riOverdueNow > 0 && "font-medium text-destructive")}>
                    {row.riOverdueNow}
                  </td>
                  <td className="px-3 py-2">
                    <AttentionChips chips={row.attentionChips ?? []} period={data.period} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function tonePg(pct: number | null) {
  if (pct == null) return "";
  if (pct >= 100) return "text-emerald-700 dark:text-emerald-400";
  if (pct >= 80) return "text-amber-800 dark:text-amber-200";
  return "text-red-700 dark:text-red-400";
}

function WeeklyMetric({ value, fromThisWeek }: { value: string; fromThisWeek?: boolean }) {
  return (
    <span className="inline-flex flex-col items-end leading-tight">
      <span>{value}</span>
      {fromThisWeek ? <span className="text-[10px] text-muted-foreground">this week</span> : null}
    </span>
  );
}

function KpiBar({
  score,
  label,
  fromThisWeek,
}: {
  score: number | null;
  label: string;
  fromThisWeek?: boolean;
}) {
  const pct = score != null ? Math.min(100, Math.max(0, score)) : 0;
  const showBar = score != null;
  return (
    <span className="inline-flex items-center gap-2">
      <span className="inline-block h-2 w-14 overflow-hidden rounded-full bg-muted">
        {showBar ? <span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} /> : null}
      </span>
      <span className="inline-flex flex-col items-end leading-tight">
        <span className="tabular-nums">{label}</span>
        {fromThisWeek ? <span className="text-[10px] text-muted-foreground">this week</span> : null}
      </span>
    </span>
  );
}

function AttentionChips({
  chips,
  period,
}: {
  chips: string[];
  period: TeamDashboard["period"];
}) {
  if (!chips.length) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {chips.map((chip) => {
        const tone = attentionChipTone(chip, period);
        return (
          <span
            key={chip}
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-medium",
              tone === "good" && "bg-emerald-500/15 text-emerald-900 dark:text-emerald-200",
              tone === "red" && "bg-red-500/15 text-red-900 dark:text-red-200",
              tone === "amber" && "bg-amber-500/15 text-amber-900 dark:text-amber-200",
              tone === "neutral" && "bg-muted text-muted-foreground",
            )}
          >
            {chip}
          </span>
        );
      })}
    </div>
  );
}

export function TrendArrow({ delta }: { delta: number | null }) {
  if (delta == null || delta === 0) return <Minus className="size-3 text-muted-foreground" />;
  if (delta > 0) return <ArrowUp className="size-3 text-emerald-600" />;
  return <ArrowDown className="size-3 text-red-600" />;
}