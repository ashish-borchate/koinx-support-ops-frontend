import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from "recharts";
import { Download, Info, Upload } from "lucide-react";
import { DataTableShell, ErrorBlock, LoadingBlock, PageHeader, SectionHeader } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { IstDatePicker } from "@/components/ui/ist-date-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, apiFormData } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { addDays, currentWeekStart, formatNumber, lastCompletedWeekStart, monthKey } from "@/lib/format";
import { STALE } from "@/lib/query-client";

type TeamMetrics = {
  totalInbound: number;
  totalOutbound: number;
  connected: number;
  outboundConnected: number;
  inboundConnected: number;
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
  hourly: Array<{ hour: number; inbound: number; outbound: number }>;
};

type AgentMetrics = TeamMetrics & {
  hubAgentId: string;
  agentName: string;
  callsReceived: number;
  callsAnswered: number;
  outbound: number;
  callbacksByAgent: number;
  missedClosedByTeammate: number;
  agentCallbackRate: number | null;
  shortCalls: number;
  longestCallSec: number | null;
  firstCallIst: string | null;
  lastCallIst: string | null;
};

type MetricsPayload = {
  from: string;
  to: string;
  team: TeamMetrics;
  agents: AgentMetrics[];
};

type CallRecord = {
  id: string;
  dateIst: string;
  direction: string;
  outcome: string;
  agentName: string | null;
  customerPhone: string;
  startAt: string;
  talkTimeSec: number;
  status: string;
  appName: string;
  disconnectedBy: string;
  recordingUrl: string | null;
  agentCallback: boolean;
  teamCallback: boolean;
  callbackAt: string | null;
  timeToCallbackSec: number | null;
};

type SuggestedMapping = {
  phone: string;
  exotelName: string;
  suggestedHubUserId: string;
  suggestedHubUserName: string;
  confidence: string;
};

function calendarDateIst(d = new Date()) {
  const ist = new Date(d.getTime() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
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

function istTime(iso: string) {
  return new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "medium" });
}

function exportCsv(rows: CallRecord[], filename: string) {
  const headers = [
    "date",
    "time",
    "agent",
    "customer",
    "direction",
    "status",
    "outcome",
    "talk_time_sec",
    "app",
    "disconnected_by",
    "recording",
    "callback_at",
    "callback_sec",
  ];
  const lines = rows.map((r) =>
    [
      r.dateIst,
      r.startAt,
      r.agentName ?? "",
      r.customerPhone,
      r.direction,
      r.status,
      r.outcome,
      r.talkTimeSec,
      r.appName,
      r.disconnectedBy,
      r.recordingUrl ?? "",
      r.callbackAt ?? "",
      r.timeToCallbackSec ?? "",
    ]
      .map((c) => `"${String(c).replace(/"/g, '""')}"`)
      .join(","),
  );
  const blob = new Blob([[headers.join(","), ...lines].join("\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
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
      <button type="button" onClick={onDrill} className="cursor-pointer transition hover:ring-2 hover:ring-primary/30 rounded-lg">
        {inner}
      </button>
    );
  }
  return inner;
}

export function CallAnalyticsPage() {
  const { can, canMutate, readOnly } = useAuth();
  const teamView = can("call_analytics.view_team");
  const canUpload = canMutate("call_analytics.upload");
  const canMap = can("call_analytics.manage_mappings");

  const yesterday = addDays(calendarDateIst(), -1);
  const [preset, setPreset] = useState<"yesterday" | "this_week" | "last_week" | "this_month" | "custom">("yesterday");
  const [from, setFrom] = useState(yesterday);
  const [to, setTo] = useState(yesterday);
  const [agentId, setAgentId] = useState("all");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [mapPhone, setMapPhone] = useState("");
  const [mapUserId, setMapUserId] = useState("");
  const [drill, setDrill] = useState<{ key: string; title: string; hour?: number } | null>(null);
  const [sortCol, setSortCol] = useState<keyof AgentMetrics>("callsReceived");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [pendingSuggestions, setPendingSuggestions] = useState<SuggestedMapping[]>([]);
  const [uploadPhase, setUploadPhase] = useState<"idle" | "uploading" | "processing">("idle");
  const qc = useQueryClient();

  async function waitForUploadJob(uploadId: string) {
    const deadline = Date.now() + 15 * 60 * 1000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 2000));
      const st = await api<{
        status: string;
        error: string | null;
        dateFrom: string;
        dateTo: string;
        rowCount: number;
        rowsSkipped: number;
        unknownAgentPhones: string[];
        suggestedMappings: SuggestedMapping[];
      }>(`/api/call-analytics/uploads/${uploadId}`);
      if (st.status === "complete") return st;
      if (st.status === "failed") throw new Error(st.error || "Import failed on the server.");
    }
    throw new Error("Import is still running — check Upload history in a minute or try again.");
  }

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
    }
  }

  const qs = useMemo(() => new URLSearchParams({ from, to }).toString(), [from, to]);

  const metricsQ = useQuery({
    queryKey: ["call-analytics-metrics", qs],
    queryFn: () => api<MetricsPayload>(`/api/call-analytics/metrics?${qs}`),
    staleTime: STALE.operational,
  });

  const agents = metricsQ.data?.agents ?? [];
  const selectedAgent = agentId === "all" ? null : agents.find((a) => a.hubAgentId === agentId);

  const drillQs = useMemo(() => {
    if (!drill) return "";
    const p = new URLSearchParams({ from, to });
    const agentScope = drill.key.startsWith("agent_") ? (agentId !== "all" ? agentId : selectedAgent?.hubAgentId) : undefined;
    if (agentScope) p.set("agentId", agentScope);
    if (drill.hour !== undefined) p.set("hour", String(drill.hour));
    return p.toString();
  }, [agentId, drill, from, selectedAgent?.hubAgentId, to]);

  const drillQ = useQuery({
    queryKey: ["call-analytics-drill", drill?.key, drillQs],
    queryFn: () =>
      api<{ total: number; items: CallRecord[] }>(`/api/call-analytics/metrics/${drill!.key}/records?${drillQs}`),
    enabled: Boolean(drill),
    staleTime: STALE.operational,
  });

  const mapsQ = useQuery({
    queryKey: ["call-analytics-maps"],
    queryFn: () => api<{ maps: Array<{ id: string; phone: string; hubUserId: string; hubUserName: string; active: boolean }> }>("/api/call-analytics/agent-maps"),
    enabled: canMap,
    staleTime: STALE.catalog,
  });

  const rosterQ = useQuery({
    queryKey: ["call-analytics-roster"],
    queryFn: () => api<{ agents: Array<{ id: string; name: string }> }>("/api/agent-activity/roster"),
    enabled: teamView || canMap,
    staleTime: STALE.catalog,
  });

  const uploadM = useMutation({
    mutationFn: async () => {
      if (!uploadFile) throw new Error("Choose a CSV file.");
      setUploadPhase("uploading");
      const fd = new FormData();
      fd.append("file", uploadFile);
      try {
        const started = await apiFormData<{ uploadId: string; status: string }>("/api/call-analytics/uploads", fd);
        setUploadPhase("processing");
        return waitForUploadJob(started.uploadId);
      } finally {
        setUploadPhase("idle");
      }
    },
    onSuccess: (data) => {
      toast.success(`Imported ${data.rowCount} rows (${data.dateFrom} → ${data.dateTo}). Skipped ${data.rowsSkipped ?? 0} non-tracked agent rows.`);
      if (data.unknownAgentPhones?.length) {
        toast.message(`${data.unknownAgentPhones.length} unmapped agent number(s).`);
      }
      if (data.suggestedMappings?.length) {
        setPendingSuggestions(data.suggestedMappings);
        toast.message(`${data.suggestedMappings.length} suggested agent mapping(s) — review below.`);
      }
      setUploadFile(null);
      void qc.invalidateQueries({ queryKey: ["call-analytics"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const mapM = useMutation({
    mutationFn: (body: { phone: string; hubUserId: string }) =>
      api("/api/call-analytics/agent-maps", { method: "PUT", body: JSON.stringify(body) }),
    onSuccess: () => {
      toast.success("Mapping saved (existing calls updated).");
      setMapPhone("");
      setMapUserId("");
      void qc.invalidateQueries({ queryKey: ["call-analytics"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const team = metricsQ.data?.team;

  const sortedAgents = useMemo(() => {
    const rows = [...agents];
    rows.sort((a, b) => {
      const av = a[sortCol] as number | string | null;
      const bv = b[sortCol] as number | string | null;
      const na = typeof av === "number" ? av : 0;
      const nb = typeof bv === "number" ? bv : 0;
      return sortDir === "asc" ? na - nb : nb - na;
    });
    return rows;
  }, [agents, sortCol, sortDir]);

  const presetBar = (
    <div className="flex flex-wrap items-end gap-2">
      <Select
        value={preset}
        onValueChange={(v) => applyPreset(v as typeof preset)}
      >
        <SelectTrigger className="h-9 w-[11rem]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="yesterday">Yesterday</SelectItem>
          <SelectItem value="this_week">This week</SelectItem>
          <SelectItem value="last_week">Last week</SelectItem>
          <SelectItem value="this_month">This month</SelectItem>
          <SelectItem value="custom">Custom range</SelectItem>
        </SelectContent>
      </Select>
      {preset === "custom" ? (
        <>
          <IstDatePicker value={from} onChange={(v) => { setFrom(v); setPreset("custom"); }} className="h-9 w-[11rem]" />
          <IstDatePicker value={to} onChange={(v) => { setTo(v); setPreset("custom"); }} className="h-9 w-[11rem]" />
        </>
      ) : (
        <span className="pb-2 text-sm text-muted-foreground">
          {from === to ? from : `${from} → ${to}`}
        </span>
      )}
    </div>
  );

  const openDrill = (key: string, title: string, hour?: number) => setDrill({ key, title, hour });

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Call Analytics"
        description="Exotel CDR — team and agent calling metrics (Mon–Sun IST weeks). Daily CSV uploads accumulate by call Id."
        secondaryAction={presetBar}
      />

      <Tabs defaultValue="analytics">
        <TabsList>
          <TabsTrigger value="analytics">Team &amp; Agent</TabsTrigger>
          {canUpload ? <TabsTrigger value="upload">Upload</TabsTrigger> : null}
          {canMap ? <TabsTrigger value="maps">Agent maps</TabsTrigger> : null}
        </TabsList>

        <TabsContent value="analytics" className="mt-4 space-y-8">
          {metricsQ.isLoading ? <LoadingBlock /> : null}
          {metricsQ.isError ? <ErrorBlock message={(metricsQ.error as Error).message} /> : null}
          {team ? (
            <>
              <section className="space-y-3">
                <SectionHeader title="Team" />
                <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
                  <MetricCard
                    label="Total inbound calls"
                    value={formatNumber(team.totalInbound, 0)}
                    definition="All inbound legs in the date range."
                    formula="count(direction=inbound)"
                    onDrill={() => openDrill("team_total_inbound", "Total inbound")}
                  />
                  <MetricCard
                    label="Total outbound calls"
                    value={formatNumber(team.totalOutbound, 0)}
                    definition="All outbound legs in the date range."
                    formula="count(direction=outbound)"
                    onDrill={() => openDrill("team_total_outbound", "Total outbound")}
                  />
                  <MetricCard
                    label="Connected calls"
                    value={formatNumber(team.connected, 0)}
                    definition="Completed conversations."
                    formula="count(Status=completed AND ConversationDuration>0)"
                    onDrill={() => openDrill("team_connected", "Connected calls")}
                  />
                  <MetricCard
                    label="Outbound connect rate"
                    value={fmtRate(team.outboundConnectRate)}
                    definition="Share of outbound calls that connected."
                    formula="connected outbound / total outbound"
                  />
                  <MetricCard
                    label="Inbound answer rate"
                    value={fmtRate(team.inboundAnswerRate)}
                    definition="Answered inbound vs missed by agent."
                    formula="connected inbound / (connected inbound + missed_by_agent)"
                  />
                  <MetricCard
                    label="Missed calls"
                    value={formatNumber(team.missed, 0)}
                    definition="Inbound missed-call rows."
                    formula="count(inbound missed-call)"
                    onDrill={() => openDrill("team_missed", "Missed calls")}
                  />
                  <MetricCard
                    label="IVR abandoned"
                    value={formatNumber(team.ivrAbandoned, 0)}
                    definition="Inbound call-attempt with no agent."
                    formula="count(call-attempt)"
                    onDrill={() => openDrill("team_ivr_abandoned", "IVR abandoned")}
                  />
                  <MetricCard
                    label="Callbacks done (team)"
                    value={formatNumber(team.callbacksDone, 0)}
                    definition="Missed calls with same-day team callback."
                    formula="count(missed AND teamCallback=true)"
                    onDrill={() => openDrill("team_callbacks_done", "Callbacks done")}
                  />
                  <MetricCard
                    label="Open callbacks"
                    value={formatNumber(team.openCallbacks, 0)}
                    definition="Missed with no same-day outbound to customer."
                    formula="count(missed AND teamCallback=false)"
                    onDrill={() => openDrill("team_open_callbacks", "Open callbacks")}
                  />
                  <MetricCard
                    label="Team callback rate"
                    value={fmtRate(team.teamCallbackRate)}
                    definition="Missed calls closed by any agent same day."
                    formula="callbacks done / missed calls"
                  />
                  <MetricCard
                    label="Avg time to callback"
                    value={team.avgTimeToCallbackSec != null ? fmtDuration(team.avgTimeToCallbackSec) : "—"}
                    definition="Average seconds from miss to first outbound callback."
                    formula="avg(callback StartTime - missed StartTime)"
                  />
                  <MetricCard
                    label="Total talk time"
                    value={fmtDuration(team.totalTalkTimeSec)}
                    definition="Sum of talk time on connected calls."
                    formula="sum(ConversationDuration) connected"
                    onDrill={() => openDrill("team_total_talk_time", "Connected (talk time)")}
                  />
                  <MetricCard
                    label="Avg talk time"
                    value={team.avgTalkTimeSec != null ? fmtDuration(team.avgTalkTimeSec) : "—"}
                    definition="Average talk time per connected call."
                    formula="total talk time / connected calls"
                  />
                  <MetricCard
                    label="Repeat callers"
                    value={formatNumber(team.repeatCallers, 0)}
                    definition="Inbound from customers with 2+ inbound same IST day."
                    formula="count inbound where customer 2+ inbound/day"
                    onDrill={() => openDrill("team_repeat_callers", "Repeat caller inbound legs")}
                  />
                </div>
                <div className="rounded-lg border bg-card p-4">
                  <p className="mb-3 text-sm font-medium">Calls by hour (IST)</p>
                  <p className="mb-2 text-xs text-muted-foreground">Click a bar to drill down that hour.</p>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={team.hourly}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="hour" tickFormatter={(h) => `${h}:00`} fontSize={11} />
                        <YAxis fontSize={11} />
                        <RechartsTooltip />
                        <Legend />
                        <Bar
                          dataKey="inbound"
                          name="Inbound"
                          fill="hsl(var(--primary))"
                          onClick={(d) => {
                            const hour = (d as { payload?: { hour: number } }).payload?.hour;
                            if (hour !== undefined) openDrill("team_hour_inbound", `Inbound hour ${hour}:00`, hour);
                          }}
                          className="cursor-pointer"
                        />
                        <Bar
                          dataKey="outbound"
                          name="Outbound"
                          fill="hsl(var(--muted-foreground))"
                          onClick={(d) => {
                            const hour = (d as { payload?: { hour: number } }).payload?.hour;
                            if (hour !== undefined) openDrill("team_hour_outbound", `Outbound hour ${hour}:00`, hour);
                          }}
                          className="cursor-pointer"
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </section>

              <section className="space-y-3">
                <SectionHeader title="Agent" />
                <Select value={agentId} onValueChange={setAgentId}>
                  <SelectTrigger className="h-9 w-[14rem]">
                    <SelectValue placeholder="All agents" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All agents (comparison)</SelectItem>
                    {agents.map((a) => (
                      <SelectItem key={a.hubAgentId} value={a.hubAgentId}>{a.agentName}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {selectedAgent ? (
                  <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
                    <MetricCard
                      label="Calls received"
                      value={formatNumber(selectedAgent.callsReceived, 0)}
                      definition="Inbound routed to agent (answered + missed)."
                      formula="count(inbound connected OR missed for agent)"
                      onDrill={() => openDrill("agent_calls_received", "Calls received")}
                    />
                    <MetricCard
                      label="Calls answered"
                      value={formatNumber(selectedAgent.callsAnswered, 0)}
                      definition="Connected inbound for agent."
                      formula="count(inbound connected for agent)"
                      onDrill={() => openDrill("agent_calls_answered", "Calls answered")}
                    />
                    <MetricCard
                      label="Missed calls"
                      value={formatNumber(selectedAgent.missed, 0)}
                      definition="Inbound missed for agent."
                      formula="count(inbound missed for agent)"
                      onDrill={() => openDrill("agent_missed", "Missed calls")}
                    />
                    <MetricCard
                      label="Outbound calls"
                      value={formatNumber(selectedAgent.outbound, 0)}
                      definition="Outbound placed by agent."
                      formula="count(outbound for agent)"
                      onDrill={() => openDrill("agent_outbound", "Outbound")}
                    />
                    <MetricCard
                      label="Connected outbound"
                      value={formatNumber(selectedAgent.outboundConnected, 0)}
                      definition="Outbound connected."
                      formula="count(outbound connected for agent)"
                      onDrill={() => openDrill("agent_outbound_connected", "Connected outbound")}
                    />
                    <MetricCard
                      label="Connect rate"
                      value={fmtRate(selectedAgent.outboundConnectRate)}
                      definition="Outbound connect rate for agent."
                      formula="connected outbound / total outbound"
                    />
                    <MetricCard
                      label="Callbacks by agent"
                      value={formatNumber(selectedAgent.callbacksByAgent, 0)}
                      definition="Same agent called back same day after miss."
                      formula="count(missed AND agentCallback=true)"
                      onDrill={() => openDrill("agent_callbacks_by_agent", "Callbacks by agent")}
                    />
                    <MetricCard
                      label="Missed closed by teammate"
                      value={formatNumber(selectedAgent.missedClosedByTeammate, 0)}
                      definition="Teammate closed miss same day."
                      formula="teamCallback=true AND agentCallback=false"
                      onDrill={() => openDrill("agent_missed_closed_by_teammate", "Closed by teammate")}
                    />
                    <MetricCard
                      label="Agent callback rate"
                      value={fmtRate(selectedAgent.agentCallbackRate)}
                      definition="Agent own callback rate."
                      formula="callbacks by agent / missed calls"
                    />
                    <MetricCard
                      label="Avg time to callback"
                      value={selectedAgent.avgTimeToCallbackSec != null ? fmtDuration(selectedAgent.avgTimeToCallbackSec) : "—"}
                      definition="Avg miss-to-callback for agent."
                      formula="avg(callback StartTime - missed StartTime)"
                    />
                    <MetricCard
                      label="Total talk time"
                      value={fmtDuration(selectedAgent.totalTalkTimeSec)}
                      definition="Sum talk time connected."
                      formula="sum(ConversationDuration)"
                    />
                    <MetricCard
                      label="Avg talk time"
                      value={selectedAgent.avgTalkTimeSec != null ? fmtDuration(selectedAgent.avgTalkTimeSec) : "—"}
                      definition="Avg per connected call."
                      formula="total talk / connected"
                    />
                    <MetricCard
                      label="Longest call"
                      value={selectedAgent.longestCallSec != null ? fmtDuration(selectedAgent.longestCallSec) : "—"}
                      definition="Longest connected conversation."
                      formula="max(ConversationDuration) connected"
                    />
                    <MetricCard
                      label="Short calls"
                      value={formatNumber(selectedAgent.shortCalls, 0)}
                      definition="Connected calls under 15s."
                      formula="count(connected AND duration<15s)"
                      onDrill={() => openDrill("agent_short_calls", "Short calls")}
                    />
                    <MetricCard
                      label="First call"
                      value={selectedAgent.firstCallIst ?? "—"}
                      definition="Earliest call start (IST) in range."
                      formula="min(StartTime) per agent in range"
                    />
                    <MetricCard
                      label="Last call"
                      value={selectedAgent.lastCallIst ?? "—"}
                      definition="Latest call start (IST) in range."
                      formula="max(StartTime) per agent in range"
                    />
                  </div>
                ) : (
                  <DataTableShell>
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left text-xs text-muted-foreground">
                          {(
                            [
                              ["agentName", "Agent"],
                              ["callsReceived", "Received"],
                              ["callsAnswered", "Answered"],
                              ["missed", "Missed"],
                              ["outbound", "Outbound"],
                              ["outboundConnected", "Out conn."],
                              ["outboundConnectRate", "Out rate"],
                              ["callbacksByAgent", "Callbacks"],
                              ["agentCallbackRate", "CB rate"],
                              ["totalTalkTimeSec", "Talk"],
                            ] as const
                          ).map(([col, label]) => (
                            <th
                              key={col}
                              className="cursor-pointer px-3 py-2 hover:text-foreground"
                              onClick={() => {
                                if (sortCol === col) setSortDir(sortDir === "asc" ? "desc" : "asc");
                                else {
                                  setSortCol(col);
                                  setSortDir("desc");
                                }
                              }}
                            >
                              {label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {sortedAgents.map((a) => (
                          <tr key={a.hubAgentId} className="border-b border-border/50">
                            <td className="px-3 py-2 font-medium">{a.agentName}</td>
                            <td className="px-3 py-2 tabular-nums">{a.callsReceived}</td>
                            <td className="px-3 py-2 tabular-nums">{a.callsAnswered}</td>
                            <td className="px-3 py-2 tabular-nums">{a.missed}</td>
                            <td className="px-3 py-2 tabular-nums">{a.outbound}</td>
                            <td className="px-3 py-2 tabular-nums">{a.outboundConnected}</td>
                            <td className="px-3 py-2 tabular-nums">{fmtRate(a.outboundConnectRate)}</td>
                            <td className="px-3 py-2 tabular-nums">{a.callbacksByAgent}</td>
                            <td className="px-3 py-2 tabular-nums">{fmtRate(a.agentCallbackRate)}</td>
                            <td className="px-3 py-2 tabular-nums">{fmtDuration(a.totalTalkTimeSec)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </DataTableShell>
                )}
              </section>
            </>
          ) : null}
        </TabsContent>

        {canUpload ? (
          <TabsContent value="upload" className="mt-4 max-w-2xl space-y-4">
            <p className="text-sm text-muted-foreground">
              Upload Exotel CDR exports (one or many IST days per file). Rows upsert by call Id — daily files accumulate without double counting. Only tracked support agents are imported.
            </p>
            <div className="space-y-2">
              <Label>CSV file</Label>
              <Input type="file" accept=".csv,text/csv" onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)} />
            </div>
            <Button disabled={!uploadFile || readOnly || uploadM.isPending} onClick={() => uploadM.mutate()} className="gap-2">
              <Upload className="size-4" />
              {uploadPhase === "uploading"
                ? "Sending file…"
                : uploadPhase === "processing"
                  ? "Processing on server…"
                  : uploadM.isPending
                    ? "Working…"
                    : "Upload & import"}
            </Button>
            {uploadPhase === "processing" ? (
              <p className="text-xs text-muted-foreground">Large multi-day files can take 1–2 minutes. This page will update when import finishes.</p>
            ) : null}
            {pendingSuggestions.length ? (
              <section className="space-y-2 rounded-lg border p-3">
                <SectionHeader title="Suggested mappings" />
                <p className="text-xs text-muted-foreground">Confirm each mapping in Agent maps (applies to existing calls immediately).</p>
                <ul className="space-y-2 text-sm">
                  {pendingSuggestions.map((s) => (
                    <li key={s.phone} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                      <span>
                        <span className="font-mono">{s.phone}</span> · {s.exotelName} → {s.suggestedHubUserName}{" "}
                        <span className="text-muted-foreground">({s.confidence})</span>
                      </span>
                      {canMap ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={readOnly || mapM.isPending}
                          onClick={() => mapM.mutate({ phone: s.phone, hubUserId: s.suggestedHubUserId })}
                        >
                          Confirm
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </TabsContent>
        ) : null}

        {canMap ? (
          <TabsContent value="maps" className="mt-4 space-y-4">
            <p className="text-sm text-muted-foreground">
              Map Exotel agent numbers to Hub users. Changes backfill hubAgentId on all matching calls and recompute callbacks — no re-upload needed.
            </p>
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                mapM.mutate({ phone: mapPhone, hubUserId: mapUserId });
              }}
            >
              <div>
                <Label>Phone</Label>
                <Input value={mapPhone} onChange={(e) => setMapPhone(e.target.value)} className="w-40" />
              </div>
              <div>
                <Label>Hub user</Label>
                <Select value={mapUserId} onValueChange={setMapUserId}>
                  <SelectTrigger className="h-9 w-[14rem]"><SelectValue placeholder="Select user" /></SelectTrigger>
                  <SelectContent>
                    {(rosterQ.data?.agents ?? []).map((a) => (
                      <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" disabled={readOnly || mapM.isPending || !mapPhone || !mapUserId}>Save mapping</Button>
            </form>
            {mapsQ.data ? (
              <DataTableShell>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="px-3 py-2">Phone</th>
                      <th className="px-3 py-2">Hub user</th>
                      <th className="px-3 py-2">Active</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mapsQ.data.maps.map((m) => (
                      <tr key={m.id} className="border-b border-border/50">
                        <td className="px-3 py-2 font-mono">{m.phone}</td>
                        <td className="px-3 py-2">{m.hubUserName}</td>
                        <td className="px-3 py-2">{m.active ? "Yes" : "No"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </DataTableShell>
            ) : null}
          </TabsContent>
        ) : null}
      </Tabs>

      <Dialog open={Boolean(drill)} onOpenChange={(o) => !o && setDrill(null)}>
        <DialogContent className="max-w-5xl max-h-[85vh] overflow-hidden flex flex-col">
          <DialogHeader className="flex flex-row items-center justify-between gap-2 pr-8">
            <DialogTitle>{drill?.title}</DialogTitle>
            {drillQ.data?.items?.length ? (
              <Button
                size="sm"
                variant="outline"
                className="gap-1"
                onClick={() => exportCsv(drillQ.data!.items, `call-analytics-${drill!.key}.csv`)}
              >
                <Download className="size-3.5" />
                CSV
              </Button>
            ) : null}
          </DialogHeader>
          {drillQ.isLoading ? <LoadingBlock /> : null}
          {drillQ.data ? (
            <p className="text-xs text-muted-foreground">{drillQ.data.total} record(s)</p>
          ) : null}
          <div className="min-h-0 flex-1 overflow-auto">
            {drillQ.data ? (
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="p-2">Date / time</th>
                    <th className="p-2">Agent</th>
                    <th className="p-2">Customer</th>
                    <th className="p-2">Dir</th>
                    <th className="p-2">Status</th>
                    <th className="p-2">Talk</th>
                    <th className="p-2">App</th>
                    <th className="p-2">Disc.</th>
                    <th className="p-2">Callback</th>
                    <th className="p-2">Rec.</th>
                  </tr>
                </thead>
                <tbody>
                  {drillQ.data.items.map((r) => (
                    <tr key={r.id} className="border-b border-border/40">
                      <td className="p-2 whitespace-nowrap">{istTime(r.startAt)}</td>
                      <td className="p-2">{r.agentName ?? "—"}</td>
                      <td className="p-2 font-mono">{r.customerPhone}</td>
                      <td className="p-2">{r.direction}</td>
                      <td className="p-2">{r.status || r.outcome}</td>
                      <td className="p-2 tabular-nums">{fmtDuration(r.talkTimeSec)}</td>
                      <td className="p-2">{r.appName || "—"}</td>
                      <td className="p-2">{r.disconnectedBy || "—"}</td>
                      <td className="p-2 whitespace-nowrap">
                        {r.callbackAt ? istTime(r.callbackAt) : "—"}
                      </td>
                      <td className="p-2">
                        {r.recordingUrl ? (
                          <a href={r.recordingUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">↗</a>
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