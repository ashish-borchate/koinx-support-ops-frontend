import { CallAnalyticsMyDay } from "@/components/call-analytics-my-day";
import { CallAnalyticsMyLogs } from "@/components/call-analytics-my-logs";
import {
  CallAnalyticsMyAgentMetrics,
  type MyDashboardAgentMetrics,
} from "@/components/call-analytics-my-agent-metrics";
import { CallAnalyticsOpenCallbackQueue } from "@/components/call-analytics-open-callback-queue";

export function CallAnalyticsMyDashboard({
  from,
  to,
  rangeLabel,
  hubUserName,
  myAgent,
  myAgentMetricsLoading,
  onDial,
  canDial,
  dialBlockedReason,
  dialCooldownExotelIds,
  onOpenCustomerTimeline,
  onDrill,
  onViewTeamOpenCallbacks,
}: {
  from: string;
  to: string;
  rangeLabel: string;
  hubUserName?: string | null;
  myAgent: MyDashboardAgentMetrics | null;
  myAgentMetricsLoading: boolean;
  onDial: (exotelId: string) => void;
  canDial: boolean;
  dialBlockedReason?: string | null;
  dialCooldownExotelIds?: Set<string>;
  onOpenCustomerTimeline: (phone: string) => void;
  onDrill?: (key: string, title: string, extra?: { agentPhone?: string }) => void;
  onViewTeamOpenCallbacks?: () => void;
}) {
  return (
    <div className="space-y-6">
      <CallAnalyticsMyDay
        variant="dashboard"
        hubUserName={hubUserName}
        onDial={onDial}
        canDial={canDial}
        dialBlockedReason={dialBlockedReason}
        dialCooldownExotelIds={dialCooldownExotelIds}
      />

      <CallAnalyticsOpenCallbackQueue
        onDial={onDial}
        canDial={canDial}
        dialBlockedReason={dialBlockedReason}
        dialCooldownExotelIds={dialCooldownExotelIds}
        onViewTeamQueue={onViewTeamOpenCallbacks}
      />

      <CallAnalyticsMyAgentMetrics
        agent={myAgent}
        loading={myAgentMetricsLoading}
        rangeLabel={rangeLabel}
        onDrill={onDrill}
      />

      <CallAnalyticsMyLogs
        from={from}
        to={to}
        onDial={onDial}
        canDial={canDial}
        dialBlockedReason={dialBlockedReason}
        dialCooldownExotelIds={dialCooldownExotelIds}
        onOpenCustomerTimeline={onOpenCustomerTimeline}
      />
    </div>
  );
}