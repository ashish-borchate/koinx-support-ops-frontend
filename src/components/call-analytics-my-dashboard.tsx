import { CallAnalyticsMyDay } from "@/components/call-analytics-my-day";
import { CallAnalyticsMyLogs } from "@/components/call-analytics-my-logs";
import {
  CallAnalyticsMyAgentMetrics,
  type MyDashboardAgentMetrics,
} from "@/components/call-analytics-my-agent-metrics";
import { ExotelPresenceInline, type PresenceAgent } from "@/components/call-analytics-exotel-presence";

export function CallAnalyticsMyDashboard({
  from,
  to,
  rangeLabel,
  hubUserName,
  myAgent,
  myAgentMetricsLoading,
  exotelPresence,
  presenceAsOf,
  onDial,
  canDial,
  dialBlockedReason,
  dialCooldownExotelIds,
  onOpenCustomerTimeline,
  onDrill,
}: {
  from: string;
  to: string;
  rangeLabel: string;
  hubUserName?: string | null;
  myAgent: MyDashboardAgentMetrics | null;
  myAgentMetricsLoading: boolean;
  exotelPresence?: PresenceAgent | null;
  presenceAsOf?: string;
  onDial: (exotelId: string) => void;
  canDial: boolean;
  dialBlockedReason?: string | null;
  dialCooldownExotelIds?: Set<string>;
  onOpenCustomerTimeline: (phone: string) => void;
  onDrill?: (key: string, title: string, extra?: { agentPhone?: string }) => void;
}) {
  return (
    <div className="space-y-6">
      {exotelPresence ? (
        <div className="rounded-lg border bg-card px-4 py-2 text-sm">
          <ExotelPresenceInline agent={exotelPresence} />
          {presenceAsOf ? (
            <p className="mt-1 text-[11px] text-muted-foreground">
              Exotel presence as of{" "}
              {new Date(presenceAsOf).toLocaleString("en-IN", {
                timeZone: "Asia/Kolkata",
                hour: "numeric",
                minute: "2-digit",
                second: "2-digit",
                hour12: true,
              })}
            </p>
          ) : null}
        </div>
      ) : null}
      <CallAnalyticsMyDay
        variant="dashboard"
        hubUserName={hubUserName}
        onDial={onDial}
        canDial={canDial}
        dialBlockedReason={dialBlockedReason}
        dialCooldownExotelIds={dialCooldownExotelIds}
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