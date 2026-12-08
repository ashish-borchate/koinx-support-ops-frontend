import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CallAnalyticsCharts, type AnalyticsCharts } from "@/components/call-analytics-charts";
import { ChevronDown, ChevronRight, ChevronUp, Download, Info, Phone, Upload } from "lucide-react";
import { CallAnalyticsMyDashboard } from "@/components/call-analytics-my-dashboard";
import { CallAnalyticsOpenCallbacksTab } from "@/components/call-analytics-open-callbacks-tab";
import { CustomerPhoneButton, CustomerTimelineSheet } from "@/components/call-analytics-customer-timeline";
import { CallRecordingListen } from "@/components/call-recording-listen";
import { toast } from "sonner";
import { CallAnalyticsExotelSyncPanel, type ExotelSyncStatus } from "@/components/call-analytics-exotel-sync-panel";
import {
  CallAnalyticsCompareRecordsButton,
  CallAnalyticsCompareSheet,
} from "@/components/call-analytics-compare-panel";
import { DataRefreshBanner, DataRefreshShell, ErrorBlock, LoadingBlock, PageHeader, SectionHeader } from "@/components/bits";
import { CallAnalyticsUploadDialog } from "@/components/call-analytics-upload-dialog";
import {
  CallAnalyticsAgentMappingsDialog,
  CallAnalyticsUnmappedMappingsBanner,
} from "@/components/call-analytics-agent-mappings-dialog";
import { ExotelPresenceInline, presenceByPhone, useCallAnalyticsPresence } from "@/components/call-analytics-exotel-presence";
import { ExotelGoOnlineBeforeCallDialog } from "@/components/exotel-go-online-before-call-dialog";
import {
  CallAnalyticsExotelStatusButton,
  CallAnalyticsExotelStatusSheet,
} from "@/components/call-analytics-exotel-status-sheet";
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
import {
  CALL_ANALYTICS_GUIDE,
  CALL_ANALYTICS_TABLE_TOOLTIPS,
  CALL_ANALYTICS_TEAM_TOOLTIPS,
} from "@/lib/call-analytics-tooltips";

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
  callbacksAssignedToday?: number;
  callbacksDoneWithinSlaPct?: number | null;
  callbackSlaMisses?: number;
  callbacksReturned?: number;
};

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
  timeToCallbackSec?: number | null;
  legAttemptCount?: number;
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

function lastMonthRange() {
  const mk = previousMonthKey(monthKey());
  const [y, m] = mk.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
  return { from: `${mk}-01`, to: `${mk}-${String(lastDay).padStart(2, "0")}` };
}

function MetricInfo({ definition }: { definition: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="text-muted-foreground hover:text-foreground" aria-label="Definition">
          <Info className="size-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="max-w-[320px] text-[13px] leading-snug" side="top">
        <p>{definition}</p>
      </PopoverContent>
    </Popover>
  );
}

function ColumnMetricInfo({ label, definition }: { label: string; definition: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      {label}
      <MetricInfo definition={definition} />
    </span>
  );
}

function MetricTrendLine({ trend }: { trend?: MetricTrend }) {
  if (trend?.pctChange == null && trend?.current == null) return null;
  const prev = trend?.previous ?? 0;
  const curr = trend?.current ?? 0;
  if (prev < 10 && (curr !== prev || prev === 0)) {
    const delta = curr - prev;
    const sign = delta > 0 ? "+" : delta < 0 ? "" : "";
    return (
      <p className="mt-0.5 text-[10px] tabular-nums leading-tight text-muted-foreground">
        {sign}
        {delta} vs {prev} ({trend?.periodLabel})
      </p>
    );
  }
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
  onDrill,
  alert,
  trend,
}: {
  label: string;
  value: string;
  definition: string;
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
        <MetricInfo definition={definition} />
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
  const { canMutate, can, readOnly, effective } = useAuth();
  const canUpload = canMutate("call_analytics.upload");
  const canViewTeam = can("call_analytics.view_team");
  const opsLeadRole =
    effective?.roleKey === "admin" ||
    effective?.roleKey === "supervisor" ||
    effective?.roleKey === "senior_agent";
  const canSyncCalls = canViewTeam && !readOnly && effective?.roleKey !== "agent";
  const canViewSyncHistory = opsLeadRole && !readOnly;
  const canViewCalls = can("call_analytics.view_team") || can("call_analytics.view_own");
  const canManageMappings = canMutate("call_analytics.manage_mappings");

  const [preset, setPreset] = useState<
    "yesterday" | "today" | "this_week" | "last_week" | "this_month" | "last_month" | "custom"
  >("today");
  const [lineFilter, setLineFilter] = useState("all");
  const [metricsAudience, setMetricsAudience] = useState<"support" | "sales_other">("support");
  const [syncDetailsOpen, setSyncDetailsOpen] = useState(false);
  const [from, setFrom] = useState(() => calendarDateIst());
  const [to, setTo] = useState(() => calendarDateIst());
  const [uploadOpen, setUploadOpen] = useState(false);
  const [mainTab, setMainTab] = useState<"my_dashboard" | "team" | "agent" | "open_callbacks">("my_dashboard");
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareContext, setCompareContext] = useState<"team" | "agent">("team");
  const [exotelStatusOpen, setExotelStatusOpen] = useState(false);
  const [exotelStatusContext, setExotelStatusContext] = useState<"team" | "agent">("team");
  const [callSearch, setCallSearch] = useState("");
  const [agentSearch, setAgentSearch] = useState("");
  const [agentPickerPhone, setAgentPickerPhone] = useState("");
  const [expandedAgentPhone, setExpandedAgentPhone] = useState<string | null>(null);
  const agentDetailRef = useRef<HTMLDivElement>(null);
  const [drill, setDrill] = useState<{ key: string; title: string; hour?: number; chartDate?: string; agentPhone?: string } | null>(null);
  const [drillNumberSearch, setDrillNumberSearch] = useState("");
  const [drillStatus, setDrillStatus] = useState("all");
  const [drillAgent, setDrillAgent] = useState("all");
  const [drillDirection, setDrillDirection] = useState("all");
  const [dialCooldownIds, setDialCooldownIds] = useState<Set<string>>(() => new Set());
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [callsGuideOpen, setCallsGuideOpen] = useState(false);
  const [timelinePhone, setTimelinePhone] = useState<string | null>(null);
  const [mappingsOpen, setMappingsOpen] = useState(false);
  const [mappingsPhoneFilter, setMappingsPhoneFilter] = useState<string | null>(null);
  const [goOnlineBeforeCallOpen, setGoOnlineBeforeCallOpen] = useState(false);
  const pendingDialExotelIdRef = useRef<string | null>(null);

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
    if (metricsAudience === "sales_other") p.set("audience", "sales_other");
    const chartPhone =
      mainTab === "agent" && expandedAgentPhone
        ? expandedAgentPhone
        : mainTab === "my_dashboard" && mappedPhone
          ? mappedPhone
          : null;
    if (chartPhone) p.set("chartAgentPhone", chartPhone);
    return p.toString();
  }, [lineFilter, metricsAudience, mainTab, mappedPhone, preset, queryRange.from, queryRange.to, expandedAgentPhone]);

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

  const metricsRefreshing =
    mainTab !== "my_dashboard" && Boolean(metricsQ.data) && metricsQ.isFetching && !metricsInitialLoading;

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
      pendingDialExotelIdRef.current = exotelId;
      setGoOnlineBeforeCallOpen(true);
      return;
    }
    dialMutation.mutate(exotelId);
  };

  const presenceEnabled = Boolean(canViewCalls);
  const presenceQ = useCallAnalyticsPresence({ enabled: presenceEnabled });
  const presencePhoneMap = useMemo(
    () => presenceByPhone(presenceQ.data?.agents),
    [presenceQ.data?.agents],
  );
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
    if (agentPickerPhone && !filteredAgents.some((a) => a.agentPhone === agentPickerPhone)) {
      setAgentPickerPhone("");
      setExpandedAgentPhone(null);
    }
  }, [filteredAgents, agentPickerPhone]);

  const scrollToAgentDetail = () => {
    requestAnimationFrame(() => {
      agentDetailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const openAgentDetail = (phone: string) => {
    setAgentPickerPhone(phone);
    setExpandedAgentPhone(phone);
    scrollToAgentDetail();
  };

  const toggleAgentRow = (phone: string) => {
    if (expandedAgentPhone === phone) {
      setExpandedAgentPhone(null);
      return;
    }
    openAgentDetail(phone);
  };

  const detailAgent =
    expandedAgentPhone != null
      ? (filteredAgents.find((a) => a.agentPhone === expandedAgentPhone) ?? null)
      : null;

  const drillQs = useMemo(() => {
    if (!drill) return "";
    const p = new URLSearchParams({ from: queryRange.from, to: queryRange.to });
    if (drill.agentPhone) p.set("agentPhone", drill.agentPhone);
    if (drill.hour !== undefined) p.set("hour", String(drill.hour));
    if (drill.chartDate) p.set("chartDate", drill.chartDate);
    if (lineFilter && lineFilter !== "all") p.set("line", lineFilter);
    if (metricsAudience === "sales_other") p.set("audience", "sales_other");
    return p.toString();
  }, [drill, lineFilter, metricsAudience, queryRange.from, queryRange.to]);

  const drillQ = useQuery({
    queryKey: ["call-analytics-drill", drill?.key, drillQs],
    queryFn: () => api<{ total: number; items: CallRecord[] }>(`/api/call-analytics/metrics/${drill!.key}/records?${drillQs}`),
    enabled: Boolean(drill),
    staleTime: STALE.operational,
  });

  const drillItems = drillQ.data?.items ?? [];

  const agentDirectoryQ = useQuery({
    queryKey: ["call-analytics-agent-directory"],
    queryFn: () => api<{ agents: { phone: string; name: string }[] }>("/api/call-analytics/agents/directory"),
    enabled: Boolean(drill),
    staleTime: STALE.operational,
  });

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
    for (const row of agentDirectoryQ.data?.agents ?? []) {
      if (row.phone && row.name) agents.set(row.phone, row.name);
    }
    for (const r of drillItems) {
      statuses.add(drillRecordStatus(r));
      directions.add(r.direction.toLowerCase());
    }
    return {
      statuses: [...statuses].sort((a, b) => a.localeCompare(b)),
      agents: [...agents.entries()].sort((a, b) => a[1].localeCompare(b[1])),
      directions: [...directions].sort(),
    };
  }, [drillItems, agentDirectoryQ.data]);

  const drillShowsCallbackLag = Boolean(
    drill &&
      (drill.key === "team_callbacks_done" ||
        drill.key === "agent_callbacks_by_agent" ||
        drill.title.toLowerCase().includes("time to callback")),
  );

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
            {canViewSyncHistory ? (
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
          <p className="text-sm text-muted-foreground md:flex-1">
            My Dashboard uses Live Today and Historical Data tabs for your date range.
          </p>
        ) : (
          <Input
            className="min-w-0 bg-card md:min-w-[12rem] md:flex-1"
            placeholder="Search customer phone, agent name, or number"
            value={callSearch}
            onChange={(e) => setCallSearch(e.target.value)}
            aria-label="Search calls"
          />
        )}
        {mainTab !== "open_callbacks" && mainTab !== "my_dashboard" ? (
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
            <Select
              value={metricsAudience}
              onValueChange={(v) => setMetricsAudience(v as "support" | "sales_other")}
            >
              <SelectTrigger className="h-9 w-full bg-card md:w-[11rem]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="support">Support team</SelectItem>
                <SelectItem value="sales_other">Sales / Other</SelectItem>
              </SelectContent>
            </Select>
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
                        <td className="px-3 py-2 font-medium">{r.agentName ?? "—"}</td>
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

        {metricsRefreshing ? (
          <DataRefreshBanner active label="Updating metrics — please wait…" />
        ) : null}
        {metricsInitialLoading ? <LoadingBlock page label="Loading call analytics…" /> : null}
        {metricsQ.isError ? <ErrorBlock message={(metricsQ.error as Error).message} /> : null}

        <TabsContent value="team" className="mt-4 space-y-4">
      <DataRefreshShell refreshing={metricsRefreshing} label="Updating metrics…">
      {!metricsInitialLoading && team ? (
        <>
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <SectionHeader title="Team metrics" className="mb-0" />
                <button
                  type="button"
                  className="text-xs font-medium text-primary underline-offset-2 hover:underline"
                  onClick={() => setCallsGuideOpen(true)}
                >
                  How calls &amp; callbacks work
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <CallAnalyticsExotelStatusButton
                  onClick={() => {
                    setExotelStatusContext("team");
                    setExotelStatusOpen(true);
                  }}
                />
                <CallAnalyticsCompareRecordsButton
                  onClick={() => {
                    setCompareContext("team");
                    setCompareOpen(true);
                  }}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
              <MetricCard label="Total calls" value={formatNumber(team.totalCalls, 0)} trend={team.trends?.totalCalls} definition={CALL_ANALYTICS_TEAM_TOOLTIPS.totalCalls} onDrill={() => openDrill("team_total_calls", "Total calls")} />
              <MetricCard label="Inbound calls" value={formatNumber(team.totalInbound, 0)} trend={team.trends?.totalInbound} definition={CALL_ANALYTICS_TEAM_TOOLTIPS.inboundCalls} onDrill={() => openDrill("team_total_inbound", "Inbound calls")} />
              <MetricCard label="Inbound calls answered" value={formatNumber(team.inboundConnected, 0)} trend={team.trends?.inboundConnected} definition={CALL_ANALYTICS_TEAM_TOOLTIPS.inboundAnswered} onDrill={() => openDrill("team_inbound_connected", "Inbound answered")} />
              <MetricCard label="Outbound calls" value={formatNumber(team.totalOutbound, 0)} trend={team.trends?.totalOutbound} definition={CALL_ANALYTICS_TEAM_TOOLTIPS.outboundCalls} onDrill={() => openDrill("team_total_outbound", "Outbound calls")} />
              <MetricCard
                label="IVR drops"
                value={formatNumber(team.ivrAbandoned + team.ivrCallbacks, 0)}
                trend={team.trends?.ivrDrops ?? team.trends?.ivrCallbacks}
                definition={CALL_ANALYTICS_TEAM_TOOLTIPS.ivrDrops}
                onDrill={() =>
                  openDrill(
                    team.ivrCallbacks > 0 ? "team_ivr_callbacks" : "team_ivr_abandoned",
                    team.ivrCallbacks > 0 ? "IVR drops (queued)" : "IVR drops (short)",
                  )
                }
              />
              <MetricCard label="Missed calls" value={formatNumber(team.missed, 0)} trend={team.trends?.missed} definition={CALL_ANALYTICS_TEAM_TOOLTIPS.missedCalls} onDrill={() => openDrill("team_missed", "Missed calls")} />
              <MetricCard
                label="Outside shift (9am–9pm)"
                value={formatNumber(team.afterHoursCallbacks ?? 0, 0)}
                definition={CALL_ANALYTICS_TEAM_TOOLTIPS.outsideShift}
                onDrill={() => openDrill("team_after_hours", "Outside shift contacts")}
              />
              <MetricCard label="Open callbacks" value={formatNumber(team.openCallbacks, 0)} trend={team.trends?.openCallbacks} definition={CALL_ANALYTICS_TEAM_TOOLTIPS.openCallbacks} onDrill={() => openDrill("team_open_callbacks", "Open callbacks")} alert={team.openCallbacks > 0} />
              <MetricCard
                label="Callbacks done"
                value={formatNumber(team.callbacksDone, 0)}
                trend={team.trends?.callbacksDone}
                definition={CALL_ANALYTICS_TEAM_TOOLTIPS.callbacksDone}
                onDrill={() => openDrill("team_callbacks_done", "Callbacks done")}
              />
              <MetricCard
                label="Resolved by customer call-back"
                value={formatNumber(team.customerReconnected ?? 0, 0)}
                trend={team.trends?.customerReconnected}
                definition={CALL_ANALYTICS_TEAM_TOOLTIPS.customerReconnected}
                onDrill={() => openDrill("team_customer_reconnected", "Resolved by customer call-back")}
              />
              <MetricCard label="Inbound answer rate" value={fmtRate(team.inboundAnswerRate)} trend={team.trends?.inboundAnswerRate} definition={CALL_ANALYTICS_TEAM_TOOLTIPS.inboundAnswerRate} />
              <MetricCard label="Outbound answer rate" value={fmtRate(team.outboundConnectRate)} trend={team.trends?.outboundConnectRate} definition={CALL_ANALYTICS_TEAM_TOOLTIPS.outboundAnswerRate} onDrill={() => openDrill("team_outbound_connected", "Outbound connected")} />
              <MetricCard
                label="Avg time to callback"
                value={team.avgTimeToCallbackSec != null ? fmtDuration(team.avgTimeToCallbackSec) : "—"}
                trend={team.trends?.avgTimeToCallbackSec}
                definition={CALL_ANALYTICS_TEAM_TOOLTIPS.avgTimeToCallback}
                onDrill={() => openDrill("team_callbacks_done", "Callbacks done (time to callback)")}
              />
              <MetricCard label="Avg talk time" value={team.avgTalkTimeSec != null ? fmtDuration(team.avgTalkTimeSec) : "—"} trend={team.trends?.avgTalkTimeSec} definition={CALL_ANALYTICS_TEAM_TOOLTIPS.avgTalkTime} onDrill={() => openDrill("team_avg_talk_time", "Connected calls")} />
            </div>
          </section>

          <CallAnalyticsCharts charts={charts} onDrill={openDrill} />
        </>
      ) : !metricsInitialLoading ? (
        <p className="text-sm text-muted-foreground">No team metrics for this range.</p>
      ) : null}
      </DataRefreshShell>
        </TabsContent>

        <TabsContent value="agent" className="mt-4 space-y-4">
          <DataRefreshShell refreshing={metricsRefreshing} label="Updating metrics…">
          {!metricsInitialLoading ? (
            <>
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Employee metrics</h4>
            <span className="text-[11px] text-muted-foreground">Click an agent to see detailed metrics</span>
          </div>

          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <Input
                placeholder="Search agent name or number…"
                value={agentSearch}
                onChange={(e) => setAgentSearch(e.target.value)}
                className="h-9 w-full min-w-[12rem] max-w-xs bg-card"
                aria-label="Search agents"
              />
              {filteredAgents.length > 0 ? (
                <Select
                  value={agentPickerPhone || undefined}
                  onValueChange={(phone) => openAgentDetail(phone)}
                >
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
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <CallAnalyticsExotelStatusButton
                onClick={() => {
                  setExotelStatusContext("agent");
                  setExotelStatusOpen(true);
                }}
              />
              <CallAnalyticsCompareRecordsButton
                onClick={() => {
                  setCompareContext("agent");
                  setCompareOpen(true);
                }}
              />
            </div>
          </div>

          {filteredAgents.length > 0 ? (
            <div className="overflow-auto rounded-lg border bg-card">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                    <th className="w-8 px-2 py-2" aria-hidden />
                    <th className="px-3 py-2">Agent</th>
                    <th className="px-3 py-2">
                      <ColumnMetricInfo label="Exotel status" definition={CALL_ANALYTICS_TABLE_TOOLTIPS.exotelStatus} />
                    </th>
                    <th className="px-3 py-2">Inbound received</th>
                    <th className="px-3 py-2">Inbound answered</th>
                    <th className="px-3 py-2">Inbound answer rate</th>
                    <th className="px-3 py-2">Outbound</th>
                    <th className="px-3 py-2">Missed</th>
                    <th className="px-3 py-2">
                      <ColumnMetricInfo label="Open CB" definition={CALL_ANALYTICS_TABLE_TOOLTIPS.openCb} />
                    </th>
                    <th className="px-3 py-2">
                      <ColumnMetricInfo label="Assigned today" definition={CALL_ANALYTICS_TABLE_TOOLTIPS.assignedToday} />
                    </th>
                    <th className="px-3 py-2">
                      <ColumnMetricInfo label="SLA %" definition={CALL_ANALYTICS_TABLE_TOOLTIPS.slaPct} />
                    </th>
                    <th className="px-3 py-2">
                      <ColumnMetricInfo label="SLA misses" definition={CALL_ANALYTICS_TABLE_TOOLTIPS.slaMisses} />
                    </th>
                    <th className="px-3 py-2">
                      <ColumnMetricInfo label="Returned" definition={CALL_ANALYTICS_TABLE_TOOLTIPS.returned} />
                    </th>
                    <th className="px-3 py-2">
                      <ColumnMetricInfo label="CB done" definition={CALL_ANALYTICS_TABLE_TOOLTIPS.cbDone} />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAgents.map((a) => {
                    const expanded = expandedAgentPhone === a.agentPhone;
                    return (
                      <tr
                        key={a.agentPhone}
                        className={cn(
                          "border-b border-border/40 cursor-pointer hover:bg-muted/30",
                          expanded && "bg-primary/5",
                        )}
                        onClick={() => toggleAgentRow(a.agentPhone)}
                      >
                        <td className="px-2 py-2 text-muted-foreground">
                          {expanded ? (
                            <ChevronDown className="size-4" aria-hidden />
                          ) : (
                            <ChevronRight className="size-4" aria-hidden />
                          )}
                        </td>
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
                        <td className="px-3 py-2 tabular-nums">{formatNumber(a.callsReceived, 0)}</td>
                        <td className="px-3 py-2 tabular-nums">{formatNumber(a.callsAnswered, 0)}</td>
                        <td className="px-3 py-2 tabular-nums">{fmtRate(a.inboundAnswerRate)}</td>
                        <td className="px-3 py-2 tabular-nums">{formatNumber(a.outbound, 0)}</td>
                        <td className="px-3 py-2 tabular-nums">{formatNumber(a.missed, 0)}</td>
                        <td className="px-3 py-2 tabular-nums">{formatNumber(a.openCallbacks, 0)}</td>
                        <td className="px-3 py-2 tabular-nums">{formatNumber(a.callbacksAssignedToday ?? 0, 0)}</td>
                        <td className="px-3 py-2 tabular-nums">
                          {a.callbacksDoneWithinSlaPct != null ? `${a.callbacksDoneWithinSlaPct}%` : "—"}
                        </td>
                        <td className="px-3 py-2 tabular-nums">{formatNumber(a.callbackSlaMisses ?? 0, 0)}</td>
                        <td className="px-3 py-2 tabular-nums">{formatNumber(a.callbacksReturned ?? 0, 0)}</td>
                        <td className="px-3 py-2 tabular-nums">{formatNumber(a.callbacksByAgent, 0)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No agents found. Check agent phone mappings, widen the date range, or upload CDR for this period.
            </p>
          )}

          {detailAgent ? (
            <div ref={agentDetailRef} className="space-y-4 scroll-mt-4">
              <article className="space-y-3 rounded-lg border bg-muted/20 p-4">
                <h3 className="text-lg font-semibold tracking-tight">{detailAgent.agentName}</h3>
                <p className="font-mono text-xs text-muted-foreground">{detailAgent.agentPhone}</p>
                <p className="text-xs text-muted-foreground">
                  First {detailAgent.firstCallIst ?? "—"} · Last {detailAgent.lastCallIst ?? "—"} · Longest{" "}
                  {detailAgent.longestCallSec != null ? fmtDuration(detailAgent.longestCallSec) : "—"}
                </p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  <MetricCard label="Total calls" value={formatNumber(detailAgent.totalCalls, 0)} trend={detailAgent.trends?.totalCalls} definition={CALL_ANALYTICS_TEAM_TOOLTIPS.totalCalls} onDrill={() => openDrill("agent_total_calls", "Total calls", { agentPhone: detailAgent.agentPhone })} />
                  <MetricCard label="Inbound received" value={formatNumber(detailAgent.callsReceived, 0)} trend={detailAgent.trends?.callsReceived} definition={CALL_ANALYTICS_TEAM_TOOLTIPS.inboundCalls} onDrill={() => openDrill("agent_calls_received", "Inbound received", { agentPhone: detailAgent.agentPhone })} />
                  <MetricCard label="Inbound answered" value={formatNumber(detailAgent.callsAnswered, 0)} trend={detailAgent.trends?.callsAnswered} definition={CALL_ANALYTICS_TEAM_TOOLTIPS.inboundAnswered} onDrill={() => openDrill("agent_calls_answered", "Inbound answered", { agentPhone: detailAgent.agentPhone })} />
                  <MetricCard label="Outbound calls" value={formatNumber(detailAgent.outbound, 0)} trend={detailAgent.trends?.outbound} definition={CALL_ANALYTICS_TEAM_TOOLTIPS.outboundCalls} onDrill={() => openDrill("agent_outbound", "Outbound calls", { agentPhone: detailAgent.agentPhone })} />
                  <MetricCard label="Missed calls" value={formatNumber(detailAgent.missed, 0)} trend={detailAgent.trends?.missed} definition={CALL_ANALYTICS_TEAM_TOOLTIPS.missedCalls} onDrill={() => openDrill("agent_missed", "Missed calls", { agentPhone: detailAgent.agentPhone })} />
                  <MetricCard label="Open callbacks" value={formatNumber(detailAgent.openCallbacks, 0)} trend={detailAgent.trends?.openCallbacks} definition={CALL_ANALYTICS_TABLE_TOOLTIPS.openCb} onDrill={() => openDrill("agent_open_callbacks", "Open callbacks", { agentPhone: detailAgent.agentPhone })} alert={detailAgent.openCallbacks > 0} />
                  <MetricCard label="Callbacks done" value={formatNumber(detailAgent.callbacksByAgent, 0)} trend={detailAgent.trends?.callbacksByAgent} definition={CALL_ANALYTICS_TABLE_TOOLTIPS.cbDone} onDrill={() => openDrill("agent_callbacks_by_agent", "Callbacks done", { agentPhone: detailAgent.agentPhone })} />
                  <MetricCard label="Inbound answer rate" value={fmtRate(detailAgent.inboundAnswerRate)} trend={detailAgent.trends?.inboundAnswerRate} definition={CALL_ANALYTICS_TEAM_TOOLTIPS.inboundAnswerRate} />
                  <MetricCard label="Outbound answer rate" value={fmtRate(detailAgent.outboundConnectRate)} trend={detailAgent.trends?.outboundConnectRate} definition={CALL_ANALYTICS_TEAM_TOOLTIPS.outboundAnswerRate} onDrill={() => openDrill("agent_outbound_connected", "Outbound connected", { agentPhone: detailAgent.agentPhone })} />
                  <MetricCard label="Missed closed by teammate" value={formatNumber(detailAgent.missedClosedByTeammate, 0)} trend={detailAgent.trends?.missedClosedByTeammate} definition={CALL_ANALYTICS_TEAM_TOOLTIPS.missedClosedByTeammate} onDrill={() => openDrill("agent_missed_closed_by_teammate", "Closed by teammate", { agentPhone: detailAgent.agentPhone })} />
                  <MetricCard
                    label="Avg time to callback"
                    value={detailAgent.avgTimeToCallbackSec != null ? fmtDuration(detailAgent.avgTimeToCallbackSec) : "—"}
                    trend={detailAgent.trends?.avgTimeToCallbackSec}
                    definition={CALL_ANALYTICS_TEAM_TOOLTIPS.avgTimeToCallback}
                    onDrill={() =>
                      openDrill("agent_callbacks_by_agent", "Callbacks done (time to callback)", {
                        agentPhone: detailAgent.agentPhone,
                      })
                    }
                  />
                  <MetricCard label="Avg talk time" value={detailAgent.avgTalkTimeSec != null ? fmtDuration(detailAgent.avgTalkTimeSec) : "—"} trend={detailAgent.trends?.avgTalkTimeSec} definition={CALL_ANALYTICS_TEAM_TOOLTIPS.avgTalkTime} onDrill={() => openDrill("agent_avg_talk_time", "Connected calls", { agentPhone: detailAgent.agentPhone })} />
                  <MetricCard
                    label="Short calls"
                    value={detailAgent.shortCallsAvailable ? formatNumber(detailAgent.shortCalls, 0) : "Available after CSV upload"}
                    trend={detailAgent.shortCallsAvailable ? detailAgent.trends?.shortCalls : undefined}
                    definition={CALL_ANALYTICS_TEAM_TOOLTIPS.shortCalls}
                    onDrill={detailAgent.shortCallsAvailable ? () => openDrill("agent_short_calls", "Short calls", { agentPhone: detailAgent.agentPhone }) : undefined}
                  />
                </div>
              </article>

              <CallAnalyticsCharts
                charts={charts}
                onDrill={openDrill}
                agentPhone={detailAgent.agentPhone}
                agentName={detailAgent.agentName}
              />
            </div>
          ) : null}
            </>
          ) : (
            <LoadingBlock label="Loading call analytics…" />
          )}
          </DataRefreshShell>
        </TabsContent>

        <TabsContent value="my_dashboard" className="mt-4">
          <CallAnalyticsMyDashboard
            mappedPhone={mappedPhone}
            myAgent={myDashboardAgent}
            myAgentMetricsLoading={myDashboardMetricsLoading}
            onDial={startDial}
            canDial={Boolean(mappedPhoneQ.data?.canClickToCall) && !readOnly}
            dialBlockedReason={dialBlockedReason}
            dialCooldownExotelIds={dialCooldownIds}
            onOpenCustomerTimeline={openCustomerTimeline}
            onDrill={openDrill}
            showMakeCall={Boolean(mappedPhoneQ.data?.canClickToCall) && !readOnly}
            canViewTeamCallbacks={canViewTeam}
            canManageCallbackAssignments={opsLeadRole && canViewTeam}
            readOnly={readOnly}
          />
        </TabsContent>

        <TabsContent value="open_callbacks" className="mt-4 space-y-4">
          {canViewCalls ? (
            <CallAnalyticsOpenCallbacksTab
              onDial={startDial}
              canDial={Boolean(mappedPhoneQ.data?.canClickToCall) && !readOnly}
              dialBlockedReason={dialBlockedReason}
              dialCooldownExotelIds={dialCooldownIds}
              onOpenCustomerTimeline={openCustomerTimeline}
              canViewTeamCallbacks={canViewTeam}
              canManageCallbackAssignments={opsLeadRole && canViewTeam}
              showCallbackAssignSettings={opsLeadRole && canViewTeam}
              readOnly={readOnly}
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
        initialAgentPhone={agentPickerPhone || undefined}
      />

      <CallAnalyticsExotelStatusSheet
        open={exotelStatusOpen}
        onOpenChange={setExotelStatusOpen}
        context={exotelStatusContext}
        agents={agents.map((a) => ({ agentPhone: a.agentPhone, agentName: a.agentName }))}
        initialAgentPhone={exotelStatusContext === "agent" ? agentPickerPhone || undefined : undefined}
        presenceEnabled={presenceEnabled}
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
          <DataRefreshShell
            className="min-h-0 flex-1 overflow-auto"
            refreshing={Boolean(drillQ.data) && drillQ.isFetching}
            label="Loading records…"
            compactOverlay
          >
            {drillQ.data ? (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-3 py-2">Date & time (IST)</th>
                    <th className="px-3 py-2">Agent</th>
                    <th className="px-3 py-2">Customer</th>
                    <th className="px-3 py-2">Direction</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">
                      {drill?.key === "team_missed" || drill?.key === "team_open_callbacks"
                        ? "Ring duration"
                        : "Talk"}
                    </th>
                    {drillShowsCallbackLag ? <th className="px-3 py-2">Time to callback</th> : null}
                    <th className="px-3 py-2">App</th>
                    <th className="px-3 py-2">Recording</th>
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDrillItems.length === 0 ? (
                    <tr>
                      <td colSpan={drillShowsCallbackLag ? 10 : 9} className="px-3 py-8 text-center text-sm text-muted-foreground">
                        No records match these filters.
                      </td>
                    </tr>
                  ) : null}
                  {filteredDrillItems.map((r) => (
                    <tr key={r.id} className="border-b border-border/40">
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                        {new Date(r.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                      </td>
                      <td className="px-3 py-2 font-medium">{r.agentName ?? "—"}</td>
                      <td className="px-3 py-2">
                        <CustomerPhoneButton phone={r.customerPhone} onOpenTimeline={openCustomerTimeline} />
                        {r.legAttemptCount && r.legAttemptCount > 1 ? (
                          <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                            ×{r.legAttemptCount} attempts
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 capitalize">{r.direction}</td>
                      <td className="px-3 py-2">{drillRecordStatus(r)}</td>
                      <td className="px-3 py-2 tabular-nums">{fmtDuration(r.talkTimeSec)}</td>
                      {drillShowsCallbackLag ? (
                        <td className="px-3 py-2 tabular-nums text-xs">
                          {r.timeToCallbackSec != null && r.timeToCallbackSec > 0
                            ? fmtDuration(r.timeToCallbackSec)
                            : "—"}
                        </td>
                      ) : null}
                      <td className="px-3 py-2 text-xs">{r.appName || "—"}</td>
                      <td className="px-3 py-2">
                        {r.recordingUrl && r.exotelId ? (
                          <CallRecordingListen exotelId={r.exotelId} />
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
          </DataRefreshShell>
        </DialogContent>
      </Dialog>

      <Dialog open={callsGuideOpen} onOpenChange={setCallsGuideOpen}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto text-[13px] leading-relaxed">
          <DialogHeader>
            <DialogTitle>How calls &amp; callbacks work</DialogTitle>
          </DialogHeader>
          <pre className="whitespace-pre-wrap font-sans text-[13px] text-foreground">{CALL_ANALYTICS_GUIDE}</pre>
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

      <ExotelGoOnlineBeforeCallDialog
        open={goOnlineBeforeCallOpen}
        onOpenChange={(open) => {
          setGoOnlineBeforeCallOpen(open);
          if (!open) pendingDialExotelIdRef.current = null;
        }}
        onWentOnline={() => {
          void qc.invalidateQueries({ queryKey: ["call-analytics-mapped-phone"] }).then(() => {
            const pending = pendingDialExotelIdRef.current;
            pendingDialExotelIdRef.current = null;
            if (pending) dialMutation.mutate(pending);
          });
        }}
      />
    </div>
  );
}