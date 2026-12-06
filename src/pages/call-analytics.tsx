import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from "recharts";
import { Download, Info, Upload } from "lucide-react";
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

type TeamMetrics = {
  totalInbound: number;
  totalOutbound: number;
  connected: number;
  outboundConnectRate: number | null;
  inboundAnswerRate: number | null;
  missed: number;
  ivrAbandoned: number;
  callbacksDone: number;
  openCallbacks: number;
  teamCallbackRate: number | null;
  avgTimeToCallbackSec: number | null;
  totalTalkTimeSec: number;
  avgTalkTimeSec: number | null;
  repeatCallers: number;
};

type AgentMetrics = TeamMetrics & {
  agentPhone: string;
  agentName: string;
  callsReceived: number;
  callsAnswered: number;
  inboundAnswerRate: number | null;
  outbound: number;
  outboundConnected: number;
  outboundConnectRate: number | null;
  callbacksByAgent: number;
  missedClosedByTeammate: number;
  agentCallbackRate: number | null;
  shortCalls: number;
  longestCallSec: number | null;
  firstCallIst: string | null;
  lastCallIst: string | null;
};

type ChartSeries =
  | { mode: "period_hourly"; hourly: Array<{ hour: number; inbound: number; outbound: number }> }
  | { mode: "day_hourly"; date: string; hourly: Array<{ hour: number; inbound: number; outbound: number }> }
  | { mode: "hour_by_day"; hour: number; days: Array<{ dateIst: string; inbound: number; outbound: number }> }
  | { mode: "day_hour_slot"; date: string; hour: number; inbound: number; outbound: number };

type CallRecord = {
  id: string;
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

const CHART_INBOUND = "#2563eb";
const CHART_OUTBOUND = "#ea580c";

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
}: {
  label: string;
  value: string;
  definition: string;
  formula: string;
  onDrill?: () => void;
}) {
  const inner = (
    <div className="rounded-lg border bg-card px-3 py-2.5 shadow-[var(--shadow-card)] text-left w-full">
      <div className="flex items-center gap-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
        <MetricInfo definition={definition} formula={formula} />
      </div>
      <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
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
  this_week: "This week",
  last_week: "Last week",
  this_month: "This month",
  last_month: "Last month",
  custom: "Custom range",
};

function HourlyChartPanel({
  title,
  chart,
  chartView,
  setChartView,
  chartDay,
  setChartDay,
  chartHour,
  setChartHour,
  onDrill,
  drillAgentPhone,
}: {
  title: string;
  chart: ChartSeries | undefined;
  chartView: "period" | "day" | "hour_across" | "day_hour";
  setChartView: (v: "period" | "day" | "hour_across" | "day_hour") => void;
  chartDay: string;
  setChartDay: (v: string) => void;
  chartHour: string;
  setChartHour: (v: string) => void;
  onDrill: (key: string, title: string, extra?: { hour?: number; chartDate?: string; agentPhone?: string }) => void;
  drillAgentPhone?: string;
}) {
  const drillExtra = drillAgentPhone ? { agentPhone: drillAgentPhone } : undefined;
  return (
    <section className="space-y-3 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-end gap-2">
        <SectionHeader title={title} className="mb-0 flex-1" />
        <Select value={chartView} onValueChange={(v) => setChartView(v as typeof chartView)}>
          <SelectTrigger className="h-9 w-[14rem] bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="period">Entire period (by hour)</SelectItem>
            <SelectItem value="day">Single day (by hour)</SelectItem>
            <SelectItem value="hour_across">One hour slot (by day)</SelectItem>
            <SelectItem value="day_hour">Single day + hour</SelectItem>
          </SelectContent>
        </Select>
        {chartView === "day" || chartView === "day_hour" ? (
          <IstDatePicker value={chartDay} onChange={setChartDay} className="h-9 w-[11rem]" />
        ) : null}
        {chartView === "hour_across" || chartView === "day_hour" ? (
          <Select value={chartHour} onValueChange={setChartHour}>
            <SelectTrigger className="h-9 w-[6rem] bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: 24 }, (_, h) => (
                <SelectItem key={h} value={String(h)}>
                  {h}:00
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>
      <div className="h-72">
        {chart?.mode === "period_hourly" || chart?.mode === "day_hourly" ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart.hourly}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="hour" tickFormatter={(h) => `${h}:00`} fontSize={11} />
              <YAxis fontSize={11} />
              <RechartsTooltip />
              <Legend />
              <Bar
                dataKey="inbound"
                name="Inbound"
                fill={CHART_INBOUND}
                className="cursor-pointer"
                onClick={(d) => {
                  const hour = (d as { payload?: { hour: number } }).payload?.hour;
                  if (hour === undefined) return;
                  onDrill("team_hour_inbound", `Inbound ${hour}:00`, {
                    hour,
                    chartDate: chart.mode === "day_hourly" ? chart.date : undefined,
                    ...drillExtra,
                  });
                }}
              />
              <Bar
                dataKey="outbound"
                name="Outbound"
                fill={CHART_OUTBOUND}
                className="cursor-pointer"
                onClick={(d) => {
                  const hour = (d as { payload?: { hour: number } }).payload?.hour;
                  if (hour === undefined) return;
                  onDrill("team_hour_outbound", `Outbound ${hour}:00`, {
                    hour,
                    chartDate: chart.mode === "day_hourly" ? chart.date : undefined,
                    ...drillExtra,
                  });
                }}
              />
            </BarChart>
          </ResponsiveContainer>
        ) : null}
        {chart?.mode === "hour_by_day" ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart.days}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="dateIst" fontSize={10} />
              <YAxis fontSize={11} />
              <RechartsTooltip />
              <Legend />
              <Bar dataKey="inbound" name="Inbound" fill={CHART_INBOUND} />
              <Bar dataKey="outbound" name="Outbound" fill={CHART_OUTBOUND} />
            </BarChart>
          </ResponsiveContainer>
        ) : null}
        {chart?.mode === "day_hour_slot" ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={[{ label: `${chart.date} ${chart.hour}:00`, inbound: chart.inbound, outbound: chart.outbound }]}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" fontSize={11} />
              <YAxis fontSize={11} />
              <RechartsTooltip />
              <Legend />
              <Bar dataKey="inbound" name="Inbound" fill={CHART_INBOUND} />
              <Bar dataKey="outbound" name="Outbound" fill={CHART_OUTBOUND} />
            </BarChart>
          </ResponsiveContainer>
        ) : null}
      </div>
    </section>
  );
}

export function CallAnalyticsPage() {
  const { canMutate } = useAuth();
  const canUpload = canMutate("call_analytics.upload");
  const yesterday = addDays(calendarDateIst(), -1);

  const [preset, setPreset] = useState<
    "yesterday" | "this_week" | "last_week" | "this_month" | "last_month" | "custom"
  >("yesterday");
  const [from, setFrom] = useState(yesterday);
  const [to, setTo] = useState(yesterday);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [mainTab, setMainTab] = useState<"team" | "agent" | "compare">("team");
  const [callSearch, setCallSearch] = useState("");
  const [agentSearch, setAgentSearch] = useState("");
  const [selectedAgentPhone, setSelectedAgentPhone] = useState("");
  const [drill, setDrill] = useState<{ key: string; title: string; hour?: number; chartDate?: string; agentPhone?: string } | null>(null);

  const [teamChartView, setTeamChartView] = useState<"period" | "day" | "hour_across" | "day_hour">("period");
  const [agentChartView, setAgentChartView] = useState<"period" | "day" | "hour_across" | "day_hour">("period");
  const [chartDay, setChartDay] = useState(yesterday);
  const [chartHour, setChartHour] = useState("10");

  function applyPreset(p: typeof preset) {
    setPreset(p);
    const y = addDays(calendarDateIst(), -1);
    if (p === "yesterday") {
      setFrom(y);
      setTo(y);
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
    if (mainTab === "compare") return p.toString();
    const chartView = mainTab === "agent" ? agentChartView : teamChartView;
    if (chartView === "day") p.set("chartDate", chartDay);
    if (chartView === "hour_across") p.set("chartHour", chartHour);
    if (chartView === "day_hour") {
      p.set("chartDate", chartDay);
      p.set("chartHour", chartHour);
    }
    if (mainTab === "agent" && selectedAgentPhone) {
      p.set("chartAgentPhone", selectedAgentPhone);
    }
    return p.toString();
  }, [agentChartView, chartDay, chartHour, from, mainTab, selectedAgentPhone, teamChartView, to]);

  const metricsQ = useQuery({
    queryKey: ["call-analytics-metrics", metricsQs],
    queryFn: () =>
      api<{ team: TeamMetrics; chart: ChartSeries; agents: AgentMetrics[] }>(`/api/call-analytics/metrics?${metricsQs}`),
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
  const chart = metricsQ.data?.chart;
  const agents = metricsQ.data?.agents ?? [];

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
    if (drill.chartDate) p.set("chartDate", drill.chartDate);
    return p.toString();
  }, [drill, from, to]);

  const drillQ = useQuery({
    queryKey: ["call-analytics-drill", drill?.key, drillQs],
    queryFn: () => api<{ total: number; items: CallRecord[] }>(`/api/call-analytics/metrics/${drill!.key}/records?${drillQs}`),
    enabled: Boolean(drill),
    staleTime: STALE.operational,
  });

  const openDrill = (key: string, title: string, extra?: Partial<typeof drill>) =>
    setDrill({ key, title, ...extra });

  const dateRangeLabel = from === to ? from : `${from} → ${to}`;

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <PageHeader title="Call Analytics" className="mb-0" />
      <p className="text-xs text-muted-foreground">
        Exotel CDR · Mon–Sun IST weeks · daily uploads accumulate by call Id.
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
              <MetricCard label="Total inbound" value={formatNumber(team.totalInbound, 0)} definition="All inbound legs." formula="count(inbound)" onDrill={() => openDrill("team_total_inbound", "Inbound")} />
              <MetricCard label="Total outbound" value={formatNumber(team.totalOutbound, 0)} definition="All outbound legs." formula="count(outbound)" onDrill={() => openDrill("team_total_outbound", "Outbound")} />
              <MetricCard label="Connected" value={formatNumber(team.connected, 0)} definition="Completed conversations." formula="Status=completed AND duration>0" onDrill={() => openDrill("team_connected", "Connected")} />
              <MetricCard label="Outbound connect rate" value={fmtRate(team.outboundConnectRate)} definition="Outbound that connected." formula="connected outbound / outbound" />
              <MetricCard label="Inbound answer rate" value={fmtRate(team.inboundAnswerRate)} definition="Answered vs missed." formula="connected in / (connected in + missed)" />
              <MetricCard label="Missed" value={formatNumber(team.missed, 0)} definition="Inbound missed-call." formula="count(missed)" onDrill={() => openDrill("team_missed", "Missed")} />
              <MetricCard label="IVR abandoned" value={formatNumber(team.ivrAbandoned, 0)} definition="IVR drop." formula="count(call-attempt)" onDrill={() => openDrill("team_ivr_abandoned", "IVR")} />
              <MetricCard label="Callbacks done" value={formatNumber(team.callbacksDone, 0)} definition="Team closed missed same day." formula="teamCallback=true" onDrill={() => openDrill("team_callbacks_done", "Callbacks done")} />
              <MetricCard label="Open callbacks" value={formatNumber(team.openCallbacks, 0)} definition="Missed without callback." formula="teamCallback=false" onDrill={() => openDrill("team_open_callbacks", "Open callbacks")} />
              <MetricCard label="Team callback rate" value={fmtRate(team.teamCallbackRate)} definition="Share of missed closed." formula="callbacks done / missed" />
              <MetricCard label="Avg time to callback" value={team.avgTimeToCallbackSec != null ? fmtDuration(team.avgTimeToCallbackSec) : "—"} definition="Miss to callback." formula="avg delta" />
              <MetricCard label="Total talk time" value={fmtDuration(team.totalTalkTimeSec)} definition="Connected talk sum." formula="sum(duration)" onDrill={() => openDrill("team_total_talk_time", "Talk time")} />
              <MetricCard label="Avg talk time" value={team.avgTalkTimeSec != null ? fmtDuration(team.avgTalkTimeSec) : "—"} definition="Per connected call." formula="talk / connected" />
              <MetricCard label="Repeat callers" value={formatNumber(team.repeatCallers, 0)} definition="2+ inbound same day." formula="repeat inbound" onDrill={() => openDrill("team_repeat_callers", "Repeat callers")} />
            </div>
          </section>

          <HourlyChartPanel
            title="Calls by hour (IST) — team"
            chart={chart}
            chartView={teamChartView}
            setChartView={setTeamChartView}
            chartDay={chartDay}
            setChartDay={setChartDay}
            chartHour={chartHour}
            setChartHour={setChartHour}
            onDrill={openDrill}
          />
        </>
      ) : !metricsQ.isFetching ? (
        <p className="text-sm text-muted-foreground">No team metrics for this range.</p>
      ) : null}
          </div>
        ) : null}

        {mainTab === "agent" ? (
          <div className="mt-4 space-y-4">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Employee metrics</h4>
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
                  First {selectedAgent.firstCallIst ?? "—"} · Last {selectedAgent.lastCallIst ?? "—"} · Longest{" "}
                  {selectedAgent.longestCallSec != null ? fmtDuration(selectedAgent.longestCallSec) : "—"}
                </p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
                  <AgentKpiCard
                    label="Calls received"
                    value={formatNumber(selectedAgent.callsReceived, 0)}
                    toneIndex={0}
                    onClick={() => openDrill("agent_calls_received", "Calls received", { agentPhone: selectedAgent.agentPhone })}
                  />
                  <AgentKpiCard
                    label="Calls answered"
                    value={formatNumber(selectedAgent.callsAnswered, 0)}
                    toneIndex={1}
                    onClick={() => openDrill("agent_calls_answered", "Calls answered", { agentPhone: selectedAgent.agentPhone })}
                  />
                  <AgentKpiCard label="Inbound answer rate" value={fmtRate(selectedAgent.inboundAnswerRate)} toneIndex={2} />
                  <AgentKpiCard
                    label="Missed"
                    value={formatNumber(selectedAgent.missed, 0)}
                    toneIndex={3}
                    onClick={() => openDrill("agent_missed", "Missed", { agentPhone: selectedAgent.agentPhone })}
                  />
                  <AgentKpiCard
                    label="Outbound"
                    value={formatNumber(selectedAgent.outbound, 0)}
                    toneIndex={4}
                    onClick={() => openDrill("agent_outbound", "Outbound", { agentPhone: selectedAgent.agentPhone })}
                  />
                  <AgentKpiCard label="Outbound connect rate" value={fmtRate(selectedAgent.outboundConnectRate)} toneIndex={5} />
                  <AgentKpiCard
                    label="Callbacks by agent"
                    value={formatNumber(selectedAgent.callbacksByAgent, 0)}
                    toneIndex={0}
                    onClick={() => openDrill("agent_callbacks_by_agent", "Callbacks", { agentPhone: selectedAgent.agentPhone })}
                  />
                  <AgentKpiCard label="Agent callback rate" value={fmtRate(selectedAgent.agentCallbackRate)} toneIndex={1} />
                  <AgentKpiCard
                    label="Missed closed by teammate"
                    value={formatNumber(selectedAgent.missedClosedByTeammate, 0)}
                    toneIndex={2}
                    onClick={() =>
                      openDrill("agent_missed_closed_by_teammate", "Closed by teammate", { agentPhone: selectedAgent.agentPhone })
                    }
                  />
                  <AgentKpiCard label="Total talk time" value={fmtDuration(selectedAgent.totalTalkTimeSec)} toneIndex={3} />
                  <AgentKpiCard
                    label="Avg talk time"
                    value={selectedAgent.avgTalkTimeSec != null ? fmtDuration(selectedAgent.avgTalkTimeSec) : "—"}
                    toneIndex={4}
                  />
                  <AgentKpiCard
                    label="Short calls"
                    value={formatNumber(selectedAgent.shortCalls, 0)}
                    toneIndex={5}
                    onClick={() => openDrill("agent_short_calls", "Short calls", { agentPhone: selectedAgent.agentPhone })}
                  />
                </div>
              </article>

              <HourlyChartPanel
                title={`Calls by hour (IST) — ${selectedAgent.agentName}`}
                chart={chart}
                chartView={agentChartView}
                setChartView={setAgentChartView}
                chartDay={chartDay}
                setChartDay={setChartDay}
                chartHour={chartHour}
                setChartHour={setChartHour}
                onDrill={openDrill}
                drillAgentPhone={selectedAgent.agentPhone}
              />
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