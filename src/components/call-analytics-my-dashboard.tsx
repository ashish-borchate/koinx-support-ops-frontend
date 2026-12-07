import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { CallAnalyticsMyDay } from "@/components/call-analytics-my-day";
import { CallAnalyticsMyLogs } from "@/components/call-analytics-my-logs";
import {
  CallAnalyticsMyAgentMetrics,
  type MyDashboardAgentMetrics,
} from "@/components/call-analytics-my-agent-metrics";
import { CallAnalyticsOpenCallbacksTab } from "@/components/call-analytics-open-callbacks-tab";
import { CallAnalyticsCharts, type AnalyticsCharts } from "@/components/call-analytics-charts";
import { IstDatePicker } from "@/components/ui/ist-date-picker";
import { api } from "@/lib/api";
import { addDays } from "@/lib/format";
import { STALE } from "@/lib/query-client";

function calendarDateIst(d = new Date()) {
  return new Date(d.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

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
}: {
  mappedPhone: string | null;
  myAgent: MyDashboardAgentMetrics | null;
  myAgentMetricsLoading: boolean;
  onDial: (exotelId: string) => void;
  canDial: boolean;
  dialBlockedReason?: string | null;
  dialCooldownExotelIds?: Set<string>;
  onOpenCustomerTimeline: (phone: string) => void;
  onDrill?: (key: string, title: string, extra?: { agentPhone?: string }) => void;
}) {
  const [dashTab, setDashTab] = useState<"live" | "historical">("live");
  const today = calendarDateIst();
  const [histFrom, setHistFrom] = useState(() => addDays(today, -6));
  const [histTo, setHistTo] = useState(() => today);

  const histRange = useMemo(() => {
    return histFrom <= histTo ? { from: histFrom, to: histTo } : { from: histTo, to: histFrom };
  }, [histFrom, histTo]);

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
    queryKey: ["call-analytics-metrics", "my-dash-hist", histRange.from, histRange.to, mappedPhone],
    queryFn: () => {
      const p = new URLSearchParams({
        from: histRange.from,
        to: histRange.to,
        preset: histRange.from === histRange.to ? "custom" : "custom",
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

  const histMetricsLoading =
    Boolean(mappedPhone) &&
    (histMetricsQ.isLoading || (histMetricsQ.isFetching && !histMetricsQ.data));

  return (
    <div className="space-y-6">
      <nav className="flex flex-wrap gap-1.5 border-b border-border pb-2" aria-label="My dashboard view">
        {(
          [
            { id: "live" as const, label: "Live Today" },
            { id: "historical" as const, label: "Historical Data" },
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

      {dashTab === "live" ? (
        <>
          <CallAnalyticsMyDay
            variant="dashboard"
            liveAgentSummary={liveAgent}
            onDial={onDial}
            canDial={canDial}
            dialBlockedReason={dialBlockedReason}
            dialCooldownExotelIds={dialCooldownExotelIds}
          />
          <CallAnalyticsMyAgentMetrics
            agent={liveAgent}
            loading={liveMetricsLoading || myAgentMetricsLoading}
            rangeLabel={`Today (${today})`}
            onDrill={onDrill}
          />
          <CallAnalyticsOpenCallbacksTab
            onDial={onDial}
            canDial={canDial}
            dialBlockedReason={dialBlockedReason}
            dialCooldownExotelIds={dialCooldownExotelIds}
            onOpenCustomerTimeline={onOpenCustomerTimeline}
          />
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2 rounded-lg border bg-card p-3">
            <div>
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">From</p>
              <IstDatePicker value={histFrom} onChange={setHistFrom} className="h-9 w-[11rem] bg-card" />
            </div>
            <div>
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">To</p>
              <IstDatePicker value={histTo} onChange={setHistTo} className="h-9 w-[11rem] bg-card" />
            </div>
          </div>
          <CallAnalyticsMyAgentMetrics
            agent={histAgent}
            loading={histMetricsLoading}
            rangeLabel={rangeLabel(histRange.from, histRange.to)}
            onDrill={onDrill}
          />
          <CallAnalyticsCharts
            charts={histMetricsQ.data?.charts}
            onDrill={(key, title, extra) => onDrill?.(key, title, extra)}
            agentPhone={mappedPhone ?? undefined}
          />
          <CallAnalyticsMyLogs
            from={histRange.from}
            to={histRange.to}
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