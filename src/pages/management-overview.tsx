import { Fragment, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Info } from "lucide-react";
import { DataTableShell, ErrorBlock, LoadingBlock, PageHeader } from "@/components/bits";
import { ManagementCompareDialog } from "@/components/management/management-compare-dialog";
import {
  ManagementOperationalDetailsDialog,
} from "@/components/management/management-operational-details-dialog";
import {
  COMPLETED_WORK_CATEGORIES,
  liveModuleLabel,
  type DrillDownTarget,
  type ManagementDrillModule,
} from "@/components/management/management-drill-down.constants";
import {
  KpiPerformanceDeepLink,
  ScorecardBreakdownPanel,
} from "@/components/kpi/scorecard-breakdown-panel";
import { KpiBreakdownDialog, type KpiBreakdownRequest } from "@/components/kpi-breakdown-dialog";
import {
  isKpiTimingApprox,
  KpiTimingApproxBadge,
  KPI_TIMING_APPROX_METRIC_IDS,
} from "@/components/kpi/kpi-timing-approx-badge";
import { KpiCsatValue } from "@/components/kpi/kpi-csat-display";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import {
  formatMonth,
  formatNumber,
  formatWeek,
  lastCompletedWeekStart,
  monthKey,
  recentMonths,
  recentWeeks,
} from "@/lib/format";
import { formatKpiTargetLine } from "@/lib/kpi-target-format";
import { cn } from "@/lib/utils";
import { STALE } from "@/lib/query-client";

type Scorecard = {
  compositeScore: number | null;
  compositeDisplay: string;
  metrics: {
    id: string;
    label: string;
    direction?: "higher" | "lower";
    actual?: number | null;
    actualLabel: string;
    target: number | null;
    weight: number;
    points: number | null;
    pointsDisplay: string;
  }[];
};

type MetricTargetTone = "met" | "miss" | "na" | "neutral";

function metricTargetTone(
  metricId: string,
  m: Scorecard["metrics"][number] | undefined,
): MetricTargetTone {
  if (!m || m.target == null) return "neutral";
  if (m.actual == null) return "na";
  const higher = m.direction === "higher" || metricId === "qa" || metricId === "csat" || metricId === "sla";
  return higher ? (m.actual >= m.target ? "met" : "miss") : m.actual <= m.target ? "met" : "miss";
}

function overallCompositeTone(score: number | null | undefined): MetricTargetTone {
  if (score == null) return "na";
  if (score >= 80) return "met";
  if (score >= 60) return "miss";
  return "miss";
}

const METRIC_TONE_STYLES: Record<
  MetricTargetTone,
  { card: string; value: string; badge: string; label: string }
> = {
  met: {
    card: "border-2 border-emerald-400/70 bg-emerald-50/50 shadow-sm dark:border-emerald-700/80 dark:bg-emerald-950/25",
    value: "text-emerald-900 dark:text-emerald-100",
    badge: "border-emerald-200/90 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200",
    label: "On target",
  },
  miss: {
    card: "border-2 border-amber-400/70 bg-amber-50/55 shadow-sm dark:border-amber-700/70 dark:bg-amber-950/25",
    value: "text-amber-950 dark:text-amber-100",
    badge: "border-amber-200/90 bg-amber-500/10 text-amber-900 dark:text-amber-100",
    label: "Below target",
  },
  na: {
    card: "border-2 border-border/80 bg-muted/15 shadow-sm",
    value: "text-muted-foreground",
    badge: "border-border/60 bg-muted/35 text-muted-foreground",
    label: "No data",
  },
  neutral: {
    card: "border-2 border-border/80 bg-card shadow-sm",
    value: "text-foreground",
    badge: "border-border/60 bg-muted/30 text-muted-foreground",
    label: "",
  },
};

type OverviewPayload = {
  period: {
    type: "weekly" | "monthly";
    key: string;
    label: string;
    partial: boolean;
    previousLabel: string;
  };
  team: { scorecard: Scorecard | null; delta: { overall: number | null; metrics: Record<string, number> } };
  agents: {
    id: string;
    name: string;
    scorecard: Scorecard | null;
    hasKpiRow: boolean;
    qaReviewCount: number;
    delta: { overall: number | null };
  }[];
  completed: Record<string, Record<string, number | string | undefined>>;
  live: Record<string, { categoryKey: string; label: string; count: number; href?: string; tone?: string }[]>;
  kpiTiming?: {
    timingSource?: "pdf" | "export_approx" | "none";
    timingApproxUpdatedAt?: string | null;
    timingExportDelayed?: boolean;
  };
};

function deltaText(value: number | null, suffix = " pts") {
  if (value == null) return "—";
  if (value === 0) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${formatNumber(value, 1)}${suffix}`;
}

function MetricCard({
  title,
  titleAdornment,
  value,
  target,
  targetBadge,
  earned,
  delta,
  prominent,
  footnote,
  tone = "neutral",
  onClick,
}: {
  title: string;
  titleAdornment?: ReactNode;
  value: ReactNode;
  target: string;
  targetBadge?: string | null;
  earned?: string;
  delta?: string | null;
  prominent?: boolean;
  footnote?: string;
  tone?: MetricTargetTone;
  onClick?: () => void;
}) {
  const Wrapper = onClick ? "button" : "div";
  const hasDetails = Boolean(earned || delta || footnote || target);
  const styles = METRIC_TONE_STYLES[tone];
  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "relative flex min-h-[4.25rem] w-full flex-col justify-between overflow-hidden rounded-lg px-2.5 py-2 text-left",
        styles.card,
        onClick &&
          "cursor-pointer transition-colors hover:bg-muted/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      )}
    >
      <div className="flex items-start justify-between gap-1">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <p className="text-[9px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">{title}</p>
            {titleAdornment}
            {styles.label ? (
              <span
                className={cn(
                  "inline-flex shrink-0 rounded-full border px-1.5 py-px text-[9px] font-semibold leading-none",
                  styles.badge,
                )}
              >
                {styles.label}
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {hasDetails ? (
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="size-5 text-muted-foreground/80"
                  aria-label={`${title} details`}
                  title={`${title} details`}
                  onClick={(e) => e.stopPropagation()}
                >
                  <Info className="size-3" />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-56 space-y-1 text-xs" onClick={(e) => e.stopPropagation()}>
                <p className="text-muted-foreground">{footnote ?? target}</p>
                {footnote && target !== footnote ? <p className="text-muted-foreground">{target}</p> : null}
                {earned ? <p className="text-muted-foreground">{earned}</p> : null}
                {delta ? <p className="font-medium text-foreground">vs prior period: {delta}</p> : null}
              </PopoverContent>
            </Popover>
          ) : null}
        </div>
      </div>
      <div className="mt-1 flex items-end justify-between gap-2">
        <p
          className={cn(
            "font-semibold tabular-nums leading-none tracking-tight",
            styles.value,
            prominent ? "text-xl sm:text-2xl" : "text-lg sm:text-xl",
          )}
        >
          {value}
        </p>
        {targetBadge ? (
          <span className="shrink-0 text-[9px] font-medium tabular-nums text-muted-foreground">{targetBadge}</span>
        ) : null}
      </div>
    </Wrapper>
  );
}

type WorkstreamRow = { categoryKey: string; label: string; count: number; tone?: string };

function workstreamCountClass(row: WorkstreamRow, live?: boolean): string {
  if (row.count <= 0) return "text-[11px] font-normal tabular-nums text-muted-foreground/40";
  if (row.tone === "critical") return "text-sm font-bold tabular-nums text-destructive";
  if (row.tone === "warning") return "text-sm font-bold tabular-nums text-amber-800 dark:text-amber-200";
  if (live) return "text-sm font-bold tabular-nums text-sky-900 dark:text-sky-100";
  return "text-sm font-bold tabular-nums text-emerald-800 dark:text-emerald-200";
}

function workstreamLabelClass(row: WorkstreamRow, clickable: boolean): string {
  const base = row.count > 0 ? "text-foreground" : "text-muted-foreground/55";
  return cn("min-w-0 truncate text-left text-[11px] leading-tight", base, clickable && "hover:underline");
}

function WorkstreamRowLine({
  row,
  live,
  onMetricClick,
}: {
  row: WorkstreamRow;
  live?: boolean;
  onMetricClick?: (categoryKey: string, count: number) => void;
}) {
  const clickable = Boolean(onMetricClick);
  const label = clickable ? (
    <button
      type="button"
      className={workstreamLabelClass(row, true)}
      onClick={() => onMetricClick!(row.categoryKey, row.count)}
    >
      {row.label}
    </button>
  ) : (
    <span className={workstreamLabelClass(row, false)}>{row.label}</span>
  );

  return (
    <li className="flex items-center justify-between gap-2 py-0.5">
      {label}
      <span className={workstreamCountClass(row, live)}>{formatNumber(row.count, 0)}</span>
    </li>
  );
}

function WorkstreamBlock({
  title,
  rows,
  period,
  liveBadge,
  onMetricClick,
}: {
  title: string;
  rows: WorkstreamRow[];
  period?: boolean;
  liveBadge?: boolean;
  onMetricClick?: (categoryKey: string, count: number) => void;
}) {
  const activeRows = rows.filter((r) => r.count > 0);
  const zeroRows = rows.filter((r) => r.count === 0);
  const allZero = activeRows.length === 0;
  const activeTotal = activeRows.reduce((sum, r) => sum + r.count, 0);

  return (
    <div className="rounded-lg border border-border/55 bg-card px-2.5 py-2">
      <div className="flex items-start justify-between gap-2">
        <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-semibold text-foreground">
          <span className="truncate">{title}</span>
          {liveBadge ? (
            <span className="shrink-0 rounded-full bg-emerald-500/12 px-1.5 py-px text-[8px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-200">
              Live
            </span>
          ) : null}
        </p>
        {!allZero ? (
          <span className="shrink-0 text-[10px] font-semibold tabular-nums text-muted-foreground">
            {formatNumber(activeTotal, 0)}
          </span>
        ) : null}
      </div>
      {period ? (
        <p className="mt-0.5 text-[10px] leading-none text-muted-foreground/70">Selected period</p>
      ) : null}

      {allZero ? (
        <div className="mt-1.5">
          <p className="text-[11px] text-muted-foreground/80">No activity</p>
          <details className="group mt-1">
            <summary className="cursor-pointer list-none text-[10px] text-muted-foreground/65 underline-offset-2 hover:underline [&::-webkit-details-marker]:hidden">
              Show all metrics ({rows.length})
            </summary>
            <ul className="mt-1 border-t border-border/40 pt-1">
              {rows.map((row) => (
                <WorkstreamRowLine key={row.categoryKey} row={row} live={liveBadge} onMetricClick={onMetricClick} />
              ))}
            </ul>
          </details>
        </div>
      ) : (
        <div className="mt-1.5">
          <ul className="divide-y divide-border/35">
            {[...activeRows]
              .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
              .map((row) => (
                <WorkstreamRowLine key={row.categoryKey} row={row} live={liveBadge} onMetricClick={onMetricClick} />
              ))}
          </ul>
          {zeroRows.length > 0 ? (
            <details className="group mt-1 border-t border-border/35 pt-1">
              <summary className="cursor-pointer list-none text-[10px] text-muted-foreground/65 underline-offset-2 hover:underline [&::-webkit-details-marker]:hidden">
                {zeroRows.length} at zero
              </summary>
              <ul className="mt-0.5">
                {zeroRows.map((row) => (
                  <WorkstreamRowLine key={row.categoryKey} row={row} live={liveBadge} onMetricClick={onMetricClick} />
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      )}
    </div>
  );
}

export function ManagementOverviewPage() {
  const [periodType, setPeriodType] = useState<"weekly" | "monthly">("weekly");
  const [week, setWeek] = useState(() => lastCompletedWeekStart());
  const [month, setMonth] = useState(() => monthKey());
  const [agentFilter, setAgentFilter] = useState("all");
  const [expandedAgent, setExpandedAgent] = useState<string | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [drillOpen, setDrillOpen] = useState(false);
  const [drillScope, setDrillScope] = useState<"live" | "completed">("live");
  const [drillTarget, setDrillTarget] = useState<DrillDownTarget | null>(null);
  const [breakdownRequest, setBreakdownRequest] = useState<KpiBreakdownRequest | null>(null);
  const [breakdownOpen, setBreakdownOpen] = useState(false);

  const openDrillDown = (scope: "live" | "completed", module: ManagementDrillModule, category: string) => {
    setDrillScope(scope);
    setDrillTarget({ scope, module, category });
    setDrillOpen(true);
  };

  const queryKey = ["management-overview", periodType, week, month];
  const query = useQuery({
    queryKey,
    queryFn: () => {
      const params = new URLSearchParams({ periodType });
      if (periodType === "monthly") params.set("month", month);
      else params.set("week", week);
      return api<OverviewPayload>(`/api/management-overview?${params.toString()}`);
    },
    staleTime: STALE.operational,
  });

  const timingApproxCtx = query.data?.kpiTiming;
  const showKpiApprox = isKpiTimingApprox(timingApproxCtx);

  const teamMetrics = useMemo(() => {
    const card = query.data?.team.scorecard;
    if (!card) return [];
    const order = ["qa", "csat", "sla", "frt", "art", "resolution"] as const;
    const labels: Record<string, string> = {
      qa: "QA Score",
      csat: "CSAT",
      sla: "SLA Compliance",
      frt: "First Response Time",
      art: "Average Response Time",
      resolution: "Resolution Time",
    };
    return order.map((id) => {
      const m = card.metrics.find((x) => x.id === id);
      const rawValue = m?.actualLabel ?? "N/A";
      const approxMetric = showKpiApprox && KPI_TIMING_APPROX_METRIC_IDS.has(id);
      return {
        id,
        title: labels[id],
        titleAdornment: approxMetric ? (
          <KpiTimingApproxBadge
            periodType={periodType}
            timingApproxUpdatedAt={timingApproxCtx?.timingApproxUpdatedAt}
            timingExportDelayed={timingApproxCtx?.timingExportDelayed}
            size="sm"
          />
        ) : null,
        value: rawValue,
        target:
          m?.target != null
            ? id === "qa"
              ? `Target ≥ ${m.target}/100`
              : id === "sla" || id === "csat"
                ? `Target ≥ ${m.target}%`
                : id === "frt" || id === "art" || id === "resolution"
                  ? formatKpiTargetLine(id, m.target)
                  : `Target ≤ ${m.target}`
            : "Target not configured",
        targetBadge:
          m?.target != null
            ? id === "qa"
              ? `Target ≥ ${m.target}`
              : id === "sla" || id === "csat"
                ? `Target ≥ ${m.target}%`
                : id === "frt" || id === "art" || id === "resolution"
                  ? formatKpiTargetLine(id, m.target)
                  : null
            : null,
        earned: m ? `Weight ${m.weight} · ${m.pointsDisplay}` : undefined,
        delta: deltaText(query.data?.team.delta.metrics[id] ?? null, id === "qa" || id === "sla" || id === "csat" ? " pts" : " h"),
        prominent: id === "qa" || id === "csat",
        tone: metricTargetTone(id, m),
      };
    });
  }, [periodType, query.data, showKpiApprox, timingApproxCtx?.timingApproxUpdatedAt]);

  const openTeamMetricBreakdown = (metric: string) => {
    setBreakdownRequest({
      periodType,
      week,
      month,
      scope: "team",
      metric,
    });
    setBreakdownOpen(true);
  };

  const filteredAgents = useMemo(() => {
    const list = query.data?.agents ?? [];
    if (agentFilter === "all") return list;
    return list.filter((a) => a.id === agentFilter);
  }, [agentFilter, query.data?.agents]);

  const pending = query.isPending && !query.data;
  const data = query.data;
  const agentsList = data?.agents ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Management Overview"
        description="Consolidated support performance and operational workload for leadership reviews."
        secondaryAction={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-border bg-muted/30 p-0.5">
              <Button
                type="button"
                size="sm"
                variant={periodType === "weekly" ? "secondary" : "ghost"}
                className="h-8"
                onClick={() => setPeriodType("weekly")}
              >
                Weekly
              </Button>
              <Button
                type="button"
                size="sm"
                variant={periodType === "monthly" ? "secondary" : "ghost"}
                className="h-8"
                onClick={() => setPeriodType("monthly")}
              >
                Monthly
              </Button>
            </div>
            {periodType === "weekly" ? (
              <Select value={week} onValueChange={setWeek}>
                <SelectTrigger className="h-9 w-[12rem] bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[...recentWeeks(16)].reverse().map((w) => (
                    <SelectItem key={w} value={w}>{formatWeek(w)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Select value={month} onValueChange={setMonth}>
                <SelectTrigger className="h-9 w-[12rem] bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[...recentMonths(18)].reverse().map((m) => (
                    <SelectItem key={m} value={m}>{formatMonth(m)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Select value={agentFilter} onValueChange={setAgentFilter}>
              <SelectTrigger className="h-9 w-[11rem] bg-card">
                <SelectValue placeholder="All agents" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All agents</SelectItem>
                {agentsList.map((a) => (
                  <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => setCompareOpen(true)}>
              Compare Results
            </Button>
          </div>
        }
      />

      {pending ? <LoadingBlock label="Loading management overview…" /> : null}
      {query.isError ? <ErrorBlock message={query.error.message} /> : null}

      {data ? (
      <>
      <ManagementCompareDialog
        open={compareOpen}
        onOpenChange={setCompareOpen}
        periodType={periodType}
        periodAKey={periodType === "weekly" ? week : month}
        agents={agentsList.map((a) => ({ id: a.id, name: a.name }))}
      />

      <KpiBreakdownDialog
        request={breakdownRequest}
        open={breakdownOpen}
        onOpenChange={(open) => {
          setBreakdownOpen(open);
          if (!open) setBreakdownRequest(null);
        }}
      />

      <ManagementOperationalDetailsDialog
        open={drillOpen}
        onOpenChange={setDrillOpen}
        scope={drillScope}
        periodType={periodType}
        week={week}
        month={month}
        target={drillTarget}
        liveCounts={data.live}
        completedCounts={data.completed}
      />

      <p className="text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{data.period.label}</span>
        {data.period.partial ? " · Month to date" : null}
        {data.period.partial && periodType === "weekly" ? " · Week in progress" : null}
        <span className="mx-2">·</span>
        Compared with {data.period.previousLabel}
      </p>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Overall team performance</h2>
          <Link
            className="text-sm font-medium text-primary hover:underline"
            to={
              periodType === "monthly"
                ? `/kpi?periodType=monthly&month=${month}`
                : `/kpi?periodType=weekly&week=${week}`
            }
          >
            View in KPI Performance
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          <MetricCard
            title="Overall KPI Score"
            titleAdornment={
              showKpiApprox ?
                <KpiTimingApproxBadge
                  periodType={periodType}
                  timingApproxUpdatedAt={timingApproxCtx?.timingApproxUpdatedAt}
                  timingExportDelayed={timingApproxCtx?.timingExportDelayed}
                  size="sm"
                />
              : null
            }
            value={data.team.scorecard?.compositeDisplay ?? "N/A"}
            target="Weighted composite (same rules as KPI Performance)"
            footnote="Weighted composite (same rules as KPI Performance)"
            delta={deltaText(data.team.delta.overall, " pts")}
            tone={overallCompositeTone(data.team.scorecard?.compositeScore)}
            prominent
            onClick={() => openTeamMetricBreakdown("overall")}
          />
          {teamMetrics.map((m) => (
            <MetricCard
              key={m.id}
              {...m}
              titleAdornment={"titleAdornment" in m ? m.titleAdornment : undefined}
              targetBadge={m.targetBadge}
              onClick={() => openTeamMetricBreakdown(m.id === "art" ? "avgResponse" : m.id)}
            />
          ))}
        </div>
      </section>

      <section className="space-y-3 pt-1">
        <h2 className="text-sm font-semibold text-foreground">Agent performance</h2>
        <p className="text-xs text-muted-foreground">
          Team summary above stays unchanged when filtering agents. Click a row to expand metric details.
        </p>
        <DataTableShell className="overflow-x-auto">
          <table className="w-full min-w-[920px] table-fixed text-sm">
            <colgroup>
              <col className="w-[20%]" />
              <col className="w-[11%]" />
              <col className="w-[10%]" />
              <col className="w-[10%]" />
              <col className="w-[10%]" />
              <col className="w-[10%]" />
              <col className="w-[10%]" />
              <col className="w-[12%]" />
              <col className="w-[5%]" />
            </colgroup>
            <thead className="border-b border-border/60 bg-muted/20 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Agent</th>
                <th className="px-4 py-3 font-medium text-right">Overall KPI</th>
                <th className="px-4 py-3 font-medium text-right">QA</th>
                <th className="px-4 py-3 font-medium text-right">CSAT</th>
                <th className="px-4 py-3 font-medium text-right">SLA</th>
                <th className="px-4 py-3 font-medium text-right">FRT</th>
                <th className="px-4 py-3 font-medium text-right">ART</th>
                <th className="px-4 py-3 font-medium text-right">Resolution</th>
                <th className="px-3 py-3 font-medium" aria-label="Expand" />
              </tr>
            </thead>
            <tbody>
              {filteredAgents.map((agent) => {
                const m = (id: string) => agent.scorecard?.metrics.find((x) => x.id === id);
                const expanded = expandedAgent === agent.id;
                return (
                  <Fragment key={agent.id}>
                    <tr
                      className="cursor-pointer border-t border-border/50 hover:bg-muted/25"
                      onClick={() => setExpandedAgent(expanded ? null : agent.id)}
                    >
                      <td className="whitespace-nowrap px-4 py-2.5 font-medium text-foreground">{agent.name}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {agent.scorecard?.compositeDisplay ?? "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{m("qa")?.actualLabel ?? "—"}</td>
                      <td className="px-4 py-2.5 text-right">
                        <KpiCsatValue
                          actualLabel={m("csat")?.actualLabel}
                          className="inline-block text-right tabular-nums"
                          muted={!m("csat")?.actualLabel || m("csat")?.actualLabel === "No data" || m("csat")?.actualLabel === "No surveys"}
                        />
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{m("sla")?.actualLabel ?? "—"}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{m("frt")?.actualLabel ?? "—"}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{m("art")?.actualLabel ?? "—"}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{m("resolution")?.actualLabel ?? "—"}</td>
                      <td className="px-2 py-2">
                        <span
                          className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground"
                          aria-hidden
                        >
                          <ChevronDown className={cn("size-4 motion-safe:transition-transform", expanded && "rotate-180")} />
                        </span>
                      </td>
                    </tr>
                    <tr className="border-t border-border/40 bg-muted/20">
                      <td colSpan={9} className="p-0">
                        <div
                          className={cn(
                            "grid motion-safe:transition-[grid-template-rows] motion-safe:duration-200",
                            expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
                          )}
                        >
                          <div className="overflow-hidden">
                            <ScorecardBreakdownPanel
                              scorecard={agent.scorecard}
                              className="px-3 py-3"
                              emptyMessage={
                                !agent.hasKpiRow && agent.qaReviewCount > 0
                                  ? "No Freshdesk KPI row — QA-only score for this period."
                                  : "No KPI scorecard for this period."
                              }
                              footer={
                                <>
                                  {!agent.hasKpiRow && agent.qaReviewCount > 0 ? (
                                    <p className="mt-2 text-xs text-muted-foreground">
                                      QA reviews in period: {agent.qaReviewCount}
                                    </p>
                                  ) : null}
                                  <KpiPerformanceDeepLink
                                    periodType={periodType}
                                    week={week}
                                    month={month}
                                    agentId={agent.id}
                                  />
                                </>
                              }
                            />
                          </div>
                        </div>
                      </td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </DataTableShell>
      </section>

      <section className="space-y-2 border-t border-border/50 pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Work completed · {data.period.label}
          </h2>
          <p className="text-[10px] text-muted-foreground/75">
            Completed in the selected reporting period
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {(Object.keys(COMPLETED_WORK_CATEGORIES) as ManagementDrillModule[]).map((mod) => (
            <WorkstreamBlock
              key={mod}
              title={liveModuleLabel(mod)}
              period
              rows={COMPLETED_WORK_CATEGORIES[mod].map((def) => ({
                categoryKey: def.categoryKey,
                label: def.label,
                count: Number(data.completed[mod]?.[def.countKey] ?? 0),
              }))}
              onMetricClick={(categoryKey) => openDrillDown("completed", mod, categoryKey)}
            />
          ))}
        </div>
      </section>

      <section className="space-y-2 border-t border-border/50 pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Current pending &amp; overdue tasks
          </h2>
          <p className="text-[10px] text-muted-foreground/75">
            Live snapshot · not limited to the KPI period above
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {(Object.entries(data.live) as [ManagementDrillModule, OverviewPayload["live"][string]][]).map(
            ([mod, rows]) => (
              <WorkstreamBlock
                key={mod}
                title={liveModuleLabel(mod)}
                liveBadge
                rows={rows.map((r) => ({
                  categoryKey: r.categoryKey,
                  label: r.label,
                  count: r.count,
                  tone: r.tone,
                }))}
                onMetricClick={(categoryKey) => openDrillDown("live", mod, categoryKey)}
              />
            ),
          )}
        </div>
      </section>
      </>
      ) : null}
    </div>
  );
}
