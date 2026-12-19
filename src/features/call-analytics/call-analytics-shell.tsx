import { Fragment, useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import {
  ChevronDown,
  ChevronRight,
  Info,
  Search,
} from "lucide-react";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { CallAnalyticsDatePreset } from "@/lib/call-analytics-date-range";
import { hubUnderlineNavClass, hubUnderlineTabClass } from "@/components/design/hub-tab-styles";
import { CallAnalyticsControlPanel } from "./call-analytics-control-panel";
import { CallAnalyticsDateControl } from "./call-analytics-date-control";
import { AgentDetailDrawer } from "./agent-detail-drawer";
import { filterSupportPoolPresence, isSupportPoolAgentName } from "./support-pool";
import type { AnalyticsCharts } from "@/components/call-analytics-charts";
import { CI, FLOW_STEP_TONE } from "@/lib/call-intelligence-colors";
import { CallAnalyticsCallbacksBoard } from "./call-analytics-callbacks-board";
import { CallAnalyticsMyLogs } from "@/components/call-analytics-my-logs";
import { ExotelAvailabilityToggle } from "@/components/exotel-availability-toggle";
import { CallAnalyticsMakeCallButton } from "@/components/call-analytics-make-call-dialog";
import { ExotelPresenceInline, type PresenceAgent } from "@/components/call-analytics-exotel-presence";
import { formatNumber } from "@/lib/format";
import { CALL_ANALYTICS_TEAM_TOOLTIPS } from "@/lib/call-analytics-tooltips";
import { METRIC_TOOLTIP_BY_KEY } from "./metric-tooltip-map";
export type MainTab = "overview" | "callbacks" | "my_calls";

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
  callbacksExpired?: number;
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
  missedClosedByTeammate?: number;
  openCallbacks: number;
  callbacksByAgent: number;
  avgTalkTimeSec: number | null;
  callbacksAssignedToday?: number;
  callbacksDoneWithinSlaPct?: number | null;
  callbackSlaMisses?: number;
  callbacksReturned?: number;
  avgTimeToCallbackSec: number | null;
  hubCallbacksDoneOnTime?: number;
  hubCallbacksDoneLate?: number;
  hubCallbacksExpired?: number;
  hubAvgTimeToCallbackSec?: number | null;
};

export type CallAnalyticsShellProps = {
  mainTab: MainTab;
  setMainTab: (t: MainTab) => void;
  preset: CallAnalyticsDatePreset;
  onPresetChange: (p: CallAnalyticsDatePreset) => void;
  onRangeApply: (from: string, to: string) => void;
  from: string;
  to: string;
  setFrom: (v: string) => void;
  setTo: (v: string) => void;
  lineFilter: string;
  setLineFilter: (v: string) => void;
  lines: string[];
  callSearch: string;
  setCallSearch: (v: string) => void;
  lastSyncedAt: string | null;
  lastSyncedPulse?: boolean;
  showOnlineToggle?: boolean;
  showManualDial?: boolean;
  onSyncCalls?: () => void;
  syncCallsPending?: boolean;
  syncCallsDisabled?: boolean;
  onSyncHistory?: () => void;
  onUploadCdr?: () => void;
  onExotelMappings?: () => void;
  onCallbackSettings?: () => void;
  canSyncCalls?: boolean;
  canSyncHistory?: boolean;
  canUploadCdr?: boolean;
  canExotelMappings?: boolean;
  canCallbackSettings?: boolean;
  team: TeamMetrics | null;
  charts: AnalyticsCharts | null;
  agents: AgentMetrics[];
  metricsLoading: boolean;
  metricsBlocked: boolean;
  metricsError: Error | null;
  presenceAgents: PresenceAgent[];
  supervisorOpenItems: Array<{ assignedHubAgentId?: string | null; slaSecondsRemaining?: number | null }>;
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
  dialInFlight?: boolean;
  onDial: (req: import("@/lib/callback-dial").CallbackDialRequest | string) => void;
  onOpenTimeline: (phone: string) => void;
  canManageCallbackAssignments: boolean;
  metricDefinitions?: Record<string, { definition?: string; formula?: string }>;
  drawerAgent: AgentMetrics | null;
  setDrawerAgentPhone: (phone: string | null) => void;
  showAgentStatusButton?: boolean;
  onOpenAgentStatus?: () => void;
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
  tone,
}: {
  label: string;
  value: string;
  tooltip: string;
  trend?: MetricTrend;
  onClick?: () => void;
  alert?: boolean;
  spark?: number[];
  tone?: keyof typeof CI;
}) {
  const t = tone ? CI[tone] : null;
  const inner = (
    <div
      className={cn(
        "rounded-xl border bg-card p-4 shadow-[var(--shadow-card)]",
        t && `border-t-[3px] ${t.border}`,
        alert && !t && "border-destructive/50",
        onClick && "cursor-pointer hover:ring-2 hover:ring-primary/25",
      )}
    >
      <div className="flex items-center gap-1.5">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
        <InfoTip text={tooltip} />
      </div>
      <p
        className={cn(
          "mt-2 min-w-0 truncate text-2xl font-semibold tabular-nums sm:text-3xl",
          t?.text,
          alert && !t && "text-destructive",
        )}
      >
        {value}
      </p>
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
    onPresetChange,
    onRangeApply,
    from,
    to,
    lineFilter,
    setLineFilter,
    lines: _lines,
    callSearch,
    setCallSearch,
    lastSyncedAt,
    lastSyncedPulse,
    showOnlineToggle,
    showManualDial,
    onSyncCalls,
    syncCallsPending,
    syncCallsDisabled,
    onSyncHistory,
    onUploadCdr,
    onExotelMappings,
    onCallbackSettings,
    canSyncCalls,
    canSyncHistory,
    canUploadCdr,
    canExotelMappings,
    canCallbackSettings,
    team,
    charts,
    agents,
    metricsLoading: _metricsLoading,
    metricsBlocked,
    metricsError,
    presenceAgents,
    supervisorOpenItems,
    canViewTeam,
    readOnly,
    agentFilterPhone,
    setAgentFilterPhone,
    openDrill,
    onOpenCallbacksFiltered,
    mappedPhone,
    canClickToCall,
    dialBlockedReason,
    dialInFlight,
    onDial,
    onOpenTimeline,
    canManageCallbackAssignments,
    drawerAgent,
    setDrawerAgentPhone,
    showAgentStatusButton,
    onOpenAgentStatus,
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

  const poolPresence = useMemo(() => filterSupportPoolPresence(presenceAgents), [presenceAgents]);

  const attention = useMemo(() => {
    const overdue = supervisorOpenItems.filter((r) => (r.slaSecondsRemaining ?? 1) <= 0).length;
    const unassigned = supervisorOpenItems.filter((r) => !r.assignedHubAgentId).length;
    const online = poolPresence.filter((a) => a.state === "available" || a.state === "on_call").length;
    return { overdue, unassigned, online };
  }, [poolPresence, supervisorOpenItems]);

  const showAttention =
    canViewTeam && (attention.overdue > 0 || attention.unassigned > 0 || attention.online === 0);

  const wallboardAgents = useMemo(() => {
    const byPhone = new Map(agents.map((a) => [a.agentPhone, a]));
    return poolPresence
      .filter((p) => byPhone.has(p.agentPhone))
      .map((p) => ({ presence: p, metrics: byPhone.get(p.agentPhone)! }));
  }, [agents, poolPresence]);

  const toggleSort = (key: keyof AgentMetrics) => {
    if (sortKey === key) setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const sortedAgents = useMemo(() => {
    const pool = agents.filter((a) => isSupportPoolAgentName(a.agentName));
    const list = agentFilterPhone ? pool.filter((a) => a.agentPhone === agentFilterPhone) : pool;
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
        { id: "my_calls", label: "My calls" },
      ]
    : [
        { id: "my_calls", label: "My calls" },
        { id: "callbacks", label: "Callbacks" },
      ];

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <header className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <PageHeader title="Call Intelligence" className="mb-0" />
            {lastSyncedAt ? (
              <p
                className={cn(
                  "text-xs text-muted-foreground transition-colors",
                  lastSyncedPulse && "animate-pulse font-medium text-foreground",
                )}
              >
                Last synced {new Date(lastSyncedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {showManualDial ? (
              <CallAnalyticsMakeCallButton dialBlockedReason={dialBlockedReason} size="sm" />
            ) : null}
            {showOnlineToggle ? <ExotelAvailabilityToggle appearance="headerSwitch" /> : null}
          </div>
        </div>
        <div className="flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5">
          <div className="relative min-w-[10rem] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="call-analytics-search"
              className="h-9 bg-card pl-9"
              placeholder="Search phone (⌘K)"
              value={callSearch}
              onChange={(e) => setCallSearch(e.target.value)}
            />
          </div>
          <CallAnalyticsDateControl
            preset={preset}
            from={from}
            to={to}
            onPresetChange={onPresetChange}
            onRangeApply={onRangeApply}
          />
          <Select value={lineFilter} onValueChange={setLineFilter}>
            <SelectTrigger className="h-9 w-[9.5rem] shrink-0 bg-card text-xs">
              <SelectValue placeholder="Line" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All lines</SelectItem>
              <SelectItem value="Support Flow">Support Flow</SelectItem>
              <SelectItem value="Sales Flow">Sales Flow</SelectItem>
            </SelectContent>
          </Select>
          <CallAnalyticsControlPanel
            canSyncCalls={Boolean(canSyncCalls)}
            canSyncHistory={Boolean(canSyncHistory)}
            canUpload={Boolean(canUploadCdr)}
            canMappings={Boolean(canExotelMappings)}
            canCallbackSettings={Boolean(canCallbackSettings)}
            onSyncCalls={onSyncCalls ?? (() => {})}
            syncCallsPending={Boolean(syncCallsPending)}
            syncCallsDisabled={syncCallsDisabled}
            onSyncHistory={onSyncHistory ?? (() => {})}
            onUploadCdr={onUploadCdr ?? (() => {})}
            onExotelMappings={onExotelMappings ?? (() => {})}
            onCallbackSettings={onCallbackSettings ?? (() => {})}
          />
        </div>
      </header>

      <nav className={hubUnderlineNavClass} aria-label="Call intelligence sections">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setMainTab(t.id)}
            className={hubUnderlineTabClass(mainTab === t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {metricsError ? <ErrorBlock message={metricsError.message} /> : null}

      {mainTab === "overview" && (
        <>
          {metricsBlocked ? <LoadingBlock label="Loading overview…" /> : null}
          {!metricsBlocked && team && charts ? (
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
                      setDrawerAgentPhone(presence.agentPhone);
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
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Call flow</p>
                  {showAgentStatusButton && onOpenAgentStatus ? (
                    <Button type="button" size="sm" variant="secondary" className="h-8" onClick={onOpenAgentStatus}>
                      Agent status
                    </Button>
                  ) : null}
                </div>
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
                    ...(team.callbacksExpired
                      ? [
                          {
                            label: "Expired",
                            value: team.callbacksExpired,
                            key: "team_callbacks_expired",
                            title: "Expired (72h)",
                            alert: false,
                          },
                        ]
                      : []),
                  ].map((step, i) => (
                    <Fragment key={step.key}>
                      {i > 0 ? <ChevronRight className="size-4 text-muted-foreground" /> : null}
                      <button
                        type="button"
                        onClick={() => openDrill(step.key, step.title)}
                        className={cn(
                          "rounded-lg border px-3 py-1.5 tabular-nums",
                          step.value === 0 && "opacity-45",
                          (() => {
                            const tone = FLOW_STEP_TONE[step.key];
                            return tone ? cn(CI[tone].bg, CI[tone].border, step.value > 0 && CI[tone].text) : "";
                          })(),
                          step.alert && step.value > 0 && !FLOW_STEP_TONE[step.key] && "border-destructive/50 text-destructive",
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
                  tone="answered"
                  onClick={() => openDrill("team_inbound_connected", "Inbound answered")}
                />
                <HeroTile
                  label="Open callbacks"
                  value={formatNumber(team.openCallbacks, 0)}
                  tooltip={CALL_ANALYTICS_TEAM_TOOLTIPS.openCallbacks}
                  trend={team.trends?.openCallbacks}
                  alert={team.openCallbacks > 0}
                  spark={sparkOpen}
                  tone="openOverdue"
                  onClick={() => openDrill("team_open_callbacks", "Open callbacks")}
                />
                <HeroTile
                  label="Avg time to callback"
                  value={team.avgTimeToCallbackSec != null ? fmtDuration(team.avgTimeToCallbackSec) : "—"}
                  tooltip={CALL_ANALYTICS_TEAM_TOOLTIPS.avgTimeToCallback}
                  trend={team.trends?.avgTimeToCallbackSec}
                  spark={sparkCallback}
                  tone="callbackDone"
                  onClick={() => openDrill("team_callbacks_done", "Callbacks done")}
                />
              </div>

              {canViewTeam ? (
                <div className="overflow-auto rounded-xl border bg-card">
                  <p className="border-b bg-muted/30 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Agents
                  </p>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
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
                        <th className="px-3 py-2">CB late</th>
                        <th className="px-3 py-2">CB expired</th>
                        <th className="px-3 py-2">Avg CB time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedAgents.map((a) => (
                        <tr
                          key={a.agentPhone}
                          className={cn(
                            "border-b border-border/40",
                            a.agentPhone !== "__unassigned__" && "cursor-pointer hover:bg-muted/30",
                          )}
                          onClick={() =>
                            a.agentPhone !== "__unassigned__" && setDrawerAgentPhone(a.agentPhone)
                          }
                        >
                          <td className="px-3 py-2">
                            <div className="font-medium">{a.agentName}</div>
                            {a.agentPhone !== "__unassigned__" ? (
                              <ExotelPresenceInline
                                agent={presenceAgents.find((p) => p.agentPhone === a.agentPhone)}
                                compact
                              />
                            ) : null}
                          </td>
                          <td className="px-3 py-2 tabular-nums">
                            {a.callsAnswered}/{a.callsReceived}
                          </td>
                          <td className="px-3 py-2">{fmtRate(a.inboundAnswerRate)}</td>
                          <td className="px-3 py-2 tabular-nums">{formatNumber(a.outbound, 0)}</td>
                          <td className="px-3 py-2 tabular-nums">{formatNumber(a.missed, 0)}</td>
                          <td className="px-3 py-2 tabular-nums">{formatNumber(a.openCallbacks, 0)}</td>
                          <td className="px-3 py-2 tabular-nums">{formatNumber(a.callbacksAssignedToday ?? 0, 0)}</td>
                          <td className="px-3 py-2">
                            {a.callbacksDoneWithinSlaPct != null ? `${a.callbacksDoneWithinSlaPct}%` : "—"}
                          </td>
                          <td className="px-3 py-2 tabular-nums">
                            {formatNumber(a.hubCallbacksDoneOnTime ?? a.callbacksByAgent, 0)}
                          </td>
                          <td className="px-3 py-2 tabular-nums">
                            {formatNumber(a.hubCallbacksDoneLate ?? 0, 0)}
                          </td>
                          <td className="px-3 py-2 tabular-nums">
                            {formatNumber(a.hubCallbacksExpired ?? 0, 0)}
                          </td>
                          <td className="px-3 py-2 tabular-nums text-xs">
                            {a.hubAvgTimeToCallbackSec != null
                              ? fmtDuration(a.hubAvgTimeToCallbackSec)
                              : a.avgTimeToCallbackSec != null
                                ? fmtDuration(a.avgTimeToCallbackSec)
                                : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}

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

            </div>
          ) : null}
        </>
      )}

      {mainTab === "callbacks" && (
        <CallAnalyticsCallbacksBoard
          lineFilter={lineFilter}
          presenceAgents={presenceAgents}
          canViewTeam={canViewTeam}
          canManage={canManageCallbackAssignments}
          readOnly={readOnly}
          canDial={canClickToCall}
          dialBlockedReason={dialBlockedReason}
          dialInFlight={dialInFlight}
          onDial={onDial}
          onOpenTimeline={onOpenTimeline}
          search={callSearch}
        />
      )}

      {mainTab === "my_calls" && (
        <div className="space-y-4">
          {!mappedPhone ? (
            <p className="rounded-lg border bg-card p-3 text-sm text-muted-foreground">
              Map your Exotel phone in settings to see call metrics here.
            </p>
          ) : null}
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
            dialInFlight={dialInFlight}
            onOpenCustomerTimeline={onOpenTimeline}
          />
        </div>
      )}

      <AgentDetailDrawer
        agent={drawerAgent}
        from={from}
        to={to}
        open={Boolean(drawerAgent)}
        onOpenChange={(o) => !o && setDrawerAgentPhone(null)}
        openDrill={openDrill}
        canDial={canClickToCall && !readOnly}
        dialBlockedReason={dialBlockedReason}
      />
    </div>
  );
}

export { METRIC_TOOLTIP_BY_KEY };