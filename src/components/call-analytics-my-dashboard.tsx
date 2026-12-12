import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { CallAnalyticsMyLogs } from "@/components/call-analytics-my-logs";
import {
  CallAnalyticsMyAgentMetrics,
  type MyDashboardAgentMetrics,
} from "@/components/call-analytics-my-agent-metrics";
import { CallAnalyticsOpenCallbacksTab } from "@/components/call-analytics-open-callbacks-tab";
import { CallAnalyticsCharts, type AnalyticsCharts } from "@/components/call-analytics-charts";
import { IstDatePicker } from "@/components/ui/ist-date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import {
  calendarDateIst,
  HISTORICAL_PRESET_LABELS,
  resolveCallAnalyticsPresetRange,
  type CallAnalyticsDatePreset,
} from "@/lib/call-analytics-date-range";
import { STALE } from "@/lib/query-client";
import { ExotelAvailabilityToggle } from "@/components/exotel-availability-toggle";
import { CallAnalyticsMakeCallButton } from "@/components/call-analytics-make-call-dialog";
import { Button } from "@/components/ui/button";
import { DataRefreshShell } from "@/components/bits";

type HistoricalPreset = Exclude<CallAnalyticsDatePreset, "today">;

function rangeLabel(from: string, to: string) {
  return from === to ? from : `${from} – ${to}`;
}

export function CallAnalyticsMyDashboard({
  mappedPhone,
  myAgent,
  myAgentMetricsLoading,
  onDial,
  canDial,
  dialBlockedReason,
  dialCooldownExotelIds,
  onOpenCustomerTimeline,
  onDrill,
  showMakeCall,
  canViewTeamCallbacks,
  canManageCallbackAssignments,
  readOnly,
}: {
  mappedPhone: string | null;
  myAgent: MyDashboardAgentMetrics | null;
  myAgentMetricsLoading: boolean;
  onDial: (req: import("@/lib/callback-dial").CallbackDialRequest | string) => void;
  canDial: boolean;
  dialBlockedReason?: string | null;
  dialCooldownExotelIds?: Set<string>;
  onOpenCustomerTimeline: (phone: string) => void;
  onDrill?: (key: string, title: string, extra?: { agentPhone?: string }) => void;
  showMakeCall?: boolean;
  canViewTeamCallbacks?: boolean;
  canManageCallbackAssignments?: boolean;
  readOnly?: boolean;
}) {
  const [dashTab, setDashTab] = useState<"live" | "historical" | "call_logs">("live");
  const today = calendarDateIst();
  const [histPreset, setHistPreset] = useState<HistoricalPreset>("this_week");
  const defaultWeek = resolveCallAnalyticsPresetRange("this_week");
  const [histFrom, setHistFrom] = useState(defaultWeek.from);
  const [histTo, setHistTo] = useState(defaultWeek.to);
  const [logsPreset, setLogsPreset] = useState<HistoricalPreset | "today">("today");
  const [logsFrom, setLogsFrom] = useState(today);
  const [logsTo, setLogsTo] = useState(today);

  const applyHistoricalPreset = (p: HistoricalPreset) => {
    setHistPreset(p);
    if (p === "custom") return;
    const r = resolveCallAnalyticsPresetRange(p);
    setHistFrom(r.from);
    setHistTo(r.to);
  };

  const histRange = useMemo(() => {
    return histFrom <= histTo ? { from: histFrom, to: histTo } : { from: histTo, to: histFrom };
  }, [histFrom, histTo]);

  const logsRange = useMemo(() => {
    return logsFrom <= logsTo ? { from: logsFrom, to: logsTo } : { from: logsTo, to: logsFrom };
  }, [logsFrom, logsTo]);

  const applyLogsPreset = (p: HistoricalPreset | "today") => {
    setLogsPreset(p);
    if (p === "today") {
      setLogsFrom(today);
      setLogsTo(today);
      return;
    }
    if (p === "custom") return;
    const r = resolveCallAnalyticsPresetRange(p);
    setLogsFrom(r.from);
    setLogsTo(r.to);
  };

  const todayMetricsQ = useQuery({
    queryKey: ["call-analytics-metrics", "my-dash-live", today, mappedPhone],
    queryFn: () => {
      const p = new URLSearchParams({ from: today, to: today, preset: "today" });
      if (mappedPhone) p.set("chartAgentPhone", mappedPhone);
      return api<{ agents: MyDashboardAgentMetrics[]; charts: AnalyticsCharts }>(
        `/api/call-analytics/metrics?${p}`,
      );
    },
    enabled: dashTab === "live" && Boolean(mappedPhone),
    staleTime: STALE.operational,
  });

  const histMetricsQ = useQuery({
    queryKey: ["call-analytics-metrics", "my-dash-hist", histPreset, histRange.from, histRange.to, mappedPhone],
    queryFn: () => {
      const p = new URLSearchParams({
        from: histRange.from,
        to: histRange.to,
        preset: histPreset === "custom" ? "custom" : histPreset,
      });
      if (mappedPhone) p.set("chartAgentPhone", mappedPhone);
      return api<{ agents: MyDashboardAgentMetrics[]; charts: AnalyticsCharts }>(
        `/api/call-analytics/metrics?${p}`,
      );
    },
    enabled: dashTab === "historical" && Boolean(mappedPhone),
    staleTime: STALE.operational,
    placeholderData: keepPreviousData,
  });

  const liveAgent = useMemo(() => {
    if (!mappedPhone || !todayMetricsQ.data?.agents) return myAgent;
    return todayMetricsQ.data.agents.find((a) => a.agentPhone === mappedPhone) ?? myAgent;
  }, [mappedPhone, myAgent, todayMetricsQ.data?.agents]);

  const histAgent = useMemo(() => {
    if (!mappedPhone || !histMetricsQ.data?.agents) return null;
    return histMetricsQ.data.agents.find((a) => a.agentPhone === mappedPhone) ?? null;
  }, [histMetricsQ.data?.agents, mappedPhone]);

  const liveMetricsLoading =
    Boolean(mappedPhone) &&
    (todayMetricsQ.isLoading || (todayMetricsQ.isFetching && !todayMetricsQ.data));

  const liveMetricsRefreshing =
    Boolean(mappedPhone) && Boolean(todayMetricsQ.data) && todayMetricsQ.isFetching && !liveMetricsLoading;

  const histMetricsLoading =
    Boolean(mappedPhone) &&
    (histMetricsQ.isLoading || (histMetricsQ.isFetching && !histMetricsQ.data));

  const histMetricsRefreshing =
    Boolean(mappedPhone) && Boolean(histMetricsQ.data) && histMetricsQ.isFetching && !histMetricsLoading;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 border-b border-border pb-2 sm:flex-row sm:items-center sm:justify-between">
        <nav className="flex flex-wrap gap-1.5" aria-label="My dashboard view">
          {(
            [
              { id: "live" as const, label: "Live Today" },
              { id: "historical" as const, label: "Historical Data" },
              { id: "call_logs" as const, label: "Call Logs" },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              aria-pressed={dashTab === mode.id}
              onClick={() => setDashTab(mode.id)}
              className={cn(
                "rounded-lg border px-3.5 py-2 text-sm font-medium motion-safe:transition-colors",
                dashTab === mode.id
                  ? "border-primary bg-primary/10 text-primary shadow-sm"
                  : "border-border text-muted-foreground hover:border-primary/40 hover:bg-muted/40 hover:text-foreground",
              )}
            >
              {mode.label}
            </button>
          ))}
        </nav>
        {mappedPhone ? (
          <div className="flex flex-wrap items-center justify-end gap-2 sm:ml-auto">
            <ExotelAvailabilityToggle appearance="onOff" />
            {showMakeCall ? <CallAnalyticsMakeCallButton dialBlockedReason={dialBlockedReason} /> : null}
          </div>
        ) : null}
      </div>

      {dashTab === "live" ? (
        <>
          <CallAnalyticsMyAgentMetrics
            agent={liveAgent}
            loading={liveMetricsLoading || myAgentMetricsLoading}
            refreshing={liveMetricsRefreshing}
            rangeLabel={`Today (${today})`}
            liveTodayPhone={mappedPhone}
            onDrill={onDrill}
          />
          <CallAnalyticsOpenCallbacksTab
            onDial={onDial}
            canDial={canDial}
            dialBlockedReason={dialBlockedReason}
            dialCooldownExotelIds={dialCooldownExotelIds}
            onOpenCustomerTimeline={onOpenCustomerTimeline}
            canViewTeamCallbacks={canViewTeamCallbacks}
            canManageCallbackAssignments={canManageCallbackAssignments}
            readOnly={readOnly}
          />
        </>
      ) : dashTab === "historical" ? (
        <>
          <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3">
            <Select value={histPreset} onValueChange={(v) => applyHistoricalPreset(v as HistoricalPreset)}>
              <SelectTrigger className="h-9 w-full bg-card md:w-[11rem]">
                <SelectValue>{HISTORICAL_PRESET_LABELS[histPreset]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(HISTORICAL_PRESET_LABELS) as HistoricalPreset[]).map((key) => (
                  <SelectItem key={key} value={key}>
                    {HISTORICAL_PRESET_LABELS[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {histPreset === "custom" ? (
              <>
                <IstDatePicker value={histFrom} onChange={setHistFrom} className="h-9 w-[11rem] bg-card" />
                <span className="text-xs text-muted-foreground">to</span>
                <IstDatePicker value={histTo} onChange={setHistTo} className="h-9 w-[11rem] bg-card" />
              </>
            ) : null}
          </div>
          <CallAnalyticsMyAgentMetrics
            agent={histAgent}
            loading={histMetricsLoading}
            refreshing={histMetricsRefreshing}
            rangeLabel={rangeLabel(histRange.from, histRange.to)}
            onDrill={onDrill}
          />
          <DataRefreshShell refreshing={histMetricsRefreshing} label="Updating charts…">
          <CallAnalyticsCharts
            charts={histMetricsQ.data?.charts}
            onDrill={(key, title, extra) => onDrill?.(key, title, extra)}
            agentPhone={mappedPhone ?? undefined}
          />
          </DataRefreshShell>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-foreground">Call logs</p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8"
              onClick={() => {
                if (histPreset === "custom") {
                  setLogsPreset("custom");
                  setLogsFrom(histRange.from);
                  setLogsTo(histRange.to);
                } else {
                  applyLogsPreset(histPreset);
                }
                setDashTab("call_logs");
              }}
            >
              View call logs for this range
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3">
            <Select
              value={logsPreset}
              onValueChange={(v) => applyLogsPreset(v as HistoricalPreset | "today")}
            >
              <SelectTrigger className="h-9 w-full bg-card md:w-[11rem]">
                <SelectValue>
                  {logsPreset === "today" ? "Today" : HISTORICAL_PRESET_LABELS[logsPreset]}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="today">Today</SelectItem>
                {(Object.keys(HISTORICAL_PRESET_LABELS) as HistoricalPreset[]).map((key) => (
                  <SelectItem key={key} value={key}>
                    {HISTORICAL_PRESET_LABELS[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {logsPreset === "custom" ? (
              <>
                <IstDatePicker value={logsFrom} onChange={setLogsFrom} className="h-9 w-[11rem] bg-card" />
                <span className="text-xs text-muted-foreground">to</span>
                <IstDatePicker value={logsTo} onChange={setLogsTo} className="h-9 w-[11rem] bg-card" />
              </>
            ) : null}
            <p className="text-xs text-muted-foreground md:ml-auto">
              {rangeLabel(logsRange.from, logsRange.to)}
            </p>
          </div>
          <CallAnalyticsMyLogs
            from={logsRange.from}
            to={logsRange.to}
            onDial={onDial}
            canDial={canDial}
            dialBlockedReason={dialBlockedReason}
            dialCooldownExotelIds={dialCooldownExotelIds}
            onOpenCustomerTimeline={onOpenCustomerTimeline}
          />
        </>
      )}
    </div>
  );
}