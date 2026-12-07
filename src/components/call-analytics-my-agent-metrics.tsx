import { DataRefreshShell, LoadingBlock, SectionHeader } from "@/components/bits";
import { CallAnalyticsMetricCard, type MetricTrend } from "@/components/call-analytics-metric-card";
import { formatNumber } from "@/lib/format";

export type MyDashboardAgentMetrics = {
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
};

function fmtDuration(sec: number) {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

function fmtRate(v: number | null) {
  return v != null ? `${v}%` : "—";
}

type DrillFn = (key: string, title: string, extra?: { agentPhone?: string }) => void;

function LiveTodayMetricsHeader({ phone }: { phone: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white shadow-sm">
        Live Today
        <span className="font-mono font-medium tabular-nums">{phone}</span>
      </span>
    </div>
  );
}

export function CallAnalyticsMyAgentMetrics({
  agent,
  loading,
  refreshing,
  rangeLabel,
  onDrill,
  liveTodayPhone,
}: {
  agent: MyDashboardAgentMetrics | null;
  loading: boolean;
  refreshing?: boolean;
  rangeLabel: string;
  onDrill?: DrillFn;
  /** When set, replaces the "My call metrics" title with the green Live Today pill + number. */
  liveTodayPhone?: string | null;
}) {
  if (loading) return <LoadingBlock page label="Loading your call metrics…" />;

  return (
    <DataRefreshShell refreshing={Boolean(refreshing)} label="Updating your metrics…">
    <section className="space-y-3 rounded-lg border bg-card p-4">
      {liveTodayPhone ? (
        <LiveTodayMetricsHeader phone={liveTodayPhone} />
      ) : (
        <>
          <SectionHeader title="My call metrics" className="mb-0" />
          <p className="text-xs text-muted-foreground">
            {agent
              ? `${agent.agentName || agent.agentPhone} · ${rangeLabel}`
              : "Map your Exotel number to see your metrics for the selected date range."}
          </p>
        </>
      )}
      {!agent ? (
        <p className="text-sm text-muted-foreground">Ask an admin to map your Exotel number.</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <CallAnalyticsMetricCard
            label="Total calls"
            value={formatNumber(agent.totalCalls, 0)}
            trend={agent.trends?.totalCalls}
            definition="All legs attributed to this agent."
            formula="count(agent legs)"
            onDrill={onDrill ? () => onDrill("agent_total_calls", "Total calls", { agentPhone: agent.agentPhone }) : undefined}
          />
          <CallAnalyticsMetricCard
            label="Inbound received"
            value={formatNumber(agent.callsReceived, 0)}
            trend={agent.trends?.callsReceived}
            definition="Inbound routed to agent (answered + missed)."
            formula="count(inbound to agent)"
            onDrill={
              onDrill ? () => onDrill("agent_calls_received", "Inbound received", { agentPhone: agent.agentPhone }) : undefined
            }
          />
          <CallAnalyticsMetricCard
            label="Inbound answered"
            value={formatNumber(agent.callsAnswered, 0)}
            trend={agent.trends?.callsAnswered}
            definition="Connected inbound for the agent."
            formula="count(inbound connected)"
            onDrill={
              onDrill ? () => onDrill("agent_calls_answered", "Inbound answered", { agentPhone: agent.agentPhone }) : undefined
            }
          />
          <CallAnalyticsMetricCard
            label="Outbound calls"
            value={formatNumber(agent.outbound, 0)}
            trend={agent.trends?.outbound}
            definition="Outbound placed by the agent."
            formula="count(outbound)"
            onDrill={onDrill ? () => onDrill("agent_outbound", "Outbound calls", { agentPhone: agent.agentPhone }) : undefined}
          />
          <CallAnalyticsMetricCard
            label="Missed calls"
            value={formatNumber(agent.missed, 0)}
            trend={agent.trends?.missed}
            definition="Inbound missed-call rows for this agent."
            formula="count(inbound missed-call for agent)"
            onDrill={onDrill ? () => onDrill("agent_missed", "Missed calls", { agentPhone: agent.agentPhone }) : undefined}
          />
          <CallAnalyticsMetricCard
            label="Open callbacks"
            value={formatNumber(agent.openCallbacks, 0)}
            trend={agent.trends?.openCallbacks}
            definition="Agent's missed calls still open."
            formula="missed AND teamCallback=false"
            alert={agent.openCallbacks > 0}
            onDrill={
              onDrill ? () => onDrill("agent_open_callbacks", "Open callbacks", { agentPhone: agent.agentPhone }) : undefined
            }
          />
          <CallAnalyticsMetricCard
            label="Callbacks done"
            value={formatNumber(agent.callbacksByAgent, 0)}
            trend={agent.trends?.callbacksByAgent}
            definition="Misses where this agent earned callback credit."
            formula="agentCallback=true"
            onDrill={
              onDrill ? () => onDrill("agent_callbacks_by_agent", "Callbacks done", { agentPhone: agent.agentPhone }) : undefined
            }
          />
          <CallAnalyticsMetricCard
            label="Inbound answer rate"
            value={fmtRate(agent.inboundAnswerRate)}
            trend={agent.trends?.inboundAnswerRate}
            definition="Answered vs received inbound."
            formula="answered / received"
          />
          <CallAnalyticsMetricCard
            label="Outbound answer rate"
            value={fmtRate(agent.outboundConnectRate)}
            trend={agent.trends?.outboundConnectRate}
            definition="Outbound that connected."
            formula="connected outbound / outbound"
            onDrill={
              onDrill ? () => onDrill("agent_outbound_connected", "Outbound connected", { agentPhone: agent.agentPhone }) : undefined
            }
          />
          <CallAnalyticsMetricCard
            label="Missed closed by teammate"
            value={formatNumber(agent.missedClosedByTeammate, 0)}
            trend={agent.trends?.missedClosedByTeammate}
            definition="Your miss closed by another agent same day."
            formula="teamCallback AND NOT agentCallback"
            onDrill={
              onDrill
                ? () => onDrill("agent_missed_closed_by_teammate", "Closed by teammate", { agentPhone: agent.agentPhone })
                : undefined
            }
          />
          <CallAnalyticsMetricCard
            label="Avg time to callback"
            value={agent.avgTimeToCallbackSec != null ? fmtDuration(agent.avgTimeToCallbackSec) : "—"}
            trend={agent.trends?.avgTimeToCallbackSec}
            definition="Average time from miss to agent's closing outbound."
            formula="avg(timeToCallbackSec)"
          />
          <CallAnalyticsMetricCard
            label="Avg talk time"
            value={agent.avgTalkTimeSec != null ? fmtDuration(agent.avgTalkTimeSec) : "—"}
            trend={agent.trends?.avgTalkTimeSec}
            definition="Average on connected calls."
            formula="sum(talk)/connected"
            onDrill={
              onDrill ? () => onDrill("agent_avg_talk_time", "Connected calls", { agentPhone: agent.agentPhone }) : undefined
            }
          />
          <CallAnalyticsMetricCard
            label="Short calls"
            value={agent.shortCallsAvailable ? formatNumber(agent.shortCalls, 0) : "Available after CSV upload"}
            trend={agent.shortCallsAvailable ? agent.trends?.shortCalls : undefined}
            definition="Inbound connected under 30s where agent hung up (DisconnectedBy=Callee)."
            formula="requires CSV DisconnectedBy"
            onDrill={
              agent.shortCallsAvailable && onDrill
                ? () => onDrill("agent_short_calls", "Short calls", { agentPhone: agent.agentPhone })
                : undefined
            }
          />
        </div>
      )}
    </section>
    </DataRefreshShell>
  );
}