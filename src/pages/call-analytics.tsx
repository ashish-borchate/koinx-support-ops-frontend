import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from "recharts";
import { Download, Info, Upload } from "lucide-react";
import { DataTableShell, ErrorBlock, LoadingBlock, PageHeader, SectionHeader } from "@/components/bits";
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
  const [agentSearch, setAgentSearch] = useState("");
  const [expandedPhone, setExpandedPhone] = useState<string | null>(null);
  const [drill, setDrill] = useState<{ key: string; title: string; hour?: number; chartDate?: string; agentPhone?: string } | null>(null);

  const [chartView, setChartView] = useState<"period" | "day" | "hour_across" | "day_hour">("period");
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
    if (chartView === "day") p.set("chartDate", chartDay);
    if (chartView === "hour_across") p.set("chartHour", chartHour);
    if (chartView === "day_hour") {
      p.set("chartDate", chartDay);
      p.set("chartHour", chartHour);
    }
    return p.toString();
  }, [chartDay, chartHour, chartView, from, to]);

  const metricsQ = useQuery({
    queryKey: ["call-analytics-metrics", metricsQs],
    queryFn: () =>
      api<{ team: TeamMetrics; chart: ChartSeries; agents: AgentMetrics[] }>(`/api/call-analytics/metrics?${metricsQs}`),
    staleTime: STALE.operational,
  });

  const team = metricsQ.data?.team;
  const chart = metricsQ.data?.chart;
  const agents = metricsQ.data?.agents ?? [];

  const filteredAgents = useMemo(() => {
    const q = agentSearch.trim().toLowerCase();
    if (!q) return agents;
    return agents.filter(
      (a) =>
        a.agentName.toLowerCase().includes(q) ||
        a.agentPhone.includes(q) ||
        q.split(/\s+/).every((part) => a.agentName.toLowerCase().includes(part)),
    );
  }, [agentSearch, agents]);

  const expanded = expandedPhone ? agents.find((a) => a.agentPhone === expandedPhone) : null;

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

  const dateToolbar = (
    <div className="flex flex-wrap items-end gap-2">
      <Select value={preset} onValueChange={(v) => applyPreset(v as typeof preset)}>
        <SelectTrigger className="h-9 w-[11rem] bg-card">
          <SelectValue />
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
          <IstDatePicker value={from} onChange={(v) => { setFrom(v); setPreset("custom"); }} className="h-9 w-[11rem]" />
          <IstDatePicker value={to} onChange={(v) => { setTo(v); setPreset("custom"); }} className="h-9 w-[11rem]" />
        </>
      ) : (
        <span className="pb-2 text-sm text-muted-foreground whitespace-nowrap">{from === to ? from : `${from} → ${to}`}</span>
      )}
    </div>
  );

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Call Analytics"
        description="Exotel CDR — team and agent calling metrics (Mon–Sun IST weeks). Daily CSV uploads accumulate by call Id."
        descriptionClassName="whitespace-nowrap text-xs sm:text-sm max-w-none overflow-x-auto"
        secondaryAction={dateToolbar}
        action={
          canUpload ? (
            <Button size="sm" className="h-9 gap-1.5" onClick={() => setUploadOpen(true)}>
              <Upload className="size-4" />
              Upload CDR
            </Button>
          ) : null
        }
      />

      {metricsQ.isLoading ? <LoadingBlock /> : null}
      {metricsQ.isError ? <ErrorBlock message={(metricsQ.error as Error).message} /> : null}

      {team ? (
        <>
          <section className="space-y-3">
            <SectionHeader title="Team" />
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

          <section className="space-y-3 rounded-lg border bg-card p-4">
            <div className="flex flex-wrap items-end gap-2">
              <SectionHeader title="Calls by hour (IST)" className="mb-0 flex-1" />
              <Select value={chartView} onValueChange={(v) => setChartView(v as typeof chartView)}>
                <SelectTrigger className="h-9 w-[14rem]"><SelectValue /></SelectTrigger>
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
                  <SelectTrigger className="h-9 w-[6rem]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: 24 }, (_, h) => (
                      <SelectItem key={h} value={String(h)}>{h}:00</SelectItem>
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
                      fill="hsl(var(--primary))"
                      className="cursor-pointer"
                      onClick={(d) => {
                        const hour = (d as { payload?: { hour: number } }).payload?.hour;
                        if (hour === undefined) return;
                        openDrill("team_hour_inbound", `Inbound ${hour}:00`, {
                          hour,
                          chartDate: chart.mode === "day_hourly" ? chart.date : undefined,
                        });
                      }}
                    />
                    <Bar
                      dataKey="outbound"
                      name="Outbound"
                      fill="hsl(var(--muted-foreground))"
                      className="cursor-pointer"
                      onClick={(d) => {
                        const hour = (d as { payload?: { hour: number } }).payload?.hour;
                        if (hour === undefined) return;
                        openDrill("team_hour_outbound", `Outbound ${hour}:00`, {
                          hour,
                          chartDate: chart.mode === "day_hourly" ? chart.date : undefined,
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
                    <Bar dataKey="inbound" name="Inbound" fill="hsl(var(--primary))" />
                    <Bar dataKey="outbound" name="Outbound" fill="hsl(var(--muted-foreground))" />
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
                    <Bar dataKey="inbound" name="Inbound" fill="hsl(var(--primary))" />
                    <Bar dataKey="outbound" name="Outbound" fill="hsl(var(--muted-foreground))" />
                  </BarChart>
                </ResponsiveContainer>
              ) : null}
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <SectionHeader title="Agents" className="mb-0" />
              <Input
                placeholder="Search agent name or phone…"
                value={agentSearch}
                onChange={(e) => setAgentSearch(e.target.value)}
                className="h-9 max-w-xs"
              />
            </div>
            <DataTableShell>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1100px] text-sm">
                  <thead>
                    <tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                      <th className="px-2 py-2">Agent</th>
                      <th className="px-2 py-2">Phone</th>
                      <th className="px-2 py-2">Received</th>
                      <th className="px-2 py-2">Answered</th>
                      <th className="px-2 py-2">In ans %</th>
                      <th className="px-2 py-2">Missed</th>
                      <th className="px-2 py-2">Outbound</th>
                      <th className="px-2 py-2">Out conn.</th>
                      <th className="px-2 py-2">Out rate</th>
                      <th className="px-2 py-2">Callbacks</th>
                      <th className="px-2 py-2">Teammate CB</th>
                      <th className="px-2 py-2">CB rate</th>
                      <th className="px-2 py-2">Talk</th>
                      <th className="px-2 py-2">Avg talk</th>
                      <th className="px-2 py-2">Short</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAgents.map((a) => (
                      <tr
                        key={a.agentPhone}
                        className={`border-b border-border/50 cursor-pointer hover:bg-muted/40 ${expandedPhone === a.agentPhone ? "bg-muted/30" : ""}`}
                        onClick={() => setExpandedPhone((p) => (p === a.agentPhone ? null : a.agentPhone))}
                      >
                        <td className="px-2 py-2 font-medium">{a.agentName}</td>
                        <td className="px-2 py-2 font-mono text-xs">{a.agentPhone}</td>
                        <td className="px-2 py-2 tabular-nums">{a.callsReceived}</td>
                        <td className="px-2 py-2 tabular-nums">{a.callsAnswered}</td>
                        <td className="px-2 py-2 tabular-nums">{fmtRate(a.inboundAnswerRate)}</td>
                        <td className="px-2 py-2 tabular-nums">{a.missed}</td>
                        <td className="px-2 py-2 tabular-nums">{a.outbound}</td>
                        <td className="px-2 py-2 tabular-nums">{a.outboundConnected}</td>
                        <td className="px-2 py-2 tabular-nums">{fmtRate(a.outboundConnectRate)}</td>
                        <td className="px-2 py-2 tabular-nums">{a.callbacksByAgent}</td>
                        <td className="px-2 py-2 tabular-nums">{a.missedClosedByTeammate}</td>
                        <td className="px-2 py-2 tabular-nums">{fmtRate(a.agentCallbackRate)}</td>
                        <td className="px-2 py-2 tabular-nums">{fmtDuration(a.totalTalkTimeSec)}</td>
                        <td className="px-2 py-2 tabular-nums">{a.avgTalkTimeSec != null ? fmtDuration(a.avgTalkTimeSec) : "—"}</td>
                        <td className="px-2 py-2 tabular-nums">{a.shortCalls}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </DataTableShell>
            {!filteredAgents.length ? <p className="text-sm text-muted-foreground">No agents match your search in this date range.</p> : null}

            {expanded ? (
              <div className="rounded-lg border bg-muted/20 p-4">
                <p className="mb-2 text-sm font-medium">
                  {expanded.agentName} · {expanded.agentPhone}
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    First {expanded.firstCallIst ?? "—"} · Last {expanded.lastCallIst ?? "—"} · Longest {expanded.longestCallSec != null ? fmtDuration(expanded.longestCallSec) : "—"}
                  </span>
                </p>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                  <MetricCard label="Received" value={String(expanded.callsReceived)} definition="" formula="" onDrill={() => openDrill("agent_calls_received", "Received", { agentPhone: expanded.agentPhone })} />
                  <MetricCard label="Answered" value={String(expanded.callsAnswered)} definition="" formula="" onDrill={() => openDrill("agent_calls_answered", "Answered", { agentPhone: expanded.agentPhone })} />
                  <MetricCard label="Missed" value={String(expanded.missed)} definition="" formula="" onDrill={() => openDrill("agent_missed", "Missed", { agentPhone: expanded.agentPhone })} />
                  <MetricCard label="Callbacks" value={String(expanded.callbacksByAgent)} definition="" formula="" onDrill={() => openDrill("agent_callbacks_by_agent", "Callbacks", { agentPhone: expanded.agentPhone })} />
                </div>
              </div>
            ) : null}
          </section>
        </>
      ) : null}

      {canUpload ? <CallAnalyticsUploadDialog open={uploadOpen} onOpenChange={setUploadOpen} /> : null}

      <Dialog open={Boolean(drill)} onOpenChange={(o) => !o && setDrill(null)}>
        <DialogContent className="max-w-5xl max-h-[85vh] flex flex-col overflow-hidden">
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
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="p-2 text-left">When</th>
                    <th className="p-2 text-left">Agent</th>
                    <th className="p-2 text-left">Customer</th>
                    <th className="p-2 text-left">Dir</th>
                    <th className="p-2 text-left">Status</th>
                    <th className="p-2 text-left">Talk</th>
                  </tr>
                </thead>
                <tbody>
                  {drillQ.data.items.map((r) => (
                    <tr key={r.id} className="border-b border-border/40">
                      <td className="p-2 whitespace-nowrap">{new Date(r.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                      <td className="p-2">{r.agentName}</td>
                      <td className="p-2 font-mono">{r.customerPhone}</td>
                      <td className="p-2">{r.direction}</td>
                      <td className="p-2">{r.status || r.outcome}</td>
                      <td className="p-2">{fmtDuration(r.talkTimeSec)}</td>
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