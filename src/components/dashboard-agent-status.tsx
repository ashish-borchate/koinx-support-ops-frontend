import { useState } from "react";
import { Activity } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CallAnalyticsExotelStatusSheet } from "@/components/call-analytics-exotel-status-sheet";
import { canToggleOthersExotelAvailability } from "@/lib/exotel-availability-access";
import { useAuth } from "@/lib/auth";

/** Dashboard control: live Exotel availability + supervisor toggles (Admin / Supervisor / Senior Agent). */
export function DashboardAgentStatusControl() {
  const { effective, can } = useAuth();
  const [open, setOpen] = useState(false);
  const allowed = canToggleOthersExotelAvailability(effective?.roleKey);
  const presenceEnabled =
    allowed && (can("call_analytics.view_team") || can("support_analytics.sync"));

  if (!allowed) return null;

  return (
    <>
      <Button type="button" variant="outline" size="sm" className="h-9 gap-1.5" onClick={() => setOpen(true)}>
        <Activity className="size-3.5" />
        Agent status
      </Button>
      <CallAnalyticsExotelStatusSheet
        open={open}
        onOpenChange={setOpen}
        context="team"
        agents={[]}
        presenceEnabled={presenceEnabled}
      />
    </>
  );
}