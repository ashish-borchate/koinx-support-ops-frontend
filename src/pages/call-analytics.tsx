import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type AnalyticsCharts } from "@/components/call-analytics-charts";
import { Download, Phone } from "lucide-react";
import { CustomerPhoneButton, CustomerTimelineSheet } from "@/components/call-analytics-customer-timeline";
import {
  CallRecordingInlinePlayer,
  CallRecordingPlayButton,
} from "@/components/call-recording-inline-player";
import { toast } from "sonner";
import { CallAnalyticsExotelSyncPanel, type ExotelSyncStatus } from "@/components/call-analytics-exotel-sync-panel";
import { CallAnalyticsCompareSheet } from "@/components/call-analytics-compare-panel";
import { DataRefreshShell, LoadingBlock } from "@/components/bits";
import { CallAnalyticsUploadDialog } from "@/components/call-analytics-upload-dialog";
import { CallAnalyticsAgentMappingsDialog } from "@/components/call-analytics-agent-mappings-dialog";
import { presenceByPhone, useCallAnalyticsPresence } from "@/components/call-analytics-exotel-presence";
import { ExotelGoOnlineBeforeCallDialog } from "@/components/exotel-go-online-before-call-dialog";
import { CallAnalyticsExotelStatusSheet } from "@/components/call-analytics-exotel-status-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CallAnalyticsShell, type MainTab } from "@/features/call-analytics/call-analytics-shell";
import type { CallAnalyticsDatePreset } from "@/lib/call-analytics-date-range";
import { CallAnalyticsCallbackAssignSettingsDialog } from "@/components/call-analytics-callback-assign-settings";
import { METRIC_TOOLTIP_BY_KEY } from "@/features/call-analytics/metric-tooltip-map";
import { CallAnalyticsMakeCallDialog } from "@/components/call-analytics-make-call-dialog";
import { api, ApiError } from "@/lib/api";
import {
  callbackDialButtonTitle,
  shouldOpenManualDialFallback,
  DIAL_DOUBLE_CLICK_GUARD_MS,
  type CallbackDialRequest,
} from "@/lib/callback-dial";
import { useAuth } from "@/lib/auth";
import {
  addDays,
  currentWeekStart,
  formatCallAnalyticsDateTime,
  lastCompletedWeekStart,
  monthKey,
  previousMonthKey,
} from "@/lib/format";
import { STALE } from "@/lib/query-client";
import { canShowManualDialer } from "@/lib/manual-dial";
import { resolveManualDialBlockedReason } from "@/lib/manual-dial-blocked-reason";
import { canToggleOthersExotelAvailability } from "@/lib/exotel-availability-access";
import { HubCustomerDialIconButton } from "@/components/hub-customer-dial-button";
import { CALL_ANALYTICS_GUIDE } from "@/lib/call-analytics-tooltips";
import { CallAnalyticsCallbackTimelineDrawer } from "@/components/call-analytics-callback-timeline-drawer";
import { callbackSourceChip, missedByCell } from "@/lib/callback-source-label";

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
  callbackClosingCall?: {
    startAt: string;
    agentName: string | null;
    direction: string;
    status: string;
    talkTimeSec: number;
  } | null;
  legAttemptCount?: number;
  legTypeChips?: string[];
  firstMissedAt?: string;
  assignedToName?: string | null;
  slaSecondsRemaining?: number | null;
  assignedHubAgentId?: string | null;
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

function drillRecordStatus(r: CallRecord) {
  const st = (r.status || r.outcome || "").trim();
  return st || "—";
}

function formatIstShortTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function CallbackClosureSummary({ r }: { r: CallRecord }) {
  const closing = r.callbackClosingCall;
  return (
    <div className="space-y-1.5 text-xs leading-snug">
      <p>
        <span className="font-medium text-muted-foreground">Missed </span>
        <span className="tabular-nums">{formatIstShortTime(r.startAt)}</span>
        <span className="text-muted-foreground"> · </span>
        <span>{drillRecordStatus(r)}</span>
      </p>
      {closing ? (
        <p>
          <span className="font-medium text-muted-foreground">Called back </span>
          <span className="tabular-nums">{formatIstShortTime(closing.startAt)}</span>
          <span className="text-muted-foreground"> by </span>
          <span>{closing.agentName ?? "—"}</span>
          <span className="text-muted-foreground">
            {" "}
            ({closing.direction}, {closing.status}, {fmtDuration(closing.talkTimeSec)})
          </span>
        </p>
      ) : r.callbackAt ? (
        <p>
          <span className="font-medium text-muted-foreground">Called back </span>
          <span className="tabular-nums">{formatIstShortTime(r.callbackAt)}</span>
        </p>
      ) : null}
    </div>
  );
}

function lastMonthRange() {
  const mk = previousMonthKey(monthKey());
  const [y, m] = mk.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
  return { from: `${mk}-01`, to: `${mk}-${String(lastDay).padStart(2, "0")}` };
}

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
  const [lineFilter, setLineFilter] = useState("Support Flow");
  const [syncDetailsOpen, setSyncDetailsOpen] = useState(false);
  const [from, setFrom] = useState(() => calendarDateIst());
  const [to, setTo] = useState(() => calendarDateIst());
  const [uploadOpen, setUploadOpen] = useState(false);
  const [mainTab, setMainTab] = useState<MainTab>("overview");
  const [drawerAgentPhone, setDrawerAgentPhone] = useState<string | null>(null);
  const [agentFilterPhone, setAgentFilterPhone] = useState<string | null>(null);
  const defaultTabSetRef = useRef(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareContext] = useState<"team" | "agent">("team");
  const [exotelStatusOpen, setExotelStatusOpen] = useState(false);
  const [exotelStatusContext] = useState<"team" | "agent">("team");
  const [callSearch, setCallSearch] = useState("");
  const [agentPickerPhone] = useState("");
  const [drill, setDrill] = useState<{ key: string; title: string; hour?: number; chartDate?: string; agentPhone?: string } | null>(null);
  const [drillNumberSearch, setDrillNumberSearch] = useState("");
  const [drillStatus, setDrillStatus] = useState("all");
  const [drillAgent, setDrillAgent] = useState("all");
  const [drillDirection, setDrillDirection] = useState("all");
  const [drillRecordingId, setDrillRecordingId] = useState<string | null>(null);
  const [hubDrawerExotelId, setHubDrawerExotelId] = useState<string | null>(null);
  const dialGuardRef = useRef<Map<string, number>>(new Map());
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [callsGuideOpen, setCallsGuideOpen] = useState(false);
  const [timelinePhone, setTimelinePhone] = useState<string | null>(null);
  const [callbackAssignSettingsOpen, setCallbackAssignSettingsOpen] = useState(false);
  const [mappingsOpen, setMappingsOpen] = useState(false);
  const [mappingsPhoneFilter, setMappingsPhoneFilter] = useState<string | null>(null);
  const [goOnlineBeforeCallOpen, setGoOnlineBeforeCallOpen] = useState(false);
  const [lastSyncedPulse, setLastSyncedPulse] = useState(false);
  const pendingDialRef = useRef<CallbackDialRequest | null>(null);
  const [fallbackManualDialOpen, setFallbackManualDialOpen] = useState(false);
  const [fallbackManualDialTo, setFallbackManualDialTo] = useState<string | undefined>();
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    const raw = searchParams.get("dial");
    if (!raw) return;
    const digits = raw.replace(/\D/g, "").slice(-10);
    if (digits.length !== 10) return;
    setFallbackManualDialTo(digits);
    setFallbackManualDialOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete("dial");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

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
      drawerAgentPhone ??
      (mainTab === "my_calls" && mappedPhone ? mappedPhone : null);
    if (chartPhone) p.set("chartAgentPhone", chartPhone);
    return p.toString();
  }, [lineFilter, mainTab, mappedPhone, preset, queryRange.from, queryRange.to, drawerAgentPhone]);

  const metricsNeedsMappedPhone = mainTab === "my_calls";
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
    enabled: mainTab !== "callbacks" && (!metricsNeedsMappedPhone || Boolean(mappedPhone)),
  });

  const callSearchTrim = callSearch.trim();

  useEffect(() => {
    const digits = callSearchTrim.replace(/\D/g, "");
    if (digits.length >= 10) {
      openCustomerTimeline(callSearchTrim);
    }
  }, [callSearchTrim]);
  const team = metricsQ.data?.team;
  const charts = metricsQ.data?.charts;
  const agents = metricsQ.data?.agents ?? [];
  const lines = metricsQ.data?.lines ?? [];
  const syncInfo = metricsQ.data?.sync;

  const metricsTabLoads =
    mainTab === "overview" || (mainTab === "my_calls" && Boolean(mappedPhone));

  const metricsBlocked = metricsTabLoads && (metricsQ.isLoading || metricsQ.isFetching);

  const exotelSyncQ = useQuery({
    queryKey: ["call-analytics-sync-status"],
    queryFn: () => api<ExotelSyncStatus>("/api/call-analytics/sync/status"),
    enabled: true,
    staleTime: STALE.operational,
  });

  const dialMutation = useMutation({
    mutationFn: (req: CallbackDialRequest) =>
      api<{ connectSid: string }>(`/api/call-analytics/calls/${encodeURIComponent(req.exotelId)}/dial`, {
        method: "POST",
        body: JSON.stringify(req.dialVia?.callerId ? { callerId: req.dialVia.callerId } : {}),
      }),
    onSuccess: (_data) => {
      toast.success("Your phone will ring now, pick up to connect");
      void qc.invalidateQueries({ queryKey: ["call-analytics-open-callbacks"] });
      void qc.invalidateQueries({ queryKey: ["call-analytics-my-day"] });
      void qc.invalidateQueries({ queryKey: ["call-analytics-supervisor-open"] });
      void qc.invalidateQueries({ queryKey: ["call-analytics-drill"] });
      void qc.invalidateQueries({ queryKey: ["call-analytics-my-logs"] });
    },
    onError: (err, req) => {
      dialGuardRef.current.delete(req.exotelId);
      if (shouldOpenManualDialFallback(err) && req.customerPhone) {
        setFallbackManualDialTo(req.customerPhone);
        setFallbackManualDialOpen(true);
        return;
      }
      if (err instanceof ApiError && err.status === 409 && req.customerPhone) {
        setFallbackManualDialTo(req.customerPhone);
        setFallbackManualDialOpen(true);
        return;
      }
      toast.error(err instanceof Error ? err.message : "Could not start call");
    },
  });

  const dialBlockedReason = resolveManualDialBlockedReason({
    mappedPhone: mappedPhoneQ.data?.phone,
    canClickToCall: mappedPhoneQ.data?.canClickToCall,
    readOnly,
  });

  const showManualDial = canShowManualDialer({
    roleKey: effective?.roleKey,
    readOnly,
    hasCallAnalyticsAccess: canViewCalls,
    hasMappedExotelPhone: Boolean(mappedPhoneQ.data?.phone ?? mappedPhoneQ.data?.agentPhone),
  });

  const startDial = (req: CallbackDialRequest | string | undefined) => {
    if (!req) return;
    const dialReq: CallbackDialRequest = typeof req === "string" ? { exotelId: req } : req;
    const { exotelId } = dialReq;
    if (!exotelId || !mappedPhoneQ.data?.canClickToCall || readOnly) return;
    if (dialMutation.isPending) return;
    const now = Date.now();
    const last = dialGuardRef.current.get(exotelId) ?? 0;
    if (now - last < DIAL_DOUBLE_CLICK_GUARD_MS) return;
    dialGuardRef.current.set(exotelId, now);
    if (mappedPhoneQ.data?.exotelDeviceOn === false) {
      pendingDialRef.current = dialReq;
      setGoOnlineBeforeCallOpen(true);
      return;
    }
    dialMutation.mutate(dialReq);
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
      if (out.skipped) {
        toast.message("Exotel sync skipped", { description: "Another sync is already running." });
        return;
      }
      setLastSyncedPulse(true);
      window.setTimeout(() => setLastSyncedPulse(false), 2500);
      toast.success(`${out.upserted} new calls synced`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Exotel sync failed"),
  });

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
    setDrillRecordingId(null);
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

  const isOpenCallbackDrill =
    drill?.key === "team_open_callbacks" || drill?.key === "agent_open_callbacks";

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

  const openDrill = (
    key: string,
    title: string,
    extra?: { agentPhone?: string; hour?: number; chartDate?: string },
  ) => setDrill({ key, title, ...extra });

  const supervisorOpenQ = useQuery({
    queryKey: ["call-analytics-supervisor-open", lineFilter],
    queryFn: () => {
      const p = new URLSearchParams();
      if (lineFilter && lineFilter !== "all") p.set("line", lineFilter);
      const qs = p.toString();
      return api<{ items: Array<{ assignedHubAgentId?: string | null; slaSecondsRemaining?: number | null }> }>(
        `/api/call-analytics/callbacks/open/supervisor${qs ? `?${qs}` : ""}`,
      );
    },
    enabled: canViewTeam && mainTab === "overview",
    staleTime: STALE.operational,
  });

  const showAgentStatusButton = canToggleOthersExotelAvailability(effective?.roleKey);

  useEffect(() => {
    if (defaultTabSetRef.current || !effective?.roleKey) return;
    if (effective.roleKey === "agent") setMainTab("my_calls");
    else if (canViewTeam) setMainTab("overview");
    defaultTabSetRef.current = true;
  }, [canViewTeam, effective?.roleKey]);

  const drawerAgent =
    drawerAgentPhone != null ? agents.find((a) => a.agentPhone === drawerAgentPhone) ?? null : null;

  const showOnlineToggle = Boolean(mappedPhone) && canViewCalls && !readOnly;

  return (
    <>
      <CallAnalyticsShell
        mainTab={mainTab}
        setMainTab={setMainTab}
        preset={preset}
        onPresetChange={(p: CallAnalyticsDatePreset) => applyPreset(p)}
        onRangeApply={(nextFrom, nextTo) => {
          setPreset("custom");
          setFrom(nextFrom);
          setTo(nextTo);
        }}
        from={from}
        to={to}
        setFrom={setFrom}
        setTo={setTo}
        lineFilter={lineFilter}
        setLineFilter={setLineFilter}
        lines={lines}
        callSearch={callSearch}
        setCallSearch={setCallSearch}
        lastSyncedAt={syncInfo?.lastSuccessAt ?? null}
        lastSyncedPulse={lastSyncedPulse}
        showOnlineToggle={showOnlineToggle}
        showManualDial={showManualDial}
        onSyncCalls={() => syncCallsMutation.mutate()}
        syncCallsPending={syncCallsMutation.isPending}
        syncCallsDisabled={!exotelSyncQ.data?.enabled}
        onSyncHistory={() => setSyncDetailsOpen(true)}
        onUploadCdr={() => setUploadOpen(true)}
        onExotelMappings={() => openAgentMappings()}
        onCallbackSettings={() => setCallbackAssignSettingsOpen(true)}
        canSyncCalls={canSyncCalls}
        canSyncHistory={canViewSyncHistory}
        canUploadCdr={canUpload}
        canExotelMappings={canManageMappings}
        canCallbackSettings={opsLeadRole && canViewTeam}
        team={team ?? null}
        charts={charts ?? null}
        agents={agents}
        metricsLoading={metricsQ.isLoading}
        metricsBlocked={metricsBlocked}
        metricsError={metricsQ.error as Error | null}
        presenceAgents={presenceQ.data?.agents ?? []}
        supervisorOpenItems={supervisorOpenQ.data?.items ?? []}
        canViewTeam={canViewTeam}
        readOnly={readOnly}
        agentFilterPhone={agentFilterPhone}
        setAgentFilterPhone={setAgentFilterPhone}
        openDrill={openDrill}
        onOpenCallbacksFiltered={() => {
          setMainTab("callbacks");
        }}
        mappedPhone={mappedPhone}
        canClickToCall={Boolean(mappedPhoneQ.data?.canClickToCall) && !readOnly}
        dialBlockedReason={dialBlockedReason}
        onDial={startDial}
        onOpenTimeline={openCustomerTimeline}
        canManageCallbackAssignments={opsLeadRole && canViewTeam}
        drawerAgent={drawerAgent}
        setDrawerAgentPhone={setDrawerAgentPhone}
        dialInFlight={dialMutation.isPending}
        showAgentStatusButton={showAgentStatusButton}
        onOpenAgentStatus={() => setExotelStatusOpen(true)}
      />

      {opsLeadRole && canViewTeam ? (
        <CallAnalyticsCallbackAssignSettingsDialog
          open={callbackAssignSettingsOpen}
          onOpenChange={setCallbackAssignSettingsOpen}
          readOnly={readOnly}
        />
      ) : null}

      {syncDetailsOpen && canViewSyncHistory ? (
        <Dialog open={syncDetailsOpen} onOpenChange={setSyncDetailsOpen}>
          <DialogContent className="max-w-lg">
            <CallAnalyticsExotelSyncPanel status={exotelSyncQ.data} />
          </DialogContent>
        </Dialog>
      ) : null}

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
        <DialogContent className="flex max-h-[min(90vh,52rem)] w-[min(96vw,80vw)] max-w-[1200px] flex-col overflow-hidden sm:max-w-[1200px]">
          <DialogHeader className="gap-1 pr-10">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 space-y-1">
                <DialogTitle>{drill?.title}</DialogTitle>
                {drill?.key && METRIC_TOOLTIP_BY_KEY[drill.key] ? (
                  <p className="text-sm font-normal text-muted-foreground">{METRIC_TOOLTIP_BY_KEY[drill.key]}</p>
                ) : null}
              </div>
              {filteredDrillItems.length ? (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8 shrink-0 text-muted-foreground"
                  title="Export CSV"
                  aria-label="Export CSV"
                  onClick={() => {
                    const rows = filteredDrillItems;
                    const header = "date,time,agent,phone,customer,direction,status,talk\n";
                    const body = rows
                      .map((r) =>
                        [r.startAt.slice(0, 10), r.startAt, r.agentName, r.agentPhone, r.customerPhone, r.direction, r.status, r.talkTimeSec].join(","),
                      )
                      .join("\n");
                    const blob = new Blob([header + body], { type: "text/csv" });
                    const a = document.createElement("a");
                    a.href = URL.createObjectURL(blob);
                    a.download = "call-records.csv";
                    a.click();
                  }}
                >
                  <Download className="size-4" />
                </Button>
              ) : null}
            </div>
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
                    {isOpenCallbackDrill ? (
                      <>
                        <th className="px-3 py-2">Customer</th>
                        <th className="px-3 py-2">Source</th>
                        <th className="px-3 py-2">First missed</th>
                        <th className="px-3 py-2">Missed by</th>
                        <th className="px-3 py-2">Assigned to</th>
                        <th className="px-3 py-2">SLA / age</th>
                        <th className="px-3 py-2">Attempts</th>
                        <th className="px-3 py-2">Actions</th>
                      </>
                    ) : (
                      <>
                        <th className="px-3 py-2">Date & time (IST)</th>
                        <th className="px-3 py-2">Agent</th>
                        <th className="px-3 py-2">Customer</th>
                        <th className="px-3 py-2">Direction</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">
                          {drill?.key === "team_missed" ? "Ring duration" : "Talk"}
                        </th>
                        {drillShowsCallbackLag ? <th className="px-3 py-2">Time to callback</th> : null}
                        <th className="px-3 py-2">App</th>
                        <th className="px-3 py-2">Recording</th>
                        <th className="px-3 py-2">Actions</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {filteredDrillItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={isOpenCallbackDrill ? 9 : drillShowsCallbackLag ? 10 : 9}
                        className="px-3 py-8 text-center text-sm text-muted-foreground"
                      >
                        No records match these filters.
                      </td>
                    </tr>
                  ) : null}
                  {isOpenCallbackDrill
                    ? filteredDrillItems.map((r) => (
                        <tr key={r.id} className="border-b border-border/40">
                          <td className="px-3 py-2">
                            <CustomerPhoneButton phone={r.customerPhone} onOpenTimeline={openCustomerTimeline} />
                          </td>
                          <td className="px-3 py-2 text-xs">{callbackSourceChip(r)}</td>
                          <td className="px-3 py-2 whitespace-nowrap tabular-nums text-xs">
                            {r.firstMissedAt
                              ? new Date(r.firstMissedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
                              : new Date(r.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                          </td>
                          <td className="px-3 py-2 text-xs">{missedByCell(r)}</td>
                          <td className="px-3 py-2 text-xs">{r.assignedToName ?? "Unassigned"}</td>
                          <td className="px-3 py-2 tabular-nums text-xs">
                            {(r as { lateLabel?: string | null }).lateLabel ? (
                              <span className="font-medium text-destructive">
                                {(r as { lateLabel?: string | null }).lateLabel}
                              </span>
                            ) : null}{" "}
                            {r.slaSecondsRemaining != null
                              ? r.slaSecondsRemaining <= 0
                                ? "SLA overdue"
                                : `Due in ${Math.ceil(r.slaSecondsRemaining / 60)}m`
                              : r.assignedToName
                                ? "On track"
                                : (r as { ageHours?: number }).ageHours != null
                                  ? `${(r as { ageHours?: number }).ageHours}h open`
                                  : "—"}
                          </td>
                          <td className="px-3 py-2 text-xs tabular-nums">
                            {(r as { callbackAttempts?: number; attemptLabel?: string }).callbackAttempts ??
                              (r as { attemptLabel?: string }).attemptLabel ??
                              "0/2"}
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex flex-wrap gap-1">
                            {r.exotelId ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 gap-1"
                                disabled={
                                  !mappedPhoneQ.data?.canClickToCall ||
                                  readOnly ||
                                  dialMutation.isPending
                                }
                                title={callbackDialButtonTitle(
                                  (r as { dialVia?: CallbackDialRequest["dialVia"] }).dialVia,
                                  {
                                    blocked: !mappedPhoneQ.data?.canClickToCall
                                      ? dialBlockedReason ?? undefined
                                      : readOnly
                                        ? "Read only"
                                        : undefined,
                                  },
                                )}
                                onClick={() =>
                                  startDial({
                                    exotelId: r.exotelId!,
                                    customerPhone: (r as { customerPhone?: string }).customerPhone,
                                    dialVia: (r as { dialVia?: CallbackDialRequest["dialVia"] }).dialVia,
                                  })
                                }
                              >
                                <Phone className="size-3" /> Call
                              </Button>
                            ) : null}
                            {r.exotelId ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs"
                                onClick={() => setHubDrawerExotelId(r.exotelId!)}
                              >
                                More info
                              </Button>
                            ) : null}
                            </div>
                          </td>
                        </tr>
                      ))
                    : filteredDrillItems.map((r) => {
                        const playOpen = drillRecordingId === r.exotelId;
                        const hasRecording = Boolean(r.recordingUrl?.trim());
                        return (
                        <Fragment key={r.id}>
                        <tr className="border-b border-border/40">
                          <td className="px-3 py-2 align-top">
                            {drillShowsCallbackLag ? (
                              <CallbackClosureSummary r={r} />
                            ) : (
                              <span className="whitespace-nowrap tabular-nums">
                                {formatCallAnalyticsDateTime(r.startAt)}
                              </span>
                            )}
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
                          <td className="px-3 py-2 tabular-nums">
                            {drillShowsCallbackLag ? "—" : fmtDuration(r.talkTimeSec)}
                          </td>
                          {drillShowsCallbackLag ? (
                            <td className="px-3 py-2 tabular-nums text-xs align-top">
                              {r.timeToCallbackSec != null && r.timeToCallbackSec > 0
                                ? fmtDuration(r.timeToCallbackSec)
                                : "—"}
                            </td>
                          ) : null}
                          <td className="px-3 py-2 text-xs">{r.appName || "—"}</td>
                          <td className="px-3 py-2">
                            {r.exotelId ? (
                              <CallRecordingPlayButton
                                exotelId={r.exotelId}
                                hasRecording={hasRecording}
                                expanded={playOpen}
                                onToggle={() => setDrillRecordingId(playOpen ? null : r.exotelId ?? null)}
                              />
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <HubCustomerDialIconButton
                              customerPhone={r.customerPhone}
                              dialBlockedReason={dialBlockedReason}
                              disabled={!mappedPhoneQ.data?.canClickToCall || readOnly}
                            />
                          </td>
                        </tr>
                        {r.exotelId ? (
                          <CallRecordingInlinePlayer
                            exotelId={r.exotelId}
                            open={playOpen}
                            colSpan={drillShowsCallbackLag ? 10 : 9}
                            onToggle={() => setDrillRecordingId(null)}
                          />
                        ) : null}
                        </Fragment>
                        );
                      })}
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
          if (!open) pendingDialRef.current = null;
        }}
        onWentOnline={() => {
          void qc.invalidateQueries({ queryKey: ["call-analytics-mapped-phone"] }).then(() => {
            const pending = pendingDialRef.current;
            pendingDialRef.current = null;
            if (pending) dialMutation.mutate(pending);
          });
        }}
      />

      <CallAnalyticsMakeCallDialog
        open={fallbackManualDialOpen}
        onOpenChange={setFallbackManualDialOpen}
        initialTo={fallbackManualDialTo}
        dialBlockedReason={dialBlockedReason}
      />

      <CallAnalyticsCallbackTimelineDrawer
        exotelId={hubDrawerExotelId}
        open={Boolean(hubDrawerExotelId)}
        onOpenChange={(open) => !open && setHubDrawerExotelId(null)}
      />
    </>
  );
}