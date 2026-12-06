import { CallAnalyticsMyDay } from "@/components/call-analytics-my-day";
import { CallAnalyticsMyLogs } from "@/components/call-analytics-my-logs";
import { SectionHeader } from "@/components/bits";

export function CallAnalyticsMyDashboard({
  from,
  to,
  onDial,
  canDial,
  dialBlockedReason,
  dialCooldownExotelIds,
  onOpenCustomerTimeline,
}: {
  from: string;
  to: string;
  onDial: (exotelId: string) => void;
  canDial: boolean;
  dialBlockedReason?: string | null;
  dialCooldownExotelIds?: Set<string>;
  onOpenCustomerTimeline: (phone: string) => void;
}) {
  return (
    <div className="space-y-6">
      <CallAnalyticsMyDay
        variant="dashboard"
        onDial={onDial}
        canDial={canDial}
        dialBlockedReason={dialBlockedReason}
        dialCooldownExotelIds={dialCooldownExotelIds}
      />
      <section className="space-y-3">
        <SectionHeader title="My call logs" className="mb-0" />
        <p className="text-xs text-muted-foreground">
          Calls on your mapped Exotel line for {from === to ? from : `${from} – ${to}`}.
        </p>
        <CallAnalyticsMyLogs
          from={from}
          to={to}
          onDial={onDial}
          canDial={canDial}
          dialBlockedReason={dialBlockedReason}
          dialCooldownExotelIds={dialCooldownExotelIds}
          onOpenCustomerTimeline={onOpenCustomerTimeline}
        />
      </section>
    </div>
  );
}