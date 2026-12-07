import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChevronDown, ChevronUp, Download, Info, Phone, Upload } from "lucide-react";
import { CallAnalyticsMyDashboard } from "@/components/call-analytics-my-dashboard";
import { CallAnalyticsOpenCallbacksTab } from "@/components/call-analytics-open-callbacks-tab";
import { CustomerPhoneButton, CustomerTimelineSheet } from "@/components/call-analytics-customer-timeline";
import { toast } from "sonner";
import { CallAnalyticsExotelSyncPanel, type ExotelSyncStatus } from "@/components/call-analytics-exotel-sync-panel";
import {
  CallAnalyticsCompareRecordsButton,
  CallAnalyticsCompareSheet,
} from "@/components/call-analytics-compare-panel";
import { ErrorBlock, LoadingBlock, PageHeader, SectionHeader } from "@/components/bits";
import { CallAnalyticsUploadDialog } from "@/components/call-analytics-upload-dialog";
import {
  CallAnalyticsAgentMappingsDialog,
  CallAnalyticsUnmappedMappingsBanner,
} from "@/components/call-analytics-agent-mappings-dialog";
import { CallAnalyticsMakeCallButton } from "@/components/call-analytics-make-call-dialog";
import {
  ExotelAgentPresenceDay,
  ExotelPresenceInline,
  ExotelPresenceStrip,
  presenceByPhone,
  useCallAnalyticsPresence,
} from "@/components/call-analytics-exotel-presence";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { IstDatePicker } from "@/components/ui/ist-date-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent } from "@/components/ui/tabs";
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
  callbacksDone: number;
  customerReconnected: number;
  openCallbacks: number;
  teamCallbackRate: number | null;
  avgTimeToCallbackSec: number | null;
  avgTalkTimeSec: number | null;
  repeatCallers: number;
  missedByHour?: Array<{ hour: number; missed: number }>;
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
  missedClosedByTeammate: number;
  avgTimeToCallbackSec: number | null;
  avgTalkTimeSec: number | null;
  shortCalls: number;
  shortCallsAvailable: boolean;
  longestCallSec: number | null;
  firstCallIst: string | null;
  lastCallIst: string | null;
};

type CallsOverTimePoint = {
  label: string;
  dateIst?: string;
  hour?: number;
  inboundAnswered: number;
  inboundMissed: number;
  ivrDrop: number;
  outbound: number;
  inboundAnswerRate: number | null;
};

type MissedWhenPoint = {
  hour: number;
  inboundReceived: number;
  missed: number;
  ivrDrop: number;
};

type AnalyticsCharts = {
  callsOverTime: {
    granularity: "day" | "hour";
    singleDateIst?: string;
    includeIvr: boolean;
    points: CallsOverTimePoint[];
  };
  missedWhen: {
    avgPerDay: boolean;
    dayCount: number;
    includeIvr: boolean;
    points: MissedWhenPoint[];
  };
};

const CHART_ANSWERED = "#16a34a";
const CHART_MISSED = "#dc2626";
const CHART_IVR = "#7c3aed";
const CHART_ANSWER_RATE = "#0284c7";

type ChartDrillExtra = { hour?: number; chartDate?: string; agentPhone?: string };
type ChartDrillFn = (key: string, title: string, extra?: ChartDrillExtra) => void;

function chartDrillFromBar(
  dataKey: string | undefined,
  pt: CallsOverTimePoint | MissedWhenPoint,
  onDrill: ChartDrillFn,
  agentPhone?: string,
) {
  const extra: ChartDrillExtra = { agentPhone };
  const hour = "hour" in pt && pt.hour !== undefined ? pt.hour : undefined;
  if (hour !== undefined) extra.hour = hour;
  const dateIst = "dateIst" in pt ? pt.dateIst : undefined;
  if (dateIst) extra.chartDate = dateIst;

  const titles: Record<string, string> = {
    inboundAnswered: "Inbound answered",
    inboundMissed: "Inbound missed",
    missed: "Inbound missed",
    ivrDrop: "IVR drop",
    outbound: "Outbound",
    inboundReceived: "Inbound received",
  };
  const keys: Record<string, string> = {
    inboundAnswered: "chart_inbound_answered",
    inboundMissed: "chart_inbound_missed",
    missed: "chart_inbound_missed",
    ivrDrop: "chart_ivr_drop",
    outbound: "chart_outbound",
    inboundReceived: "chart_inbound_received",
  };
  if (!dataKey || !keys[dataKey]) return;
  const when =
    hour !== undefined
      ? ` at ${hour}:00 IST`
      : dateIst
        ? ` on ${dateIst}`
        : "";
  onDrill(keys[dataKey]!, `${titles[dataKey]}${when}`, extra);
}

function CallAnalyticsCharts({
  charts,
  onDrill,
  agentPhone,
  agentName,
}: {
  charts: AnalyticsCharts | undefined;
  onDrill: ChartDrillFn;
  agentPhone?: string;
  agentName?: string;
}) {
  const [hidden, setHidden] = useState<Record<string, boolean>>({});

  const toggleSeries = (dataKey: string) => {
    setHidden((prev) => ({ ...prev, [dataKey]: !prev[dataKey] }));
  };

  if (!charts) return null;

  const { callsOverTime, missedWhen } = charts;
  const subtitle = agentName ? ` — ${agentName}` : "";

  return (
    <>
      <section className="space-y-3 rounded-lg border bg-card p-4">
        <SectionHeader
          title={`Calls over time${subtitle}`}
          className="mb-0"
        />
        <p className="text-xs text-muted-foreground">
          {callsOverTime.granularity === "day"
            ? "One bar per day in the selected range. Line = inbound answer rate (answered ÷ answered + missed)."
            : "Hourly breakdown (0–23 IST) for the selected day. Shaded 9:00–21:00."}
        </p>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={callsOverTime.points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              {callsOverTime.granularity === "hour" ? <WorkingHoursShade yAxisId="vol" /> : null}
              <XAxis
                dataKey={callsOverTime.granularity === "hour" ? "hour" : "label"}
                tickFormatter={(v) => (callsOverTime.granularity === "hour" ? `${v}:00` : String(v))}
                fontSize={11}
                type={callsOverTime.granularity === "hour" ? "number" : "category"}
                domain={callsOverTime.granularity === "hour" ? [0, 23] : undefined}
              />
              <YAxis yAxisId="vol" fontSize={11} allowDecimals={false} />
              <YAxis yAxisId="rate" orientation="right" fontSize={11} domain={[0, 100]} tickFormatter={(v) => `${v}%`} />
              <RechartsTooltip
                formatter={(value, name) => {
                  if (name === "Inbound answer rate") return [value != null ? `${value}%` : "—", name];
                  return [value, name];
                }}
              />
              <Legend
                onClick={(e) => {
                  const key = String(e.dataKey ?? "");
                  if (key) toggleSeries(key);
                }}
              />
              <Bar
                yAxisId="vol"
                dataKey="inboundAnswered"
                name="Inbound answered"
                stackId="vol"
                fill={CHART_ANSWERED}
                hide={hidden.inboundAnswered}
                className="cursor-pointer"
                onClick={(d) =>
                  chartDrillFromBar(
                    "inboundAnswered",
                    (d as { payload: CallsOverTimePoint }).payload,
                    onDrill,
                    agentPhone,
                  )
                }
              />
              <Bar
                yAxisId="vol"
                dataKey="inboundMissed"
                name="Inbound missed"
                stackId="vol"
                fill={CHART_MISSED}
                hide={hidden.inboundMissed}
                className="cursor-pointer"
                onClick={(d) =>
                  chartDrillFromBar(
                    "inboundMissed",
                    (d as { payload: CallsOverTimePoint }).payload,
                    onDrill,
                    agentPhone,
                  )
                }
              />
              {callsOverTime.includeIvr ? (
                <Bar
                  yAxisId="vol"
                  dataKey="ivrDrop"
                  name="IVR drop"
                  stackId="vol"
                  fill={CHART_IVR}
                  hide={hidden.ivrDrop}
                  className="cursor-pointer"
                  onClick={(d) =>
                    chartDrillFromBar("ivrDrop", (d as { payload: CallsOverTimePoint }).payload, onDrill, agentPhone)
                  }
                />
              ) : null}
              <Bar
                yAxisId="vol"
                dataKey="outbound"
                name="Outbound"
                stackId="vol"
                fill={CHART_OUTBOUND}
                hide={hidden.outbound}
                className="cursor-pointer"
                onClick={(d) =>
                  chartDrillFromBar("outbound", (d as { payload: CallsOverTimePoint }).payload, onDrill, agentPhone)
                }
              />
              <Line
                yAxisId="rate"
                type="monotone"
                dataKey="inboundAnswerRate"
                name="Inbound answer rate"
                stroke={CHART_ANSWER_RATE}
                strokeWidth={2}
                dot={{ r: 2 }}
                connectNulls
                hide={hidden.inboundAnswerRate}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="space-y-3 rounded-lg border bg-card p-4">
        <SectionHeader title={`When customers get missed${subtitle}`} className="mb-0" />
        <p className="text-xs text-muted-foreground">
          By hour (0–23 IST), shaded 9:00–21:00.
          {missedWhen.avgPerDay ? ` Values averaged per day over ${missedWhen.dayCount} days.` : " Totals for the selected day."}
        </p>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={missedWhen.points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <WorkingHoursShade />
              <XAxis dataKey="hour" tickFormatter={(h) => `${h}:00`} fontSize={11} domain={[0, 23]} type="number" />
              <YAxis fontSize={11} allowDecimals={missedWhen.avgPerDay} />
              <RechartsTooltip />
              <Legend
                onClick={(e) => {
                  const key = String(e.dataKey ?? "");
                  if (key) toggleSeries(key);
                }}
              />
              <Bar
                dataKey="inboundReceived"
                name={missedWhen.avgPerDay ? "Inbound received (avg/day)" : "Inbound received"}
                fill={CHART_INBOUND}
                hide={hidden.inboundReceived}
                className="cursor-pointer"
                onClick={(d) =>
                  chartDrillFromBar(
                    "inboundReceived",
                    (d as { payload: MissedWhenPoint }).payload,
                    onDrill,
                    agentPhone,
                  )
                }
              />
              <Bar
                dataKey="missed"
                name={missedWhen.avgPerDay ? "Missed (avg/day)" : "Missed"}
                fill={CHART_MISSED}
                hide={hidden.missed}
                className="cursor-pointer"
                onClick={(d) =>
                  chartDrillFromBar("missed", (d as { payload: MissedWhenPoint }).payload, onDrill, agentPhone)
                }
              />
              {missedWhen.includeIvr ? (
                <Bar
                  dataKey="ivrDrop"
                  name={missedWhen.avgPerDay ? "IVR drop (avg/day)" : "IVR drop"}
                  fill={CHART_IVR}
                  hide={hidden.ivrDrop}
                  className="cursor-pointer"
                  onClick={(d) =>
                    chartDrillFromBar("ivrDrop", (d as { payload: MissedWhenPoint }).payload, onDrill, agentPhone)
                  }
                />
              ) : null}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </>
  );
}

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

function drillRecordStatus(r: CallRecord) {
  const st = (r.status || r.outcome || "").trim();
  return st || "—";
}

const CHART_INBOUND = "#2563eb";
const CHART_OUTBOUND = "#ea580c";
const WORKING_HOURS_SHADE = "rgba(14, 165, 233, 0.12)";

function WorkingHoursShade({ yAxisId = "0" }: { yAxisId?: string | number }) {
  return <ReferenceArea x1={9} x2={21} yAxisId={yAxisId} fill={WORKING_HOURS_SHADE} strokeOpacity={0} />;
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

function MetricTrendLine({ trend }: { trend?: MetricTrend }) {
  if (trend?.pctChange == null) return null;
  const arrow = trend.pctChange > 0 ? "▲" : trend.pctChange < 0 ? "▼" : "—";
  const color =
    trend.good === true ? "text-emerald-600" : trend.good === false ? "text-destructive" : "text-muted-foreground";
  return (
    <p className={cn("mt-0.5 text-[10px] tabular-nums leading-tight", color)}>
      {arrow} {Math.abs(trend.pctChange)}% vs {trend.periodLabel}
    </p>
  );
}

function MetricCard({
  label,
  value,
  definition,
  formula,
  onDrill,
  alert,
  trend,
}: {
  label: string;
  value: string;
  definition: string;
  formula: string;
  onDrill?: () => void;
  alert?: boolean;
  trend?: MetricTrend;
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
      <MetricTrendLine trend={trend} />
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
  today: "Live today",
  this_week: "This week",
  last_week: "Last week",
  this_month: "This month",
  last_month: "Last month",
  custom: "Custom range",
};

export function CallAnalyticsPage() {
  const qc = useQueryClient();
  const { canMutate, can, readOnly, user, effective } = useAuth();
  const canUpload = canMutate("call_analytics.upload");
  const canViewTeam = can("call_analytics.view_team");
  const canSyncCalls = canViewTeam && !readOnly;
  const canViewCalls = can("call_analytics.view_team") || can("call_analytics.view_own");
  const canManageMappings = canMutate("call_analytics.manage_mappings");

  const [preset, setPreset] = useState<
    "yesterday" | "today" | "this_week" | "last_week" | "this_month" | "last_month" | "custom"
  >("today");
  const [lineFilter, setLineFilter] = useState("all");
  const [syncDetailsOpen, setSyncDetailsOpen] = useState(false);
  const [from, setFrom] = useState(() => calendarDateIst());
  const [to, setTo] = useState(() => calendarDateIst());
  const [uploadOpen, setUploadOpen] = useState(false);
  const [mainTab, setMainTab] = useState<"my_dashboard" | "team" | "agent" | "open_callbacks">("my_dashboard");
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareContext, setCompareContext] = useState<"team" | "agent">("team");
  const [callSearch, setCallSearch] = useState("");
  const [agentSearch, setAgentSearch] = useState("");
  const [selectedAgentPhone, setSelectedAgentPhone] = useState("");
  const [drill, setDrill] = useState<{ key: string; title: string; hour?: number; chartDate?: string; agentPhone?: string } | null>(null);
  const [drillNumberSearch, setDrillNumberSearch] = useState("");
  const [drillStatus, setDrillStatus] = useState("all");
  const [drillAgent, setDrillAgent] = useState("all");
  const [drillDirection, setDrillDirection] = useState("all");
  const [dialCooldownIds, setDialCooldownIds] = useState<Set<string>>(() => new Set());
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [timelinePhone, setTimelinePhone] = useState<string | null>(null);
  const [mappingsOpen, setMappingsOpen] = useState(false);
  const [mappingsPhoneFilter, setMappingsPhoneFilter] = useState<string | null>(null);

  const openCustomerTimeline = (phone: string) => {
    setTimelinePhone(phone);
    setTimelineOpen(true);
  };

  const openAgentMappings = (phone?: string | null) => {
    setMappingsPhoneFilter(phone ?? null);
    setMappingsOpen(true);
  };

  const startQaReviewFromCall = (exotelId: string, hubAgentId: string | null | undefined, agentPhone: string | null | undefined) => {
    if (!hubAgentId) {
      if (agentPhone && canManageMappings) {
        openAgentMappings(agentPhone);
        return;
      }
      toast.error("Call has no mapped agent.");
      return;
    }
    void api(`/api/call-analytics/records/${encodeURIComponent(exotelId)}/qa-review`, { method: "POST" }).then(
      () => toast.success("QA review created from call"),
      (e) => toast.error(e instanceof Error ? e.message : "Review failed"),
    );
  };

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
      const weekStart = currentWeekStart();
      const today = calendarDateIst();
      setFrom(weekStart);
      setTo(today < weekStart ? weekStart : today);
      return;
    }
    if (p === "last_week") {
      const w = lastCompletedWeekStart();
      setFrom(w);
      setTo(addDays(w, 6));
      return;
    }
    if (p === "this_month") {
      const monthStart = `${monthKey()}-01`;
      const today = calendarDateIst();
      setFrom(monthStart);
      setTo(today < monthStart ? monthStart : today);
      return;
    }
    if (p === "last_month") {
      const r = lastMonthRange();
      setFrom(r.from);
      setTo(r.to);
    }
  }

  const queryRange = useMemo(() => (from <= to ? { from, to } : { from: to, to: from }), [from, to]);

  const mappedPhoneQ = useQuery({
    queryKey: ["call-analytics-mapped-phone"],
    queryFn: () =>
      api<{
        agentPhone: string | null;
        phone: string | null;
        canClickToCall: boolean;
        callerIds?: string[];
        defaultCallerId?: string | null;
        exotelDeviceOn?: boolean | null;
      }>("/api/call-analytics/me/mapped-phone").then((d) => ({
        ...d,
        phone: d.agentPhone ?? d.phone ?? null,
      })),
    staleTime: STALE.operational,
  });

  const mappedPhone = mappedPhoneQ.data?.phone ?? null;

  const metricsQs = useMemo(() => {
    const p = new URLSearchParams({ from: queryRange.from, to: queryRange.to, preset });
    if (lineFilter && lineFilter !== "all") p.set("line", lineFilter);
    const chartPhone =
      mainTab === "agent" && selectedAgentPhone
        ? selectedAgentPhone
        : mainTab === "my_dashboard" && mappedPhone
          ? mappedPhone
          : null;
    if (chartPhone) p.set("chartAgentPhone", chartPhone);
    return p.toString();
  }, [lineFilter, mainTab, mappedPhone, preset, queryRange.from, queryRange.to, selectedAgentPhone]);

  const metricsNeedsMappedPhone = mainTab === "my_dashboard";
  const metricsQ = useQuery({
    queryKey: ["call-analytics-metrics", metricsQs],
    queryFn: () =>
      api<{
        team: TeamMetrics;
        charts: AnalyticsCharts;
        agents: AgentMetrics[];
        lines: string[];
        sync: { lastSuccessAt: string | null; consecutiveFailures: number; lastError: string | null };
      }>(`/api/call-analytics/metrics?${metricsQs}`),
    staleTime: STALE.operational,
    placeholderData: keepPreviousData,
    enabled: mainTab !== "open_callbacks" && (!metricsNeedsMappedPhone || Boolean(mappedPhone)),
  });

  const callSearchTrim = callSearch.trim();

  useEffect(() => {
    if (mainTab === "my_dashboard" || mainTab === "open_callbacks") return;
    const digits = callSearchTrim.replace(/\D/g, "");
    if (digits.length >= 10) {
      setTimelinePhone(callSearchTrim);
      setTimelineOpen(true);
    }
  }, [callSearchTrim, mainTab]);
  const callsSearchQ = useQuery({
    queryKey: ["call-analytics-calls-search", queryRange.from, queryRange.to, callSearchTrim],
    queryFn: () =>
      api<{ total: number; items: CallRecord[] }>(
        `/api/call-analytics/calls?from=${queryRange.from}&to=${queryRange.to}&search=${encodeURIComponent(callSearchTrim)}&limit=50`,
      ),
    enabled: callSearchTrim.length >= 3,
    staleTime: STALE.operational,
  });

  const team = metricsQ.data?.team;
  const charts = metricsQ.data?.charts;
  const agents = metricsQ.data?.agents ?? [];
  const lines = metricsQ.data?.lines ?? [];
  const syncInfo = metricsQ.data?.sync;

  const metricsInitialLoading =
    mainTab !== "my_dashboard" && (metricsQ.isLoading || (metricsQ.isFetching && !metricsQ.data));

  const myDashboardAgent = useMemo(() => {
    if (!mappedPhone) return null;
    return agents.find((a) => a.agentPhone === mappedPhone) ?? null;
  }, [agents, mappedPhone]);

  const myDashboardMetricsLoading =
    mainTab === "my_dashboard" &&
    Boolean(mappedPhone) &&
    (metricsQ.isLoading || (metricsQ.isFetching && !metricsQ.data));

  const exotelSyncQ = useQuery({
    queryKey: ["call-analytics-sync-status"],
    queryFn: () => api<ExotelSyncStatus>("/api/call-analytics/sync/status"),
    enabled: true,
    staleTime: STALE.operational,
  });

  const dialMutation = useMutation({
    mutationFn: (exotelId: string) =>
      api<{ connectSid: string }>(`/api/call-analytics/calls/${encodeURIComponent(exotelId)}/dial`, {
        method: "POST",
      }),
    onSuccess: (_data, exotelId) => {
      toast.success("Your phone will ring now, pick up to connect");
      setDialCooldownIds((prev) => new Set(prev).add(exotelId));
      window.setTimeout(() => {
        setDialCooldownIds((prev) => {
          const next = new Set(prev);
          next.delete(exotelId);
          return next;
        });
      }, 60_000);
      void qc.invalidateQueries({ queryKey: ["call-analytics-open-callbacks"] });
      void qc.invalidateQueries({ queryKey: ["call-analytics-my-day"] });
      void qc.invalidateQueries({ queryKey: ["call-analytics-supervisor-open"] });
      void qc.invalidateQueries({ queryKey: ["call-analytics-drill"] });
      void qc.invalidateQueries({ queryKey: ["call-analytics-my-logs"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not start call"),
  });

  const dialBlockedReason =
    !mappedPhoneQ.data?.phone
      ? "Ask an admin to map your Exotel number"
      : !mappedPhoneQ.data?.canClickToCall
        ? "Exotel click-to-call is not configured"
        : readOnly
          ? "View-only mode"
          : null;

  const startDial = (exotelId: string | undefined) => {
    if (!exotelId || !mappedPhoneQ.data?.canClickToCall || readOnly) return;
    if (dialCooldownIds.has(exotelId) || dialMutation.isPending) return;
    if (mappedPhoneQ.data?.exotelDeviceOn === false) {
      const ok = window.confirm(
        "Your Exotel device is OFF — turn it on in Exotel to receive the call. Connect anyway?",
      );
      if (!ok) return;
    }
    dialMutation.mutate(exotelId);
  };

  const presenceEnabled = Boolean(canViewCalls);
  const presenceQ = useCallAnalyticsPresence({ enabled: presenceEnabled });
  const presenceAgentQ = useCallAnalyticsPresence({
    enabled: presenceEnabled && mainTab === "agent" && Boolean(selectedAgentPhone),
    agentPhone: selectedAgentPhone,
  });
  const presencePhoneMap = useMemo(
    () => presenceByPhone(presenceQ.data?.agents),
    [presenceQ.data?.agents],
  );
  const myPresence = useMemo(() => {
    const phone = mappedPhoneQ.data?.phone ?? mappedPhone;
    if (!phone) return null;
    return presencePhoneMap.get(phone.replace(/\D/g, "").slice(-10)) ?? null;
  }, [mappedPhone, mappedPhoneQ.data?.phone, presencePhoneMap]);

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

  const drillQs = useMemo(() => {
    if (!drill) return "";
    const p = new URLSearchParams({ from: queryRange.from, to: queryRange.to });
    if (drill.agentPhone) p.set("agentPhone", drill.agentPhone);
    if (drill.hour !== undefined) p.set("hour", String(drill.hour));
    if (drill.chartDate) p.set("chartDate", drill.chartDate);
    if (lineFilter && lineFilter !== "all") p.set("line", lineFilter);
    return p.toString();
  }, [drill, lineFilter, queryRange.from, queryRange.to]);

  const drillQ = useQuery({
    queryKey: ["call-analytics-drill", drill?.key, drillQs],
    queryFn: () => api<{ total: number; items: CallRecord[] }>(`/api/call-analytics/metrics/${drill!.key}/records?${drillQs}`),
    enabled: Boolean(drill),
    staleTime: STALE.operational,
  });

  const drillItems = drillQ.data?.items ?? [];

  useEffect(() => {
    setDrillNumberSearch("");
    setDrillStatus("all");
    setDrillAgent("all");
    setDrillDirection("all");
  }, [drill?.key, drill?.chartDate, drill?.hour, drill?.title]);

  const drillFilterOptions = useMemo(() => {
    const statuses = new Set<string>();
    const agents = new Map<string, string>();
    const directions = new Set<string>();
    for (const r of drillItems) {
      statuses.add(drillRecordStatus(r));
      if (r.agentPhone) agents.set(r.agentPhone, r.agentName?.trim() || r.agentPhone);
      directions.add(r.direction.toLowerCase());
    }
    return {
      statuses: [...statuses].sort((a, b) => a.localeCompare(b)),
      agents: [...agents.entries()].sort((a, b) => a[1].localeCompare(b[1])),
      directions: [...directions].sort(),
    };
  }, [drillItems]);

  const filteredDrillItems = useMemo(() => {
    const q = drillNumberSearch.replace(/\D/g, "");
    return drillItems.filter((r) => {
      if (drillDirection !== "all" && r.direction.toLowerCase() !== drillDirection) return false;
      if (drillAgent !== "all" && r.agentPhone !== drillAgent) return false;
      if (drillStatus !== "all" && drillRecordStatus(r) !== drillStatus) return false;
      if (q) {
        const cust = r.customerPhone.replace(/\D/g, "");
        const ag = (r.agentPhone ?? "").replace(/\D/g, "");
        if (!cust.includes(q) && !ag.includes(q)) return false;
      }
      return true;
    });
  }, [drillAgent, drillDirection, drillItems, drillNumberSearch, drillStatus]);

  const drillFiltersActive =
    drillNumberSearch.trim().length > 0 ||
    drillStatus !== "all" ||
    drillAgent !== "all" ||
    drillDirection !== "all";

  const openDrill = (key: string, title: string, extra?: Partial<typeof drill>) =>
    setDrill({ key, title, ...extra });

  const dateRangeLabel = from === to ? from : `${from} → ${to}`;

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader title="Call Analytics" className="mb-0" />
        {canViewCalls || canManageMappings ? (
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
            {mappedPhoneQ.data?.canClickToCall && !readOnly ? (
              <CallAnalyticsMakeCallButton dialBlockedReason={dialBlockedReason} />
            ) : null}
            {canManageMappings ? (
              <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => openAgentMappings()}>
                Exotel mappings
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      {canManageMappings ? (
        <CallAnalyticsUnmappedMappingsBanner onOpenMappings={() => openAgentMappings()} />
      ) : null}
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
      </p>

      <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
        {mainTab === "open_callbacks" ? (
          <p className="text-sm text-muted-foreground md:flex-1">
            Open callbacks are live team-wide — not tied to the date range below.
          </p>
        ) : mainTab === "my_dashboard" ? (
          <p className="text-sm text-muted-foreground md:flex-1">Date range filters your call log list on My Dashboard.</p>
        ) : (
          <Input
            className="min-w-0 bg-card md:min-w-[12rem] md:flex-1"
            placeholder="Search customer phone, agent name, or number"
            value={callSearch}
            onChange={(e) => setCallSearch(e.target.value)}
            aria-label="Search calls"
          />
        )}
        {mainTab !== "open_callbacks" ? (
          <>
        <Select value={preset} onValueChange={(v) => applyPreset(v as typeof preset)}>
          <SelectTrigger className="h-9 w-full bg-card md:w-[10.5rem]">
            <SelectValue>{PRESET_LABELS[preset]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="yesterday">Yesterday</SelectItem>
            <SelectItem value="today">Live today</SelectItem>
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
            {mainTab !== "my_dashboard" && lines.length > 0 ? (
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

      {callSearchTrim.length >= 3 ? (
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
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {callsSearchQ.data.items.map((r) => (
                      <tr key={r.id} className="border-b border-border/40">
                        <td className="px-3 py-2 whitespace-nowrap tabular-nums text-xs">
                          {new Date(r.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                        </td>
                        <td className="px-3 py-2">{r.agentName ?? "—"}</td>
                        <td className="px-3 py-2">
                          <CustomerPhoneButton phone={r.customerPhone} onOpenTimeline={openCustomerTimeline} />
                        </td>
                        <td className="px-3 py-2 capitalize">{r.direction}</td>
                        <td className="px-3 py-2">{r.status || r.outcome}</td>
                        <td className="px-3 py-2">
                          {mappedPhoneQ.data?.canClickToCall && r.exotelId && !readOnly ? (
                            <Button type="button" size="sm" variant="outline" className="h-7 gap-1" onClick={() => startDial(r.exotelId)}>
                              <Phone className="size-3" /> Call
                            </Button>
                          ) : null}
                        </td>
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

      <Tabs
        value={mainTab}
        onValueChange={(v) => setMainTab(v as "my_dashboard" | "team" | "agent" | "open_callbacks")}
        className="gap-4"
      >
        <nav className="flex flex-wrap gap-1.5 border-b border-border pb-2" aria-label="Call analytics view">
          {(
            [
              { id: "my_dashboard" as const, label: "My Dashboard" },
              { id: "team" as const, label: "Team" },
              { id: "agent" as const, label: "Agent" },
              { id: "open_callbacks" as const, label: "Open Callbacks" },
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

        {metricsQ.isFetching && metricsQ.data ? (
          <p className="text-xs font-medium text-muted-foreground motion-safe:animate-pulse">Updating metrics…</p>
        ) : null}
        {metricsInitialLoading ? <LoadingBlock label="Loading call analytics…" /> : null}
        {metricsQ.isError ? <ErrorBlock message={(metricsQ.error as Error).message} /> : null}

        <TabsContent value="team" className="mt-4 space-y-4">
      {!metricsInitialLoading && team ? (
        <>
          {presenceQ.data?.agents.length ? (
            <ExotelPresenceStrip agents={presenceQ.data.agents} asOf={presenceQ.data.asOf} />
          ) : null}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SectionHeader title="Team metrics" className="mb-0" />
              <CallAnalyticsCompareRecordsButton
                onClick={() => {
                  setCompareContext("team");
                  setCompareOpen(true);
                }}
              />
            </div>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
              <MetricCard label="Total calls" value={formatNumber(team.totalCalls, 0)} trend={team.trends?.totalCalls} definition="All inbound and outbound legs in the date range." formula="count(inbound) + count(outbound)" onDrill={() => openDrill("team_total_calls", "Total calls")} />
              <MetricCard label="Inbound calls" value={formatNumber(team.totalInbound, 0)} trend={team.trends?.totalInbound} definition="All inbound legs in the date range." formula="count(inbound)" onDrill={() => openDrill("team_total_inbound", "Inbound calls")} />
              <MetricCard label="Inbound calls ans" value={formatNumber(team.inboundConnected, 0)} trend={team.trends?.inboundConnected} definition="Inbound calls answered with a connected conversation." formula="count(inbound connected)" onDrill={() => openDrill("team_inbound_connected", "Inbound answered")} />
              <MetricCard label="Outbound calls" value={formatNumber(team.totalOutbound, 0)} trend={team.trends?.totalOutbound} definition="All outbound legs in the date range." formula="count(outbound)" onDrill={() => openDrill("team_total_outbound", "Outbound calls")} />
              <MetricCard
                label="IVR drops"
                value={formatNumber(team.ivrAbandoned + team.ivrCallbacks, 0)}
                trend={team.trends?.ivrDrops ?? team.trends?.ivrCallbacks}
                definition="Inbound IVR hang-ups in this date range. Longer in-hours rings (≥5s) are queued for callback (also in Open callbacks until closed); shorter drops count here only."
                formula="count(ivr_abandoned) + count(ivr_callback)"
                onDrill={() =>
                  openDrill(
                    team.ivrCallbacks > 0 ? "team_ivr_callbacks" : "team_ivr_abandoned",
                    team.ivrCallbacks > 0 ? "IVR drops (queued)" : "IVR drops (short)",
                  )
                }
              />
              <MetricCard label="Missed calls" value={formatNumber(team.missed, 0)} trend={team.trends?.missed} definition="Inbound missed-call rows attributed to an agent." formula="count(missed-call)" onDrill={() => openDrill("team_missed", "Missed calls")} />
              <MetricCard label="Open callbacks" value={formatNumber(team.openCallbacks, 0)} trend={team.trends?.openCallbacks} definition="Missed, after-hours, and IVR-drop items not yet closed." formula="teamCallback=false (IVR: one per customer/day)" onDrill={() => openDrill("team_open_callbacks", "Open callbacks")} alert={team.openCallbacks > 0} />
              <MetricCard
                label="Callbacks done"
                value={formatNumber(team.callbacksDone, 0)}
                trend={team.trends?.callbacksDone}
                definition="Queue items closed by outbound callback. Excludes cases where the customer called back and connected."
                formula="teamCallback AND outbound closure"
                onDrill={() => openDrill("team_callbacks_done", "Callbacks done")}
              />
              <MetricCard
                label="Resolved by customer call-back"
                value={formatNumber(team.customerReconnected ?? 0, 0)}
                trend={team.trends?.customerReconnected}
                definition="Open queue items closed when the customer called back inbound (≥20s talk) to a mapped agent."
                formula="closure=customer_reconnected"
                onDrill={() => openDrill("team_customer_reconnected", "Resolved by customer call-back")}
              />
              <MetricCard label="Inbound answer rate" value={fmtRate(team.inboundAnswerRate)} trend={team.trends?.inboundAnswerRate} definition="Answered inbound vs agent missed inbound." formula="answered inbound / (answered + missed)" />
              <MetricCard label="Outbound answer rate" value={fmtRate(team.outboundConnectRate)} trend={team.trends?.outboundConnectRate} definition="Outbound calls that connected with conversation." formula="connected outbound / outbound" onDrill={() => openDrill("team_outbound_connected", "Outbound connected")} />
              <MetricCard label="Avg time to callback" value={team.avgTimeToCallbackSec != null ? fmtDuration(team.avgTimeToCallbackSec) : "—"} trend={team.trends?.avgTimeToCallbackSec} definition="Average time from queue item to closing outbound. Excludes customer call-back closures." formula="avg(timeToCallbackSec), outbound closure only" />
              <MetricCard label="Avg talk time" value={team.avgTalkTimeSec != null ? fmtDuration(team.avgTalkTimeSec) : "—"} trend={team.trends?.avgTalkTimeSec} definition="Average conversation length on connected calls only." formula="sum(talk) / count(connected)" onDrill={() => openDrill("team_avg_talk_time", "Connected calls")} />
            </div>
          </section>

          <CallAnalyticsCharts charts={charts} onDrill={openDrill} />
        </>
      ) : !metricsInitialLoading ? (
        <p className="text-sm text-muted-foreground">No team metrics for this range.</p>
      ) : null}
        </TabsContent>

        <TabsContent value="agent" className="mt-4 space-y-4">
          {!metricsInitialLoading ? (
            <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Employee metrics</h4>
            <CallAnalyticsCompareRecordsButton
              onClick={() => {
                setCompareContext("agent");
                setCompareOpen(true);
              }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              placeholder="Search agent name or number…"
              value={agentSearch}
              onChange={(e) => setAgentSearch(e.target.value)}
              className="h-9 w-full max-w-xs bg-card"
              aria-label="Search agents"
            />
            {filteredAgents.length > 1 ? (
              <Select value={selectedAgentPhone} onValueChange={setSelectedAgentPhone}>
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

          {filteredAgents.length > 0 ? (
            <div className="overflow-auto rounded-lg border bg-card">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                    <th className="px-3 py-2">Agent</th>
                    <th className="px-3 py-2">Presence</th>
                    <th className="px-3 py-2">Total</th>
                    <th className="px-3 py-2">Inb recv</th>
                    <th className="px-3 py-2">Inb ans</th>
                    <th className="px-3 py-2">Outbound</th>
                    <th className="px-3 py-2">Inb ans %</th>
                    <th className="px-3 py-2">Out ans %</th>
                    <th className="px-3 py-2">Open CB</th>
                    <th className="px-3 py-2">CB done</th>
                    <th className="px-3 py-2">Avg CB</th>
                    <th className="px-3 py-2">Teammate</th>
                    <th className="px-3 py-2">Avg talk</th>
                    <th className="px-3 py-2">Short</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAgents.map((a) => (
                    <tr
                      key={a.agentPhone}
                      className={cn(
                        "border-b border-border/40 cursor-pointer hover:bg-muted/30",
                        a.agentPhone === selectedAgentPhone && "bg-primary/5",
                      )}
                      onClick={() => setSelectedAgentPhone(a.agentPhone)}
                    >
                      <td className="px-3 py-2">
                        <div className="font-medium">{a.agentName}</div>
                        <div className="font-mono text-[10px] text-muted-foreground">{a.agentPhone}</div>
                      </td>
                      <td className="px-3 py-2 text-xs">
                        <ExotelPresenceInline
                          agent={presencePhoneMap.get(a.agentPhone.replace(/\D/g, "").slice(-10))}
                          compact
                        />
                      </td>
                      <td className="px-3 py-2 tabular-nums">{formatNumber(a.totalCalls, 0)}</td>
                      <td className="px-3 py-2 tabular-nums">{formatNumber(a.callsReceived, 0)}</td>
                      <td className="px-3 py-2 tabular-nums">{formatNumber(a.callsAnswered, 0)}</td>
                      <td className="px-3 py-2 tabular-nums">{formatNumber(a.outbound, 0)}</td>
                      <td className="px-3 py-2 tabular-nums">{fmtRate(a.inboundAnswerRate)}</td>
                      <td className="px-3 py-2 tabular-nums">{fmtRate(a.outboundConnectRate)}</td>
                      <td className="px-3 py-2 tabular-nums">{formatNumber(a.openCallbacks, 0)}</td>
                      <td className="px-3 py-2 tabular-nums">{formatNumber(a.callbacksByAgent, 0)}</td>
                      <td className="px-3 py-2 tabular-nums text-xs">{a.avgTimeToCallbackSec != null ? fmtDuration(a.avgTimeToCallbackSec) : "—"}</td>
                      <td className="px-3 py-2 tabular-nums">{formatNumber(a.missedClosedByTeammate, 0)}</td>
                      <td className="px-3 py-2 tabular-nums text-xs">{a.avgTalkTimeSec != null ? fmtDuration(a.avgTalkTimeSec) : "—"}</td>
                      <td className="px-3 py-2 tabular-nums text-xs">
                        {a.shortCallsAvailable ? formatNumber(a.shortCalls, 0) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {!selectedAgent ? (
            <p className="text-sm text-muted-foreground">
              No agents found. Check agent phone mappings, widen the date range, or upload CDR for this period.
            </p>
          ) : (
            <div className="space-y-4">
              <article className="space-y-3 rounded-lg border bg-muted/20 p-4">
                <h3 className="text-lg font-semibold tracking-tight">{selectedAgent.agentName}</h3>
                <p className="font-mono text-xs text-muted-foreground">{selectedAgent.agentPhone}</p>
                <ExotelPresenceInline
                  agent={presencePhoneMap.get(selectedAgent.agentPhone.replace(/\D/g, "").slice(-10))}
                />
                <ExotelAgentPresenceDay
                  daily={presenceAgentQ.data?.daily}
                  asOf={presenceAgentQ.data?.asOf ?? presenceQ.data?.asOf ?? new Date().toISOString()}
                />
                <p className="text-xs text-muted-foreground">
                  First {selectedAgent.firstCallIst ?? "—"} · Last {selectedAgent.lastCallIst ?? "—"} · Longest{" "}
                  {selectedAgent.longestCallSec != null ? fmtDuration(selectedAgent.longestCallSec) : "—"}
                </p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  <MetricCard label="Total calls" value={formatNumber(selectedAgent.totalCalls, 0)} trend={selectedAgent.trends?.totalCalls} definition="All legs attributed to this agent." formula="count(agent legs)" onDrill={() => openDrill("agent_total_calls", "Total calls", { agentPhone: selectedAgent.agentPhone })} />
                  <MetricCard label="Inbound received" value={formatNumber(selectedAgent.callsReceived, 0)} trend={selectedAgent.trends?.callsReceived} definition="Inbound routed to agent (answered + missed)." formula="count(inbound to agent)" onDrill={() => openDrill("agent_calls_received", "Inbound received", { agentPhone: selectedAgent.agentPhone })} />
                  <MetricCard label="Inbound answered" value={formatNumber(selectedAgent.callsAnswered, 0)} trend={selectedAgent.trends?.callsAnswered} definition="Connected inbound for the agent." formula="count(inbound connected)" onDrill={() => openDrill("agent_calls_answered", "Inbound answered", { agentPhone: selectedAgent.agentPhone })} />
                  <MetricCard label="Outbound calls" value={formatNumber(selectedAgent.outbound, 0)} trend={selectedAgent.trends?.outbound} definition="Outbound placed by the agent." formula="count(outbound)" onDrill={() => openDrill("agent_outbound", "Outbound calls", { agentPhone: selectedAgent.agentPhone })} />
                  <MetricCard label="Missed calls" value={formatNumber(selectedAgent.missed, 0)} trend={selectedAgent.trends?.missed} definition="Inbound missed-call rows for this agent." formula="count(inbound missed-call for agent)" onDrill={() => openDrill("agent_missed", "Missed calls", { agentPhone: selectedAgent.agentPhone })} />
                  <MetricCard label="Open callbacks" value={formatNumber(selectedAgent.openCallbacks, 0)} trend={selectedAgent.trends?.openCallbacks} definition="Agent's missed calls still open." formula="missed AND teamCallback=false" onDrill={() => openDrill("agent_open_callbacks", "Open callbacks", { agentPhone: selectedAgent.agentPhone })} alert={selectedAgent.openCallbacks > 0} />
                  <MetricCard label="Callbacks done" value={formatNumber(selectedAgent.callbacksByAgent, 0)} trend={selectedAgent.trends?.callbacksByAgent} definition="Misses where this agent earned callback credit via outbound dial-back. Excludes customer call-back resolutions." formula="agentCallback AND outbound closure" onDrill={() => openDrill("agent_callbacks_by_agent", "Callbacks done", { agentPhone: selectedAgent.agentPhone })} />
                  <MetricCard label="Inbound answer rate" value={fmtRate(selectedAgent.inboundAnswerRate)} trend={selectedAgent.trends?.inboundAnswerRate} definition="Answered vs received inbound." formula="answered / received" />
                  <MetricCard label="Outbound answer rate" value={fmtRate(selectedAgent.outboundConnectRate)} trend={selectedAgent.trends?.outboundConnectRate} definition="Outbound that connected." formula="connected outbound / outbound" onDrill={() => openDrill("agent_outbound_connected", "Outbound connected", { agentPhone: selectedAgent.agentPhone })} />
                  <MetricCard label="Missed closed by teammate" value={formatNumber(selectedAgent.missedClosedByTeammate, 0)} trend={selectedAgent.trends?.missedClosedByTeammate} definition="Your miss closed by another agent's outbound callback (not customer call-back)." formula="teamCallback AND outbound AND NOT agentCallback" onDrill={() => openDrill("agent_missed_closed_by_teammate", "Closed by teammate", { agentPhone: selectedAgent.agentPhone })} />
                  <MetricCard label="Avg time to callback" value={selectedAgent.avgTimeToCallbackSec != null ? fmtDuration(selectedAgent.avgTimeToCallbackSec) : "—"} trend={selectedAgent.trends?.avgTimeToCallbackSec} definition="Average time from miss to this agent's closing outbound. Excludes customer call-back closures." formula="avg(timeToCallbackSec), outbound only" />
                  <MetricCard label="Avg talk time" value={selectedAgent.avgTalkTimeSec != null ? fmtDuration(selectedAgent.avgTalkTimeSec) : "—"} trend={selectedAgent.trends?.avgTalkTimeSec} definition="Average on connected calls." formula="sum(talk)/connected" onDrill={() => openDrill("agent_avg_talk_time", "Connected calls", { agentPhone: selectedAgent.agentPhone })} />
                  <MetricCard
                    label="Short calls"
                    value={selectedAgent.shortCallsAvailable ? formatNumber(selectedAgent.shortCalls, 0) : "Available after CSV upload"}
                    trend={selectedAgent.shortCallsAvailable ? selectedAgent.trends?.shortCalls : undefined}
                    definition="Inbound connected under 30s where agent hung up (DisconnectedBy=Callee)."
                    formula="requires CSV DisconnectedBy"
                    onDrill={selectedAgent.shortCallsAvailable ? () => openDrill("agent_short_calls", "Short calls", { agentPhone: selectedAgent.agentPhone }) : undefined}
                  />
                </div>
              </article>

              <CallAnalyticsCharts
                charts={charts}
                onDrill={openDrill}
                agentPhone={selectedAgent.agentPhone}
                agentName={selectedAgent.agentName}
              />
            </div>
          )}
            </>
          ) : (
            <LoadingBlock label="Loading call analytics…" />
          )}
        </TabsContent>

        <TabsContent value="my_dashboard" className="mt-4">
          <CallAnalyticsMyDashboard
            from={queryRange.from}
            to={queryRange.to}
            rangeLabel={dateRangeLabel}
            hubUserName={effective?.name ?? user?.name}
            myAgent={myDashboardAgent}
            myAgentMetricsLoading={myDashboardMetricsLoading}
            exotelPresence={myPresence}
            presenceAsOf={presenceQ.data?.asOf}
            onDial={startDial}
            canDial={Boolean(mappedPhoneQ.data?.canClickToCall) && !readOnly}
            dialBlockedReason={dialBlockedReason}
            dialCooldownExotelIds={dialCooldownIds}
            onOpenCustomerTimeline={openCustomerTimeline}
            onDrill={openDrill}
          />
        </TabsContent>

        <TabsContent value="open_callbacks" className="mt-4">
          {canViewCalls ? (
            <CallAnalyticsOpenCallbacksTab
              onDial={startDial}
              canDial={Boolean(mappedPhoneQ.data?.canClickToCall) && !readOnly}
              dialBlockedReason={dialBlockedReason}
              dialCooldownExotelIds={dialCooldownIds}
              onOpenCustomerTimeline={openCustomerTimeline}
            />
          ) : (
            <p className="text-sm text-muted-foreground">You do not have access to call analytics callbacks.</p>
          )}
        </TabsContent>

      </Tabs>

      <CallAnalyticsCompareSheet
        open={compareOpen}
        onOpenChange={setCompareOpen}
        context={compareContext}
        initialAgentPhone={selectedAgentPhone || undefined}
      />

      {canUpload ? <CallAnalyticsUploadDialog open={uploadOpen} onOpenChange={setUploadOpen} /> : null}

      <Dialog open={Boolean(drill)} onOpenChange={(o) => !o && setDrill(null)}>
        <DialogContent className="flex max-h-[min(90vh,52rem)] w-[min(96vw,80rem)] max-w-[80rem] flex-col overflow-hidden sm:max-w-[80rem]">
          <DialogHeader className="flex flex-row items-center justify-between pr-8">
            <DialogTitle>{drill?.title}</DialogTitle>
            {filteredDrillItems.length ? (
              <Button size="sm" variant="outline" className="gap-1" onClick={() => {
                const rows = filteredDrillItems;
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
          {drillQ.data ? (
            <p className="text-xs text-muted-foreground">
              {drillFiltersActive
                ? `Showing ${filteredDrillItems.length} of ${drillQ.data.total} records`
                : `${drillQ.data.total} records`}
            </p>
          ) : null}
          {drillQ.data?.items.length ? (
            <div className="flex flex-wrap items-end gap-2 border-b border-border/60 pb-3">
              <div className="min-w-[10rem] flex-1">
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Search number
                </label>
                <Input
                  value={drillNumberSearch}
                  onChange={(e) => setDrillNumberSearch(e.target.value)}
                  placeholder="Customer or agent phone…"
                  className="h-9 bg-card"
                  aria-label="Search phone in drill list"
                />
              </div>
              <div className="w-full min-w-[8rem] sm:w-auto">
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Status
                </label>
                <Select value={drillStatus} onValueChange={setDrillStatus}>
                  <SelectTrigger className="h-9 w-full min-w-[9rem] bg-card">
                    <SelectValue placeholder="All statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    {drillFilterOptions.statuses.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="w-full min-w-[8rem] sm:w-auto">
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Agent
                </label>
                <Select value={drillAgent} onValueChange={setDrillAgent}>
                  <SelectTrigger className="h-9 w-full min-w-[10rem] bg-card">
                    <SelectValue placeholder="All agents" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All agents</SelectItem>
                    {drillFilterOptions.agents.map(([phone, name]) => (
                      <SelectItem key={phone} value={phone}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="w-full min-w-[8rem] sm:w-auto">
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Direction
                </label>
                <Select value={drillDirection} onValueChange={setDrillDirection}>
                  <SelectTrigger className="h-9 w-full min-w-[9rem] bg-card">
                    <SelectValue placeholder="All directions" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All directions</SelectItem>
                    {drillFilterOptions.directions.map((d) => (
                      <SelectItem key={d} value={d} className="capitalize">
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {drillFiltersActive ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-9"
                  onClick={() => {
                    setDrillNumberSearch("");
                    setDrillStatus("all");
                    setDrillAgent("all");
                    setDrillDirection("all");
                  }}
                >
                  Clear filters
                </Button>
              ) : null}
            </div>
          ) : null}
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
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDrillItems.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-3 py-8 text-center text-sm text-muted-foreground">
                        No records match these filters.
                      </td>
                    </tr>
                  ) : null}
                  {filteredDrillItems.map((r) => (
                    <tr key={r.id} className="border-b border-border/40">
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                        {new Date(r.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                      </td>
                      <td className="px-3 py-2">{r.agentName ?? "—"}</td>
                      <td className="px-3 py-2">
                        <CustomerPhoneButton phone={r.customerPhone} onOpenTimeline={openCustomerTimeline} />
                      </td>
                      <td className="px-3 py-2 capitalize">{r.direction}</td>
                      <td className="px-3 py-2">{drillRecordStatus(r)}</td>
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
                        {r.exotelId ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 gap-1"
                            disabled={
                              !mappedPhoneQ.data?.canClickToCall ||
                              readOnly ||
                              dialCooldownIds.has(r.exotelId) ||
                              dialMutation.isPending
                            }
                            title={
                              dialCooldownIds.has(r.exotelId)
                                ? "Wait 60s before calling this item again"
                                : dialBlockedReason ?? undefined
                            }
                            onClick={() => startDial(r.exotelId)}
                          >
                            <Phone className="size-3" /> Call
                          </Button>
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

      <CustomerTimelineSheet
        open={timelineOpen}
        onOpenChange={setTimelineOpen}
        phone={timelinePhone}
        exotelPresenceByPhone={presencePhoneMap}
        canDial={Boolean(mappedPhoneQ.data?.canClickToCall) && !readOnly}
        dialBlockedReason={dialBlockedReason}
        onDial={startDial}
        canMapAgentPhones={canManageMappings}
        onMapAgentPhone={(agentPhone) => openAgentMappings(agentPhone)}
        onReview={(call) => startQaReviewFromCall(call.exotelId, call.hubAgentId, call.agentPhone)}
      />

      {canManageMappings ? (
        <CallAnalyticsAgentMappingsDialog
          open={mappingsOpen}
          onOpenChange={setMappingsOpen}
          filterPhone={mappingsPhoneFilter}
        />
      ) : null}
    </div>
  );
}