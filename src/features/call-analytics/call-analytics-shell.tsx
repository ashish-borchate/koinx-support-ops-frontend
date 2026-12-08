import { Fragment, useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import {
  ChevronDown,
  ChevronRight,
  Info,
  MoreVertical,
  Search,
} from "lucide-react";
import { DataRefreshBanner, DataRefreshShell, ErrorBlock, LoadingBlock, PageHeader } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { IstDatePicker } from "@/components/ui/ist-date-picker";
import { CallAnalyticsCharts, type AnalyticsCharts } from "@/components/call-analytics-charts";
import { CallAnalyticsCallbacksBoard } from "./call-analytics-callbacks-board";
import { CallAnalyticsMyLogs } from "@/components/call-analytics-my-logs";
import { ExotelAvailabilityToggle } from "@/components/exotel-availability-toggle";
import { ExotelPresenceInline, type PresenceAgent } from "@/components/call-analytics-exotel-presence";
import { formatNumber } from "@/lib/format";
import { CALL_ANALYTICS_TEAM_TOOLTIPS } from "@/lib/call-analytics-tooltips";
import { METRIC_TOOLTIP_BY_KEY } from "./metric-tooltip-map";
import { MissedCallsHeatmap } from "./missed-heatmap";

export type MainTab = "overview" | "callbacks" | "agents" | "my_calls";

type MetricTrend = {
  current: number | null;
  previous: number | null;
  pctChange: number | null;
  periodLabel: string;
  good: boolean | null;
};

type TeamMetrics = {
  trends?: Record<string, MetricTrend>;
  totalCalls: number;
  totalInbound: number;
  totalOutbound: number;
  inboundConnected: number;
  outboundConnectRate: number | null;
  inboundAnswerRate: number | null;
  missed: number;
  ivrAbandoned: number;
  ivrCallbacks: number;
  afterHoursCallbacks?: number;
  callbacksDone: number;
  customerReconnected: number;
  openCallbacks: number;
  heroSparklines?: {
    inboundAnswerRate: number[];
    openCallbacks: number[];
    avgTimeToCallbackSec: number[];
  };
  avgTimeToCallbackSec: number | null;
  avgTalkTimeSec: number | null;
  repeatCallers: number;
  outboundConnected?: number;
};

type AgentMetrics = {
  trends?: Record<string, MetricTrend>;
  agentPhone: string;
  agentName: string;
  totalCalls: number;
  callsReceived: number;
  callsAnswered: number;
  inboundAnswerRate: number | null;
  outbound: number;
  outboundConnectRate: number | null;
  missed: number;
  openCallbacks: number;
  callbacksByAgent: number;
  callbacksAssignedToday?: number;
  callbacksDoneWithinSlaPct?: number | null;
  callbackSlaMisses?: number;
  callbacksReturned?: number;
  avgTimeToCallbackSec: number | null;
};

export type CallAnalyticsShellProps = {
  mainTab: MainTab;
  setMainTab: (t: MainTab) => void;
  preset: string;
  applyPreset: (p: "yesterday" | "today" | "this_week" | "custom") => void;
  from: string;
  to: string;
  setFrom: (v: string) => void;
  setTo: (v: string) => void;
  lineFilter: string;
  setLineFilter: (v: string) => void;
  lines: string[];
  metricsAudience: "support" | "sales_other";
  setMetricsAudience: (v: "support" | "sales_other") => void;
  callSearch: string;
  setCallSearch: (v: string) => void;
  lastSyncedAt: string | null;
  team: TeamMetrics | null;
  charts: AnalyticsCharts | null;
  agents: AgentMetrics[];
  metricsLoading: boolean;
  metricsRefreshing: boolean;
  metricsError: Error | null;
  presenceAgents: PresenceAgent[];
  supervisorOpenItems: Array<{ assignedHubAgentId?: string | null; slaSecondsRemaining?: number | null }>;
  opsMenu: React.ReactNode;
  canViewTeam: boolean;
  readOnly: boolean;
  agentFilterPhone: string | null;
  setAgentFilterPhone: (p: string | null) => void;
  openDrill: (
    key: string,
    title: string,
    extra?: { agentPhone?: string; hour?: number; chartDate?: string },
  ) => void;
  onOpenCallbacksFiltered: (filter: "overdue" | "unassigned") => void;
  mappedPhone: string | null;
  canClickToCall: boolean;
  dialBlockedReason?: string | null;
  dialCooldownExotelIds?: Set<string>;
  onDial: (exotelId: string) => void;
  onOpenTimeline: (phone: string) => void;
  canManageCallbackAssignments: boolean;
  metricDefinitions?: Record<string, { definition?: string; formula?: string }>;
  drawerAgent: AgentMetrics | null;
  setDrawerAgentPhone: (phone: string | null) => void;
};

function fmtRate(v: number | null | undefined) {
  return v != null ? `${formatNumber(v, 1)}%` : "—";
}

function fmtDuration(sec: number) {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s ? `${m}m ${s}s` : `${m}m`;
}

function MetricTrendPill({ trend }: { trend?: MetricTrend }) {
  if (!trend) return null;
  const prev = trend.previous ?? 0;
  const curr = trend.current ?? 0;
  if (prev < 10) {
    const delta = curr - prev;
    const sign = delta > 0 ? "+" : "";
    return (
      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] tabular-nums text-muted-foreground">
        {sign}
        {delta} vs {prev}
      </span>
    );
  }
  if (trend.pctChange == null) return null;
  const good = trend.good === true;
  const bad = trend.good === false;
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-[11px] tabular-nums",
        good && "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
        bad && "bg-destructive/15 text-destructive",
        !good && !bad && "bg-muted text-muted-foreground",
      )}
    >
      {trend.pctChange > 0 ? "+" : ""}
      {trend.pctChange}% vs {trend.periodLabel}
    </span>
  );
}

function InfoTip({ text }: { text: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="text-muted-foreground hover:text-foreground" aria-label="Info">
          <Info className="size-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="max-w-[320px] text-[13px] leading-snug">{text}</PopoverContent>
    </Popover>
  );
}

function HeroTile({
  label,
  value,
  tooltip,
  trend,
  onClick,
  alert,
  spark,
}: {
  label: string;
  value: string;
  tooltip: string;
  trend?: MetricTrend;
  onClick?: () => void;
  alert?: boolean;
  spark?: number[];
}) {
  const inner = (
    <div
      className={cn(
        "rounded-xl border bg-card p-4 shadow-[var(--shadow-card)]",
        alert && "border-destructive/50",
        onClick && "cursor-pointer hover:ring-2 hover:ring-primary/25",
      )}
    >
      <div className="flex items-center gap-1.5">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
        <InfoTip text={tooltip} />
      </div>
      <p className={cn("mt-2 text-3xl font-semibold tabular-nums", alert && "text-destructive")}>{value}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <MetricTrendPill trend={trend} />
      </div>
      {spark && spark.length > 1 ? (
        <svg className="mt-3 h-8 w-full text-primary" viewBox="0 0 120 32" preserveAspectRatio="none">
          <polyline
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            points={spark
              .map((v, i) => {
                const max = Math.max(...spark, 1);
                const x = (i / (spark.length - 1)) * 120;
                const y = 32 - (v / max) * 28;
                return `${x},${y}`;
              })
              .join(" ")}
          />
        </svg>
      ) : null}
    </div>
  );
  return onClick ? (
    <button type="button" className="text-left" onClick={onClick}>
      {inner}
    </button>
  ) : (
    inner
  );
}

function dimZero(n: number, children: React.ReactNode) {
  return <span className={cn(n === 0 && "opacity-40")}>{children}</span>;
}

export function CallAnalyticsShell(props: CallAnalyticsShellProps) {
  const {
    mainTab,
    setMainTab,
    preset,
    applyPreset,
    from,
    to,
    setFrom,
    setTo,
    lineFilter,
    setLineFilter,
    lines,
    metricsAudience,
    setMetricsAudience,
    callSearch,
    setCallSearch,
    lastSyncedAt,
    team,
    charts,
    agents,
    metricsLoading,
    metricsRefreshing,
    metricsError,
    presenceAgents,
    supervisorOpenItems,
    opsMenu,
    canViewTeam,
    readOnly,
    agentFilterPhone,
    setAgentFilterPhone,
    openDrill,
    onOpenCallbacksFiltered,
    mappedPhone,
    canClickToCall,
    dialBlockedReason,
    dialCooldownExotelIds,
    onDial,
    onOpenTimeline,
    canManageCallbackAssignments,
    drawerAgent,
    setDrawerAgentPhone,
  } = props;

  const [moreOpen, setMoreOpen] = useState(false);
  const [sortKey, setSortKey] = useState<keyof AgentMetrics>("callsReceived");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        document.getElementById("call-analytics-search")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const attention = useMemo(() => {
    const overdue = supervisorOpenItems.filter((r) => (r.slaSecondsRemaining ?? 1) <= 0).length;
    const unassigned = supervisorOpenItems.filter((r) => !r.assignedHubAgentId).length;
    const online = presenceAgents.filter((a) => a.state === "available" || a.state === "on_call").length;
    return { overdue, unassigned, online };
  }, [presenceAgents, supervisorOpenItems]);

  const showAttention =
    canViewTeam && (attention.overdue > 0 || attention.unassigned > 0 || attention.online === 0);

  const wallboardAgents = useMemo(() => {
    const byPhone = new Map(agents.map((a) => [a.agentPhone, a]));
    return presenceAgents
      .filter((p) => byPhone.has(p.agentPhone))
      .slice(0, 5)
      .map((p) => ({ presence: p, metrics: byPhone.get(p.agentPhone)! }));
  }, [agents, presenceAgents]);

  const toggleSort = (key: keyof AgentMetrics) => {
    if (sortKey === key) setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const sortedAgents = useMemo(() => {
    const list = agentFilterPhone ? agents.filter((a) => a.agentPhone === agentFilterPhone) : [...agents];
    list.sort((a, b) => {
      const av = a[sortKey] as number | null | undefined;
      const bv = b[sortKey] as number | null | undefined;
      const an = av ?? 0;
      const bn = bv ?? 0;
      return sortDir === "desc" ? bn - an : an - bn;
    });
    return list;
  }, [agentFilterPhone, agents, sortDir, sortKey]);

  const sparkInboundRate =
    team?.heroSparklines?.inboundAnswerRate ??
    charts?.callsOverTime.points.map((p) => p.inboundAnswerRate ?? 0).slice(-7) ??
    [];
  const sparkOpen = team?.heroSparklines?.openCallbacks ?? [];
  const sparkCallback = team?.heroSparklines?.avgTimeToCallbackSec ?? [];

  const tabs: { id: MainTab; label: string }[] = canViewTeam
    ? [
        { id: "overview", label: "Overview" },
        { id: "callbacks", label: "Callbacks" },
        { id: "agents", label: "Agents" },
        { id: "my_calls", label: "My calls" },
      ]
    : [
        { id: "my_calls", label: "My calls" },
        { id: "callbacks", label: "Callbacks" },
      ];

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <header className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1">
          <PageHeader title="Call Analytics" className="mb-0" />
          {lastSyncedAt ? (
            <p className="text-xs text-muted-foreground">
              Last synced {new Date(lastSyncedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
            </p>
          ) : null}
        </div>
        <div className="flex flex-1 flex-col gap-2 lg:max-w-3xl">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="call-analytics-search"
              className="h-9 bg-card pl-9"
              placeholder="Search customer phone (⌘K)…"
              value={callSearch}
              onChange={(e) => setCallSearch(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={preset === "custom" ? "custom" : preset} onValueChange={(v) => applyPreset(v as "today" | "yesterday" | "this_week" | "custom")}>
              <SelectTrigger className="h-9 w-[9rem] bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="today">Live today</SelectItem>
                <SelectItem value="yesterday">Yesterday</SelectItem>
                <SelectItem value="this_week">This week</SelectItem>
                <SelectItem value="custom">Custom</SelectItem>
              </SelectContent>
            </Select>
            {preset === "custom" ? (
              <>
                <IstDatePicker value={from} onChange={setFrom} className="h-9" />
                <IstDatePicker value={to} onChange={setTo} className="h-9" />
              </>
            ) : null}
            <Select value={metricsAudience} onValueChange={(v) => setMetricsAudience(v as "support" | "sales_other")}>
              <SelectTrigger className="h-9 w-[9.5rem] bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="support">Support team</SelectItem>
                <SelectItem value="sales_other">Sales / Other</SelectItem>
              </SelectContent>
            </Select>
            {lines.length ? (
              <Select value={lineFilter} onValueChange={setLineFilter}>
                <SelectTrigger className="h-9 w-[9rem] bg-card">
                  <SelectValue placeholder="Lines" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All lines</SelectItem>
                  {lines.map((l) => (
                    <SelectItem key={l} value={l}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
            {opsMenu ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" className="h-9 w-9" aria-label="Settings">
                    <MoreVertical className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">{opsMenu}</DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        </div>
      </header>

      <nav className="flex gap-1 overflow-x-auto border-b border-border pb-px">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setMainTab(t.id)}
            className={cn(
              "shrink-0 rounded-t-md px-4 py-2 text-sm font-medium transition-colors",
              mainTab === t.id
                ? "border border-b-0 border-border bg-card text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {metricsRefreshing ? <DataRefreshBanner active label="Updating metrics…" /> : null}
      {metricsError ? <ErrorBlock message={metricsError.message} /> : null}

      {mainTab === "overview" && (
        <DataRefreshShell refreshing={metricsRefreshing} label="Loading…">
          {metricsLoading ? <LoadingBlock page label="Loading overview…" /> : null}
          {team && charts ? (
            <div className="space-y-4">
              {showAttention ? (
                <button
                  type="button"
                  onClick={() => {
                    setMainTab("callbacks");
                    onOpenCallbacksFiltered(attention.overdue > 0 ? "overdue" : "unassigned");
                  }}
                  className="w-full rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2 text-left text-sm text-destructive"
                >
                  {attention.overdue} callback{attention.overdue === 1 ? "" : "s"} overdue · {attention.online} agents
                  online · {attention.unassigned} unassigned
                </button>
              ) : null}

              <div className="flex gap-3 overflow-x-auto pb-1">
                {wallboardAgents.map(({ presence, metrics }) => (
                  <button
                    key={presence.agentPhone}
                    type="button"
                    onClick={() => {
                      setAgentFilterPhone(presence.agentPhone);
                      setDrawerAgentPhone(presence.agentPhone);
                      setMainTab("agents");
                    }}
                    className="flex min-w-[7.5rem] flex-col items-center gap-1 rounded-xl border bg-card p-3"
                  >
                    <div className="relative">
                      <div className="flex size-12 items-center justify-center rounded-full bg-muted text-sm font-semibold">
                        {presence.hubUserName.slice(0, 1)}
                      </div>
                      <span
                        className={cn(
                          "absolute bottom-0 right-0 size-3 rounded-full ring-2 ring-card",
                          presence.state === "available" && "bg-emerald-500",
                          presence.state === "on_call" && "bg-amber-500",
                          presence.state === "offline" && "bg-muted-foreground/50",
                        )}
                      />
                    </div>
                    <span className="max-w-[7rem] truncate text-xs font-medium">{presence.hubUserName.split(" ")[0]}</span>
                    <span className="text-[10px] text-muted-foreground">{presence.stateLabel}</span>
                    {metrics.openCallbacks > 0 ? (
                      <span className="rounded-full bg-destructive/15 px-1.5 text-[10px] font-medium text-destructive">
                        {metrics.openCallbacks} open
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto rounded-xl border bg-card p-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Call flow</p>
                <div className="flex min-w-[720px] flex-wrap items-center gap-2 text-sm">
                  {[
                    { label: "Calls in", value: team.totalInbound, key: "team_total_inbound", title: "Inbound" },
                    { label: "Answered", value: team.inboundConnected, key: "team_inbound_connected", title: "Answered" },
                    { label: "Missed", value: team.missed, key: "team_missed", title: "Missed" },
                    {
                      label: "IVR + outside",
                      value: team.ivrCallbacks + (team.afterHoursCallbacks ?? 0),
                      key: "team_ivr_callbacks",
                      title: "IVR / outside",
                    },
                    { label: "CB done", value: team.callbacksDone, key: "team_callbacks_done", title: "Callbacks done" },
                    {
                      label: "Cust. resolved",
                      value: team.customerReconnected,
                      key: "team_customer_reconnected",
                      title: "Customer call-back",
                    },
                    {
                      label: "Still open",
                      value: team.openCallbacks,
                      key: "team_open_callbacks",
                      title: "Open callbacks",
                      alert: true,
                    },
                  ].map((step, i) => (
                    <Fragment key={step.key}>
                      {i > 0 ? <ChevronRight className="size-4 text-muted-foreground" /> : null}
                      <button
                        type="button"
                        onClick={() => openDrill(step.key, step.title)}
                        className={cn(
                          "rounded-lg border px-3 py-1.5 tabular-nums",
                          step.alert && step.value > 0 && "border-destructive/50 text-destructive",
                        )}
                      >
                        {dimZero(step.value, <>
                          {step.label} <strong>{formatNumber(step.value, 0)}</strong>
                        </>)}
                      </button>
                    </Fragment>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-3 border-t border-border/60 pt-3 text-xs text-muted-foreground">
                  <span>
                    Outbound {formatNumber(team.totalOutbound, 0)} · Connected{" "}
                    {formatNumber(team.outboundConnected ?? 0, 0)} · {fmtRate(team.outboundConnectRate)}
                  </span>
                  <button
                    type="button"
                    className="text-primary underline-offset-2 hover:underline"
                    onClick={() => openDrill("team_total_outbound", "Outbound calls")}
                  >
                    Drill outbound
                  </button>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                <HeroTile
                  label="Inbound answer rate"
                  value={fmtRate(team.inboundAnswerRate)}
                  tooltip={CALL_ANALYTICS_TEAM_TOOLTIPS.inboundAnswerRate}
                  trend={team.trends?.inboundAnswerRate}
                  spark={sparkInboundRate}
                  onClick={() => openDrill("team_inbound_connected", "Inbound answered")}
                />
                <HeroTile
                  label="Open callbacks"
                  value={formatNumber(team.openCallbacks, 0)}
                  tooltip={CALL_ANALYTICS_TEAM_TOOLTIPS.openCallbacks}
                  trend={team.trends?.openCallbacks}
                  alert={team.openCallbacks > 0}
                  spark={sparkOpen}
                  onClick={() => openDrill("team_open_callbacks", "Open callbacks")}
                />
                <HeroTile
                  label="Avg time to callback"
                  value={team.avgTimeToCallbackSec != null ? fmtDuration(team.avgTimeToCallbackSec) : "—"}
                  tooltip={CALL_ANALYTICS_TEAM_TOOLTIPS.avgTimeToCallback}
                  trend={team.trends?.avgTimeToCallbackSec}
                  spark={sparkCallback}
                  onClick={() => openDrill("team_callbacks_done", "Callbacks done")}
                />
              </div>

              <div className="rounded-xl border bg-card">
                <button
                  type="button"
                  className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium"
                  onClick={() => setMoreOpen((o) => !o)}
                >
                  More metrics
                  <ChevronDown className={cn("size-4 transition", moreOpen && "rotate-180")} />
                </button>
                {moreOpen ? (
                  <div className="grid grid-cols-2 gap-2 border-t border-border p-3 md:grid-cols-4">
                    {[
                      ["Total calls", team.totalCalls, "team_total_calls"],
                      ["Inbound", team.totalInbound, "team_total_inbound"],
                      ["Outbound", team.totalOutbound, "team_total_outbound"],
                      ["IVR drops", team.ivrAbandoned + team.ivrCallbacks, "team_ivr_callbacks"],
                      ["Outside shift", team.afterHoursCallbacks ?? 0, "team_after_hours"],
                      ["Callbacks done", team.callbacksDone, "team_callbacks_done"],
                      ["Avg talk", team.avgTalkTimeSec ?? 0, "team_avg_talk_time", true],
                      ["Repeat callers", team.repeatCallers, "team_repeat_callers"],
                    ].map(([label, val, key, isDur]) => (
                      <button
                        key={key as string}
                        type="button"
                        onClick={() => openDrill(key as string, label as string)}
                        className="rounded-lg border bg-muted/20 px-2 py-2 text-left text-xs"
                      >
                        <span className="text-muted-foreground">{label}</span>
                        <p className="font-semibold tabular-nums">
                          {dimZero(
                            val as number,
                            isDur ? fmtDuration(val as number) : formatNumber(val as number, 0),
                          )}
                        </p>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="grid gap-4 xl:grid-cols-2">
                <CallAnalyticsCharts charts={charts} onDrill={openDrill} compactMissedWhen />
                {"missedHeatmap" in charts && charts.missedHeatmap ? (
                  <MissedCallsHeatmap
                    cells={charts.missedHeatmap.cells}
                    maxCount={charts.missedHeatmap.maxCount}
                    shiftStartHour={charts.missedHeatmap.shiftStartHour}
                    shiftEndHour={charts.missedHeatmap.shiftEndHour}
                    onCellClick={(_, hour) => openDrill("team_missed_hour", `Missed at ${hour}:00`, { hour })}
                  />
                ) : null}
              </div>
            </div>
          ) : null}
        </DataRefreshShell>
      )}

      {mainTab === "callbacks" && (
        <CallAnalyticsCallbacksBoard
          presenceAgents={presenceAgents}
          canViewTeam={canViewTeam}
          canManage={canManageCallbackAssignments}
          readOnly={readOnly}
          canDial={canClickToCall}
          dialBlockedReason={dialBlockedReason}
          dialCooldownExotelIds={dialCooldownExotelIds}
          onDial={onDial}
          onOpenTimeline={onOpenTimeline}
          search={callSearch}
          liveOpenTotal={team?.openCallbacks}
        />
      )}

      {mainTab === "agents" && canViewTeam && (
        <div className="overflow-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/30 text-left text-xs text-muted-foreground">
                <th className="px-3 py-2">Agent</th>
                <th className="px-3 py-2 cursor-pointer" onClick={() => toggleSort("callsReceived")}>
                  Answered / Received
                </th>
                <th className="px-3 py-2">Answer rate</th>
                <th className="px-3 py-2">Outbound</th>
                <th className="px-3 py-2">Missed</th>
                <th className="px-3 py-2">Open CB</th>
                <th className="px-3 py-2">Assigned</th>
                <th className="px-3 py-2">SLA %</th>
                <th className="px-3 py-2">CB done</th>
              </tr>
            </thead>
            <tbody>
              {sortedAgents.map((a) => (
                <tr
                  key={a.agentPhone}
                  className="cursor-pointer border-b border-border/40 hover:bg-muted/30"
                  onClick={() => setDrawerAgentPhone(a.agentPhone)}
                >
                  <td className="px-3 py-2">
                    <div className="font-medium">{a.agentName}</div>
                    <ExotelPresenceInline
                      agent={presenceAgents.find((p) => p.agentPhone === a.agentPhone)}
                      compact
                    />
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {a.callsAnswered}/{a.callsReceived}
                    <div className="mt-1 h-1.5 w-20 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full bg-primary"
                        style={{
                          width: `${a.callsReceived ? Math.round((a.callsAnswered / a.callsReceived) * 100) : 0}%`,
                        }}
                      />
                    </div>
                  </td>
                  <td className="px-3 py-2">{fmtRate(a.inboundAnswerRate)}</td>
                  <td className="px-3 py-2 tabular-nums">{formatNumber(a.outbound, 0)}</td>
                  <td className="px-3 py-2 tabular-nums">{formatNumber(a.missed, 0)}</td>
                  <td className="px-3 py-2 tabular-nums">{formatNumber(a.openCallbacks, 0)}</td>
                  <td className="px-3 py-2 tabular-nums">{formatNumber(a.callbacksAssignedToday ?? 0, 0)}</td>
                  <td className="px-3 py-2">
                    {a.callbacksDoneWithinSlaPct != null ? `${a.callbacksDoneWithinSlaPct}%` : "—"}
                  </td>
                  <td className="px-3 py-2 tabular-nums">{formatNumber(a.callbacksByAgent, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {mainTab === "my_calls" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
            <ExotelAvailabilityToggle />
            {!mappedPhone ? (
              <p className="text-sm text-muted-foreground">Map your Exotel phone in settings to see call metrics here.</p>
            ) : null}
          </div>
          {team && mappedPhone ? (
            <div className="grid gap-3 md:grid-cols-3">
              {(() => {
                const mine = agents.find((a) => a.agentPhone === mappedPhone);
                if (!mine) return null;
                return (
                  <>
                    <HeroTile
                      label="My answer rate"
                      value={fmtRate(mine.inboundAnswerRate)}
                      tooltip={CALL_ANALYTICS_TEAM_TOOLTIPS.inboundAnswerRate}
                      onClick={() => openDrill("agent_calls_answered", "My inbound answered", { agentPhone: mappedPhone })}
                    />
                    <HeroTile
                      label="My open callbacks"
                      value={formatNumber(mine.openCallbacks, 0)}
                      tooltip={CALL_ANALYTICS_TEAM_TOOLTIPS.openCallbacks}
                      alert={mine.openCallbacks > 0}
                      onClick={() => openDrill("agent_open_callbacks", "My open callbacks", { agentPhone: mappedPhone })}
                    />
                    <HeroTile
                      label="Callbacks done"
                      value={formatNumber(mine.callbacksByAgent, 0)}
                      tooltip={CALL_ANALYTICS_TEAM_TOOLTIPS.callbacksDone}
                      onClick={() =>
                        openDrill("agent_callbacks_by_agent", "My callbacks done", { agentPhone: mappedPhone })
                      }
                    />
                  </>
                );
              })()}
            </div>
          ) : null}
          <CallAnalyticsMyLogs
            from={from}
            to={to}
            onDial={onDial}
            canDial={canClickToCall && !readOnly}
            dialBlockedReason={dialBlockedReason}
            onOpenCustomerTimeline={onOpenTimeline}
          />
        </div>
      )}

      <Sheet open={Boolean(drawerAgent)} onOpenChange={(o) => !o && setDrawerAgentPhone(null)}>
        <SheetContent side="right" className="w-full sm:max-w-[60vw] overflow-y-auto">
          {drawerAgent ? (
            <>
              <SheetHeader>
                <SheetTitle>{drawerAgent.agentName}</SheetTitle>
              </SheetHeader>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <HeroTile
                  label="Answer rate"
                  value={fmtRate(drawerAgent.inboundAnswerRate)}
                  tooltip={CALL_ANALYTICS_TEAM_TOOLTIPS.inboundAnswerRate}
                  onClick={() =>
                    openDrill("agent_calls_answered", "Inbound answered", { agentPhone: drawerAgent.agentPhone })
                  }
                />
                <HeroTile
                  label="Open callbacks"
                  value={formatNumber(drawerAgent.openCallbacks, 0)}
                  tooltip={CALL_ANALYTICS_TEAM_TOOLTIPS.openCallbacks}
                  onClick={() =>
                    openDrill("agent_open_callbacks", "Open callbacks", { agentPhone: drawerAgent.agentPhone })
                  }
                />
                <HeroTile
                  label="CB done"
                  value={formatNumber(drawerAgent.callbacksByAgent, 0)}
                  tooltip={CALL_ANALYTICS_TEAM_TOOLTIPS.callbacksDone}
                  onClick={() =>
                    openDrill("agent_callbacks_by_agent", "Callbacks done", { agentPhone: drawerAgent.agentPhone })
                  }
                />
              </div>
              <div className="mt-4">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openDrill("agent_total_calls", "All calls", { agentPhone: drawerAgent.agentPhone })}
                >
                  View all calls in range
                </Button>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}

export { METRIC_TOOLTIP_BY_KEY };