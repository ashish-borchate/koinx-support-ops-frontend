import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from "recharts";
import { ChevronDown, ChevronUp, Download, Info, Upload } from "lucide-react";
import { toast } from "sonner";
import { CallAnalyticsExotelSyncPanel, type ExotelSyncStatus } from "@/components/call-analytics-exotel-sync-panel";
import { ErrorBlock, LoadingBlock, PageHeader, SectionHeader } from "@/components/bits";
import { CallAnalyticsComparePanel } from "@/components/call-analytics-compare-panel";
import { CallAnalyticsUploadDialog } from "@/components/call-analytics-upload-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { IstDatePicker } from "@/components/ui/ist-date-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  addDays,
  currentWeekStart,
  formatNumber,
  lastCompletedWeekStart,
  monthKey,
  previousMonthKey,
} from "@/lib/format";
import { STALE } from "@/lib/query-client";

type LeanTeamMetrics = {
  inboundAnswered: number;
  inboundMissed: number;
  inboundAnswerRate: number | null;
  openCallbacks: number;
  callbacksDone: number;
  callbackRate: number | null;
  avgTimeToCallbackLabel: string | null;
  ivrDropRate: number | null;
  callAttempts: number;
  outboundTotal: number;
  outboundConnected: number;
  outboundConnectRate: number | null;
  missedByHour: Array<{ hour: number; missed: number }>;
  earlyHangUpTotal: number;
};

type LeanAgentRow = {
  hubAgentId: string | null;
  agentPhone: string;
  agentName: string;
  outbound: number;
  meaningful: number;
  avgTalkTimeLabel: string | null;
  inboundAnswerRate: number | null;
  inboundMissed: number;
  agentCallbackRate: number | null;
  avgTimeToCallbackLabel: string | null;
  callingWindowFirst: string | null;
  callingWindowLast: string | null;
  earlyHangUp: number;
};

type MetricDef = { label: string; definition: string; formula: string };

type OpenCallbackItem = CallRecord & {
  late: boolean;
  lateLabel: string | null;
  customerInboundCount: number;
  callbackAttempts: number;
  callbackReached: boolean;
  attemptLabel: string;
  reachedLabel: string;
  ageHours: number;
};

type ClosedLateCallbackItem = OpenCallbackItem & { statusLabel: string };

type CallRecord = {
  id: string;
  exotelId?: string;
  agentPhone: string | null;
  agentName: string | null;
  customerPhone: string;
  startAt: string;
  direction: string;
  outcome: string;
  status: string;
  talkTimeSec: number;
  appName: string;
  disconnectedBy: string;
  recordingUrl: string | null;
  callbackAt: string | null;
};

function calendarDateIst(d = new Date()) {
  return new Date(d.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function fmtDuration(sec: number) {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

function fmtRate(v: number | null) {
  return v != null ? `${v}%` : "—";
}

const AGENT_CARD_TONES = [
  "border-t-sky-500 bg-sky-500/5",
  "border-t-emerald-500 bg-emerald-500/5",
  "border-t-amber-500 bg-amber-500/5",
  "border-t-violet-500 bg-violet-500/5",
  "border-t-rose-500 bg-rose-500/5",
  "border-t-cyan-500 bg-cyan-500/5",
] as const;

function AgentKpiCard({
  label,
  value,
  toneIndex,
  onClick,
}: {
  label: string;
  value: string;
  toneIndex: number;
  onClick?: () => void;
}) {
  const tone = AGENT_CARD_TONES[toneIndex % AGENT_CARD_TONES.length]!;
  const inner = (
    <div className={cn("rounded-lg border border-border/60 border-t-[3px] px-3 py-3 shadow-[var(--shadow-card)]", tone)}>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1.5 text-xl font-semibold tabular-nums tracking-tight">{value}</p>
    </div>
  );
  if (onClick) {
    return (
      <button type="button" className="text-left transition hover:ring-2 hover:ring-primary/25 rounded-lg" onClick={onClick}>
        {inner}
      </button>
    );
  }
  return inner;
}

function lastMonthRange() {
  const mk = previousMonthKey(monthKey());
  const [y, m] = mk.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
  return { from: `${mk}-01`, to: `${mk}-${String(lastDay).padStart(2, "0")}` };
}

function MetricInfo({ definition, formula }: { definition: string; formula: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="text-muted-foreground hover:text-foreground" aria-label="Definition">
          <Info className="size-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="max-w-xs text-sm" side="top">
        <p>{definition}</p>
        <p className="mt-2 font-mono text-xs text-muted-foreground">{formula}</p>
      </PopoverContent>
    </Popover>
  );
}

function MetricCard({
  label,
  value,
  definition,
  formula,
  onDrill,
  alert,
}: {
  label: string;
  value: string;
  definition: string;
  formula: string;
  onDrill?: () => void;
  alert?: boolean;
}) {
  const inner = (
    <div
      className={cn(
        "rounded-lg border bg-card px-3 py-2.5 shadow-[var(--shadow-card)] text-left w-full",
        alert && "border-destructive/60 bg-destructive/5",
      )}
    >
      <div className="flex items-center gap-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
        <MetricInfo definition={definition} formula={formula} />
      </div>
      <p className={cn("mt-1 text-lg font-semibold tabular-nums", alert && "text-destructive")}>{value}</p>
    </div>
  );
  if (onDrill) {
    return (
      <button type="button" onClick={onDrill} className="cursor-pointer rounded-lg transition hover:ring-2 hover:ring-primary/30">
        {inner}
      </button>
    );
  }
  return inner;
}

const PRESET_LABELS: Record<string, string> = {
  yesterday: "Yesterday",
  today: "Today (live)",
  this_week: "This week",
  last_week: "Last week",
  this_month: "This month",
  last_month: "Last month",
  custom: "Custom range",
};

function CallbackStatusBadge({
  lateLabel,
  reachedLabel,
  attemptLabel,
}: {
  lateLabel: string | null;
  reachedLabel: string;
  attemptLabel: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-muted-foreground">{attemptLabel} attempts</span>
      <span
        className={cn(
          "rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide",
          reachedLabel === "Reached" ? "bg-emerald-500/15 text-emerald-700" : "bg-muted text-muted-foreground",
        )}
      >
        {reachedLabel}
      </span>
      {lateLabel ? <span className="text-xs font-medium text-destructive">{lateLabel}</span> : null}
    </div>
  );
}

export function CallAnalyticsPage() {
  const qc = useQueryClient();
  const { canMutate, can, readOnly } = useAuth();
  const canUpload = canMutate("call_analytics.upload");
  const canViewTeam = can("call_analytics.view_team");
  const canSyncCalls = canViewTeam && !readOnly;
  const yesterday = addDays(calendarDateIst(), -1);
  const [syncDetailsOpen, setSyncDetailsOpen] = useState(false);

  const [preset, setPreset] = useState<
    "yesterday" | "today" | "this_week" | "last_week" | "this_month" | "last_month" | "custom"
  >("yesterday");
  const [lineFilter, setLineFilter] = useState("all");
  const [from, setFrom] = useState(yesterday);
  const [to, setTo] = useState(yesterday);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [mainTab, setMainTab] = useState<"team" | "agent" | "compare">("team");
  const [callSearch, setCallSearch] = useState("");
  const [agentSearch, setAgentSearch] = useState("");
  const [selectedAgentPhone, setSelectedAgentPhone] = useState("");
  const [drill, setDrill] = useState<{ key: string; title: string; hour?: number; chartDate?: string; agentPhone?: string } | null>(null);

  function applyPreset(p: typeof preset) {
    setPreset(p);
    const y = addDays(calendarDateIst(), -1);
    if (p === "yesterday") {
      setFrom(y);
      setTo(y);
      return;
    }
    if (p === "today") {
      const t = calendarDateIst();
      setFrom(t);
      setTo(t);
      return;
    }
    if (p === "this_week") {
      setFrom(currentWeekStart());
      setTo(y);
      return;
    }
    if (p === "last_week") {
      const w = lastCompletedWeekStart();
      setFrom(w);
      setTo(addDays(w, 6));
      return;
    }
    if (p === "this_month") {
      setFrom(`${monthKey()}-01`);
      setTo(y);
      return;
    }
    if (p === "last_month") {
      const r = lastMonthRange();
      setFrom(r.from);
      setTo(r.to);
    }
  }

  const metricsQs = useMemo(() => {
    const p = new URLSearchParams({ from, to });
    if (lineFilter && lineFilter !== "all") p.set("line", lineFilter);
    if (mainTab === "agent" && selectedAgentPhone) p.set("agentPhone", selectedAgentPhone);
    return p.toString();
  }, [from, lineFilter, mainTab, selectedAgentPhone, to]);

  const metricsQ = useQuery({
    queryKey: ["call-analytics-metrics", metricsQs],
    queryFn: () =>
      api<{
        team: LeanTeamMetrics;
        agents: LeanAgentRow[];
        lines: string[];
        definitions: Record<string, MetricDef>;
        sync: { lastSuccessAt: string | null; consecutiveFailures: number; lastError: string | null };
      }>(`/api/call-analytics/metrics?${metricsQs}`),
    staleTime: STALE.operational,
    placeholderData: keepPreviousData,
    enabled: mainTab !== "compare",
  });

  const callSearchTrim = callSearch.trim();
  const callsSearchQ = useQuery({
    queryKey: ["call-analytics-calls-search", from, to, callSearchTrim],
    queryFn: () =>
      api<{ total: number; items: CallRecord[] }>(
        `/api/call-analytics/calls?from=${from}&to=${to}&search=${encodeURIComponent(callSearchTrim)}&limit=50`,
      ),
    enabled: callSearchTrim.length >= 3,
    staleTime: STALE.operational,
  });

  const team = metricsQ.data?.team;
  const agents = metricsQ.data?.agents ?? [];
  const defs = metricsQ.data?.definitions ?? {};
  const syncInfo = metricsQ.data?.sync;
  const lines = metricsQ.data?.lines ?? [];

  const openCallbacksQ = useQuery({
    queryKey: ["call-analytics-open-callbacks", mainTab],
    queryFn: () =>
      api<{ open: OpenCallbackItem[]; closedLate: ClosedLateCallbackItem[]; items: OpenCallbackItem[] }>(
        "/api/call-analytics/callbacks/open",
      ),
    staleTime: STALE.operational,
    enabled: mainTab === "agent",
  });

  const exotelSyncQ = useQuery({
    queryKey: ["call-analytics-sync-status"],
    queryFn: () => api<ExotelSyncStatus>("/api/call-analytics/sync/status"),
    enabled: canViewTeam,
    staleTime: STALE.operational,
  });

  const syncCallsMutation = useMutation({
    mutationFn: () =>
      api<{ mode: string; skipped?: boolean; upserted: number; fetched: number; durationMs: number }>(
        "/api/call-analytics/sync/run",
        { method: "POST" },
      ),
    onSuccess: (out) => {
      void qc.invalidateQueries({ queryKey: ["call-analytics-sync-status"] });
      void qc.invalidateQueries({ queryKey: ["call-analytics-metrics"] });
      void qc.invalidateQueries({ queryKey: ["call-analytics-open-callbacks"] });
      if (out.skipped) toast.message("Exotel sync skipped", { description: "Another sync is already running." });
      else toast.success(`Exotel sync finished — ${out.upserted} rows upserted (${out.fetched} fetched).`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Exotel sync failed"),
  });

  const supervisorOpenQ = useQuery({
    queryKey: ["call-analytics-supervisor-open"],
    queryFn: () => api<{ items: (OpenCallbackItem & { overdue24h: boolean })[] }>("/api/call-analytics/callbacks/open/supervisor"),
    staleTime: STALE.operational,
    enabled: mainTab === "team" && canViewTeam,
  });

  const filteredAgents = useMemo(() => {
    const q = agentSearch.trim().toLowerCase();
    if (!q) return agents;
    return agents.filter((a) => {
      const name = (a.agentName ?? "").toLowerCase();
      return (
        name.includes(q) ||
        a.agentPhone.includes(q) ||
        q.split(/\s+/).every((part) => name.includes(part))
      );
    });
  }, [agentSearch, agents]);

  useEffect(() => {
    if (!filteredAgents.length) {
      setSelectedAgentPhone("");
      return;
    }
    if (!filteredAgents.some((a) => a.agentPhone === selectedAgentPhone)) {
      setSelectedAgentPhone(filteredAgents[0]!.agentPhone);
    }
  }, [filteredAgents, selectedAgentPhone]);

  const selectedAgent = filteredAgents.find((a) => a.agentPhone === selectedAgentPhone) ?? filteredAgents[0] ?? null;

  const agentSelectValue =
    selectedAgent?.agentPhone ??
    (filteredAgents.some((a) => a.agentPhone === selectedAgentPhone) ? selectedAgentPhone : "");

  const drillQs = useMemo(() => {
    if (!drill) return "";
    const p = new URLSearchParams({ from, to });
    if (drill.agentPhone) p.set("agentPhone", drill.agentPhone);
    if (drill.hour !== undefined) p.set("hour", String(drill.hour));
    if (lineFilter && lineFilter !== "all") p.set("line", lineFilter);
    return p.toString();
  }, [drill, from, lineFilter, to]);

  const drillQ = useQuery({
    queryKey: ["call-analytics-drill", drill?.key, drillQs],
    queryFn: () => api<{ total: number; items: CallRecord[] }>(`/api/call-analytics/metrics/${drill!.key}/records?${drillQs}`),
    enabled: Boolean(drill),
    staleTime: STALE.operational,
  });

  const openDrill = (key: string, title: string, extra?: Partial<typeof drill>) =>
    setDrill({ key, title, ...extra });

  const d = (key: string) => defs[key] ?? { label: key, definition: "", formula: "" };

  const dateRangeLabel = from === to ? from : `${from} → ${to}`;

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader title="Call Analytics" className="mb-0" />
        {canViewTeam ? (
          <div className="flex flex-wrap items-center gap-2">
            {canSyncCalls ? (
              <Button
                size="sm"
                className="h-9"
                disabled={syncCallsMutation.isPending || !exotelSyncQ.data?.enabled}
                onClick={() => syncCallsMutation.mutate()}
              >
                {syncCallsMutation.isPending ? "Syncing…" : "Sync calls"}
              </Button>
            ) : null}
            <Popover open={syncDetailsOpen} onOpenChange={setSyncDetailsOpen}>
              <PopoverTrigger asChild>
                <Button type="button" variant="outline" size="sm" className="h-9 gap-1.5">
                  Sync history
                  {syncDetailsOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="z-[200] w-[min(24rem,calc(100vw-2rem))] p-3">
                <CallAnalyticsExotelSyncPanel status={exotelSyncQ.data} />
              </PopoverContent>
            </Popover>
          </div>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        Live Exotel sync + daily CSV · Mon–Sun IST weeks
        {syncInfo?.lastSuccessAt ? (
          <>
            {" "}
            · Last synced{" "}
            {new Date(syncInfo.lastSuccessAt).toLocaleTimeString("en-IN", {
              timeZone: "Asia/Kolkata",
              hour: "2-digit",
              minute: "2-digit",
            })}{" "}
            IST
          </>
        ) : null}
        {syncInfo && syncInfo.consecutiveFailures >= 3 ? (
          <span className="ml-1 font-medium text-destructive">· Sync failing — alert sent</span>
        ) : null}
      </p>

      <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
        {mainTab !== "compare" ? (
        <Input
          className="min-w-0 bg-card md:min-w-[12rem] md:flex-1"
          placeholder="Search customer phone, agent name, or number"
          value={callSearch}
          onChange={(e) => setCallSearch(e.target.value)}
          aria-label="Search calls"
        />
        ) : (
          <p className="text-sm text-muted-foreground md:flex-1">
            Comparison uses its own date range on the Compare tab.
          </p>
        )}
        {mainTab !== "compare" ? (
          <>
            <Select value={preset} onValueChange={(v) => applyPreset(v as typeof preset)}>
              <SelectTrigger className="h-9 w-full bg-card md:w-[10.5rem]">
                <SelectValue>{PRESET_LABELS[preset]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="yesterday">Yesterday</SelectItem>
                <SelectItem value="today">Today (live)</SelectItem>
                <SelectItem value="this_week">This week</SelectItem>
                <SelectItem value="last_week">Last week</SelectItem>
                <SelectItem value="this_month">This month</SelectItem>
                <SelectItem value="last_month">Last month</SelectItem>
                <SelectItem value="custom">Custom range</SelectItem>
              </SelectContent>
            </Select>
            {preset === "custom" ? (
              <>
                <IstDatePicker
                  value={from}
                  onChange={(v) => {
                    setFrom(v);
                    setPreset("custom");
                  }}
                  className="h-9 w-full bg-card md:w-[10.5rem]"
                />
                <span className="hidden text-muted-foreground md:inline" aria-hidden>
                  →
                </span>
                <IstDatePicker
                  value={to}
                  onChange={(v) => {
                    setTo(v);
                    setPreset("custom");
                  }}
                  className="h-9 w-full bg-card md:w-[10.5rem]"
                />
              </>
            ) : (
              <div
                className="flex h-9 w-full items-center rounded-md border border-input bg-card px-3 text-sm tabular-nums text-muted-foreground md:w-auto"
                title="Date range (IST)"
              >
                {dateRangeLabel}
              </div>
            )}
            {lines.length > 0 ? (
              <Select value={lineFilter} onValueChange={setLineFilter}>
                <SelectTrigger className="h-9 w-full bg-card md:w-[11rem]">
                  <SelectValue placeholder="Line / app" />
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
          </>
        ) : null}
        {canUpload ? (
          <Button size="sm" className="h-9 gap-1.5 w-full md:w-auto" onClick={() => setUploadOpen(true)}>
            <Upload className="size-4" />
            Upload CDR
          </Button>
        ) : null}
      </div>

      {mainTab !== "compare" && callSearchTrim.length >= 3 ? (
        <section className="rounded-lg border bg-card">
          {callsSearchQ.isLoading ? (
            <p className="px-4 py-3 text-sm text-muted-foreground">Searching…</p>
          ) : callsSearchQ.data?.items.length ? (
            <>
              <p className="border-b px-4 py-2 text-xs text-muted-foreground">
                {callsSearchQ.data.total} match{callsSearchQ.data.total === 1 ? "" : "es"} in range · showing up to 50
              </p>
              <div className="max-h-56 overflow-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="px-3 py-2">When (IST)</th>
                      <th className="px-3 py-2">Agent</th>
                      <th className="px-3 py-2">Customer</th>
                      <th className="px-3 py-2">Direction</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {callsSearchQ.data.items.map((r) => (
                      <tr key={r.id} className="border-b border-border/40">
                        <td className="px-3 py-2 whitespace-nowrap tabular-nums text-xs">
                          {new Date(r.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                        </td>
                        <td className="px-3 py-2">{r.agentName ?? "—"}</td>
                        <td className="px-3 py-2 font-mono text-xs">{r.customerPhone}</td>
                        <td className="px-3 py-2 capitalize">{r.direction}</td>
                        <td className="px-3 py-2">{r.status || r.outcome}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p className="px-4 py-3 text-sm text-muted-foreground">No calls match this search in the selected range.</p>
          )}
        </section>
      ) : null}

      <div className="space-y-4">
        <nav className="flex flex-wrap gap-1.5 border-b border-border pb-2" aria-label="Call analytics view">
          {(
            [
              { id: "team" as const, label: "Team" },
              { id: "agent" as const, label: "Agent" },
              { id: "compare" as const, label: "Compare" },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              aria-pressed={mainTab === mode.id}
              onClick={() => setMainTab(mode.id)}
              className={cn(
                "rounded-lg border px-3.5 py-2 text-sm font-medium motion-safe:transition-colors",
                mainTab === mode.id
                  ? "border-primary bg-primary/10 text-primary shadow-sm"
                  : "border-border text-muted-foreground hover:border-primary/40 hover:bg-muted/40 hover:text-foreground",
              )}
            >
              {mode.label}
            </button>
          ))}
        </nav>

        {metricsQ.isFetching && !metricsQ.data ? <LoadingBlock /> : null}
        {metricsQ.isError ? <ErrorBlock message={(metricsQ.error as Error).message} /> : null}

        {mainTab === "team" ? (
          <div className="mt-4 space-y-4">
      {team ? (
        <>
          <section className="space-y-3">
            <SectionHeader title="Team metrics" />
            <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
              <MetricCard
                label="Inbound answer rate"
                value={fmtRate(team.inboundAnswerRate)}
                definition={d("team_inbound_answered").definition}
                formula="answered / (answered + missed)"
              />
              <MetricCard
                label="Open callbacks"
                value={formatNumber(team.openCallbacks, 0)}
                definition={d("team_open_callbacks").definition}
                formula={d("team_open_callbacks").formula}
                onDrill={() => openDrill("team_open_callbacks", "Open callbacks")}
                alert={team.openCallbacks > 0}
              />
              <MetricCard label="Callback rate" value={fmtRate(team.callbackRate)} definition="Callbacks done / missed" formula="team callbacks / missed" onDrill={() => openDrill("team_callbacks_done", "Callbacks done")} />
              <MetricCard label="Avg time to callback" value={team.avgTimeToCallbackLabel ?? "—"} definition="Average time from miss to closure" formula="avg delta IST same day" />
              <MetricCard label="IVR drop rate" value={fmtRate(team.ivrDropRate)} definition="call-attempt / inbound" formula={d("team_call_attempt").formula} onDrill={() => openDrill("team_call_attempt", "IVR / call-attempt")} />
              <MetricCard label="Outbound connect rate" value={fmtRate(team.outboundConnectRate)} definition="Connected outbound / outbound" formula={d("team_outbound_connected").formula} />
              <MetricCard
                label="Early hang-up (team)"
                value={formatNumber(team.earlyHangUpTotal, 0)}
                definition={d("agent_early_hangup").definition}
                formula={d("agent_early_hangup").formula}
              />
            </div>
          </section>

          <section className="space-y-3 rounded-lg border bg-card p-4">
            <SectionHeader title="Missed calls by hour (9:00–21:00 IST)" className="mb-0" />
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={team.missedByHour}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="hour" tickFormatter={(h) => `${h}:00`} fontSize={11} />
                  <YAxis fontSize={11} allowDecimals={false} />
                  <RechartsTooltip />
                  <Bar
                    dataKey="missed"
                    name="Missed"
                    fill="#dc2626"
                    className="cursor-pointer"
                    onClick={(p) => {
                      const hour = (p as { payload?: { hour: number } }).payload?.hour;
                      if (hour !== undefined) openDrill("team_missed_hour", `Missed at ${hour}:00`, { hour });
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {canViewTeam ? (
            <section className="space-y-2 rounded-lg border bg-card p-4">
              <SectionHeader title="Open callbacks by agent" className="mb-0" />
              <p className="text-xs text-muted-foreground">Sorted by age (oldest first). Rows older than 24h are highlighted.</p>
              {supervisorOpenQ.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
              {supervisorOpenQ.data?.items.length ? (
                <div className="overflow-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="px-2 py-2">Agent</th>
                        <th className="px-2 py-2">Customer</th>
                        <th className="px-2 py-2">Missed (IST)</th>
                        <th className="px-2 py-2">Customer calls (day)</th>
                        <th className="px-2 py-2">Callback</th>
                        <th className="px-2 py-2">Age</th>
                      </tr>
                    </thead>
                    <tbody>
                      {supervisorOpenQ.data.items.map((r) => (
                        <tr
                          key={r.id}
                          className={cn("border-b border-border/40", r.overdue24h && "bg-destructive/10 text-destructive")}
                        >
                          <td className="px-2 py-2">{r.agentName ?? "—"}</td>
                          <td className="px-2 py-2 font-mono text-xs">{r.customerPhone}</td>
                          <td className="px-2 py-2 whitespace-nowrap text-xs tabular-nums">
                            {new Date(r.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                          </td>
                          <td className="px-2 py-2 tabular-nums">{r.customerInboundCount}</td>
                          <td className="px-2 py-2">
                            <CallbackStatusBadge
                              lateLabel={r.lateLabel}
                              reachedLabel={r.reachedLabel}
                              attemptLabel={r.attemptLabel}
                            />
                          </td>
                          <td className="px-2 py-2 tabular-nums text-xs">{r.ageHours}h</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No open callbacks across the team.</p>
              )}
            </section>
          ) : null}
        </>
      ) : !metricsQ.isFetching ? (
        <p className="text-sm text-muted-foreground">No team metrics for this range.</p>
      ) : null}
          </div>
        ) : null}

        {mainTab === "agent" ? (
          <div className="mt-4 space-y-4">
          <section className="rounded-lg border border-border bg-card p-4">
            <SectionHeader title="My callbacks" className="mb-2" />
            <p className="mb-3 text-xs text-muted-foreground">
              Done when customer is reached or after 2 outbound attempts (whichever comes first). Attempted vs reached are shown separately.
            </p>
            {openCallbacksQ.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
            {openCallbacksQ.data?.open.length ? (
              <div className="overflow-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="px-2 py-1">Customer</th>
                      <th className="px-2 py-1">Missed (IST)</th>
                      <th className="px-2 py-1">Times called in</th>
                      <th className="px-2 py-1">Outbound attempts</th>
                      <th className="px-2 py-1">Progress</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(openCallbacksQ.data.open ?? openCallbacksQ.data.items).map((r) => (
                      <tr key={r.id} className={cn("border-b border-border/40", r.late && "bg-amber-500/5")}>
                        <td className="px-2 py-1.5 font-mono text-xs">{r.customerPhone}</td>
                        <td className="px-2 py-1.5 tabular-nums text-xs">
                          {new Date(r.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                        </td>
                        <td className="px-2 py-1.5 tabular-nums">{r.customerInboundCount}</td>
                        <td className="px-2 py-1.5 font-medium tabular-nums">{r.attemptLabel}</td>
                        <td className="px-2 py-1.5">
                          <CallbackStatusBadge
                            lateLabel={r.lateLabel}
                            reachedLabel={r.reachedLabel}
                            attemptLabel={r.attemptLabel}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No open callbacks — you’re caught up.</p>
            )}
            {openCallbacksQ.data?.closedLate.length ? (
              <div className="mt-4 border-t pt-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Recently closed (late)</p>
                <ul className="space-y-2 text-sm">
                  {openCallbacksQ.data.closedLate.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-md border border-border/60 px-2 py-1.5">
                      <span className="font-mono text-xs">{r.customerPhone}</span>
                      <span className="text-xs text-muted-foreground">
                        missed {new Date(r.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "short" })}
                      </span>
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase">{r.statusLabel}</span>
                      <span className="text-xs text-muted-foreground">{r.attemptLabel} · {r.reachedLabel}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Agent comparison</h4>
          <div className="overflow-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                  <th className="px-3 py-2">Agent</th>
                  <th className="px-3 py-2">Outbound</th>
                  <th className="px-3 py-2">Meaningful (&gt;30s)</th>
                  <th className="px-3 py-2">Avg talk</th>
                  <th className="px-3 py-2">Inb answer %</th>
                  <th className="px-3 py-2">Missed</th>
                  <th className="px-3 py-2">Callback %</th>
                  <th className="px-3 py-2">Window</th>
                  <th className="px-3 py-2">Early HU</th>
                </tr>
              </thead>
              <tbody>
                {filteredAgents.map((a) => (
                  <tr
                    key={a.agentPhone}
                    className={cn("border-b border-border/40 cursor-pointer hover:bg-muted/30", a.agentPhone === selectedAgentPhone && "bg-primary/5")}
                    onClick={() => setSelectedAgentPhone(a.agentPhone)}
                  >
                    <td className="px-3 py-2 font-medium">{a.agentName}</td>
                    <td className="px-3 py-2 tabular-nums">{a.outbound}</td>
                    <td className="px-3 py-2 tabular-nums">{a.meaningful}</td>
                    <td className="px-3 py-2">{a.avgTalkTimeLabel ?? "—"}</td>
                    <td className="px-3 py-2">{fmtRate(a.inboundAnswerRate)}</td>
                    <td className="px-3 py-2 tabular-nums">{a.inboundMissed}</td>
                    <td className="px-3 py-2">{fmtRate(a.agentCallbackRate)}</td>
                    <td className="px-3 py-2 text-xs whitespace-nowrap">
                      {a.callingWindowFirst ?? "—"} – {a.callingWindowLast ?? "—"}
                    </td>
                    <td className="px-3 py-2 tabular-nums">{a.earlyHangUp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              placeholder="Search agent name or number…"
              value={agentSearch}
              onChange={(e) => setAgentSearch(e.target.value)}
              className="h-9 w-full max-w-xs bg-card"
              aria-label="Search agents"
            />
            {filteredAgents.length > 1 && agentSelectValue ? (
              <Select value={agentSelectValue} onValueChange={setSelectedAgentPhone}>
                <SelectTrigger className="h-9 w-full min-w-[12rem] max-w-md bg-card">
                  <SelectValue placeholder="Select agent" />
                </SelectTrigger>
                <SelectContent>
                  {filteredAgents.map((a) => (
                    <SelectItem key={a.agentPhone} value={a.agentPhone}>
                      {a.agentName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
          </div>

          {!selectedAgent ? (
            <p className="text-sm text-muted-foreground">No agents in this period. Widen the date range or upload CDR data.</p>
          ) : (
            <div className="space-y-4">
              <article className="space-y-3 rounded-lg border bg-muted/20 p-4">
                <h3 className="text-lg font-semibold tracking-tight">{selectedAgent.agentName}</h3>
                <p className="font-mono text-xs text-muted-foreground">{selectedAgent.agentPhone}</p>
                <p className="text-xs text-muted-foreground">
                  Calling window: {selectedAgent.callingWindowFirst ?? "—"} – {selectedAgent.callingWindowLast ?? "—"} IST
                </p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  <AgentKpiCard
                    label="Outbound calls"
                    value={formatNumber(selectedAgent.outbound, 0)}
                    toneIndex={0}
                    onClick={() => openDrill("agent_outbound", "Outbound", { agentPhone: selectedAgent.agentPhone })}
                  />
                  <AgentKpiCard
                    label="Meaningful conversations"
                    value={formatNumber(selectedAgent.meaningful, 0)}
                    toneIndex={1}
                    onClick={() => openDrill("agent_meaningful", "Meaningful", { agentPhone: selectedAgent.agentPhone })}
                  />
                  <AgentKpiCard label="Avg talk time" value={selectedAgent.avgTalkTimeLabel ?? "—"} toneIndex={2} />
                  <AgentKpiCard label="Inbound answer rate" value={fmtRate(selectedAgent.inboundAnswerRate)} toneIndex={3} />
                  <AgentKpiCard label="Missed" value={formatNumber(selectedAgent.inboundMissed, 0)} toneIndex={4} />
                  <AgentKpiCard label="Callback rate" value={fmtRate(selectedAgent.agentCallbackRate)} toneIndex={5} />
                  <AgentKpiCard label="Avg time to callback" value={selectedAgent.avgTimeToCallbackLabel ?? "—"} toneIndex={0} />
                  <AgentKpiCard
                    label="Early hang-up"
                    value={formatNumber(selectedAgent.earlyHangUp, 0)}
                    toneIndex={1}
                    onClick={() => openDrill("agent_early_hangup", "Early hang-up", { agentPhone: selectedAgent.agentPhone })}
                  />
                </div>
              </article>
            </div>
          )}
          </div>
        ) : null}

        {mainTab === "compare" ? (
          <div className="mt-4">
            <CallAnalyticsComparePanel />
          </div>
        ) : null}
      </div>

      {canUpload ? <CallAnalyticsUploadDialog open={uploadOpen} onOpenChange={setUploadOpen} /> : null}

      <Dialog open={Boolean(drill)} onOpenChange={(o) => !o && setDrill(null)}>
        <DialogContent className="flex max-h-[min(90vh,52rem)] w-[min(96vw,80rem)] max-w-[80rem] flex-col overflow-hidden sm:max-w-[80rem]">
          <DialogHeader className="flex flex-row items-center justify-between pr-8">
            <DialogTitle>{drill?.title}</DialogTitle>
            {drillQ.data?.items?.length ? (
              <Button size="sm" variant="outline" className="gap-1" onClick={() => {
                const rows = drillQ.data!.items;
                const header = "date,time,agent,phone,customer,direction,status,talk\n";
                const body = rows.map((r) =>
                  [r.startAt.slice(0, 10), r.startAt, r.agentName, r.agentPhone, r.customerPhone, r.direction, r.status, r.talkTimeSec].join(","),
                ).join("\n");
                const blob = new Blob([header + body], { type: "text/csv" });
                const a = document.createElement("a");
                a.href = URL.createObjectURL(blob);
                a.download = "call-records.csv";
                a.click();
              }}>
                <Download className="size-3.5" /> CSV
              </Button>
            ) : null}
          </DialogHeader>
          {drillQ.isLoading ? <LoadingBlock /> : null}
          {drillQ.data ? <p className="text-xs text-muted-foreground">{drillQ.data.total} records</p> : null}
          <div className="min-h-0 flex-1 overflow-auto">
            {drillQ.data ? (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-3 py-2">Date & time (IST)</th>
                    <th className="px-3 py-2">Agent</th>
                    <th className="px-3 py-2">Customer</th>
                    <th className="px-3 py-2">Direction</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Talk</th>
                    <th className="px-3 py-2">App</th>
                    <th className="px-3 py-2">Recording</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {drillQ.data.items.map((r) => (
                    <tr key={r.id} className="border-b border-border/40">
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                        {new Date(r.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                      </td>
                      <td className="px-3 py-2">{r.agentName ?? "—"}</td>
                      <td className="px-3 py-2 font-mono text-xs">{r.customerPhone}</td>
                      <td className="px-3 py-2 capitalize">{r.direction}</td>
                      <td className="px-3 py-2">{r.status || r.outcome}</td>
                      <td className="px-3 py-2 tabular-nums">{fmtDuration(r.talkTimeSec)}</td>
                      <td className="px-3 py-2 text-xs">{r.appName || "—"}</td>
                      <td className="px-3 py-2">
                        {r.recordingUrl ? (
                          <a href={r.recordingUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                            Listen
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {r.recordingUrl && r.exotelId ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-7 text-xs"
                            onClick={async () => {
                              const res = await api<{ href: string }>(
                                `/api/call-analytics/records/${encodeURIComponent(r.exotelId!)}/qa-review`,
                                { method: "POST" },
                              );
                              window.location.href = res.href;
                            }}
                          >
                            Review
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}