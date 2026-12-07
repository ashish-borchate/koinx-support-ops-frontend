import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth";
import { canToggleOthersExotelAvailability } from "@/lib/exotel-availability-access";
import { Activity } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  ExotelAgentPresenceDay,
  ExotelPresenceInline,
  ExotelTeamAvailabilityPanel,
  useCallAnalyticsPresence,
} from "@/components/call-analytics-exotel-presence";

export function CallAnalyticsExotelStatusButton({
  onClick,
  className,
}: {
  onClick: () => void;
  className?: string;
}) {
  return (
    <Button type="button" variant="default" size="sm" className={cn("h-9 gap-1.5", className)} onClick={onClick}>
      <Activity className="size-3.5" />
      Exotel status
    </Button>
  );
}

export function CallAnalyticsExotelStatusSheet({
  open,
  onOpenChange,
  context,
  agents,
  initialAgentPhone,
  presenceEnabled,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  context: "team" | "agent";
  agents: Array<{ agentPhone: string; agentName: string }>;
  initialAgentPhone?: string;
  presenceEnabled: boolean;
}) {
  const [pickPhone, setPickPhone] = useState(initialAgentPhone ?? "");

  useEffect(() => {
    if (open && initialAgentPhone) setPickPhone(initialAgentPhone);
  }, [open, initialAgentPhone]);

  const { effective } = useAuth();
  const canToggleOthers = canToggleOthersExotelAvailability(effective?.roleKey);
  const listQ = useCallAnalyticsPresence({ enabled: presenceEnabled && open });
  const agentQ = useCallAnalyticsPresence({
    enabled: presenceEnabled && open && Boolean(pickPhone),
    agentPhone: pickPhone,
  });

  const presenceAgents = listQ.data?.agents ?? [];
  const selectedPresence = useMemo(
    () => presenceAgents.find((a) => a.agentPhone === pickPhone),
    [pickPhone, presenceAgents],
  );

  const sortedAgents = useMemo(
    () => [...agents].sort((a, b) => a.agentName.localeCompare(b.agentName)),
    [agents],
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-[50vw] min-w-[720px] max-w-[1000px] flex-col gap-0 p-0 sm:max-w-[1000px]"
      >
        <SheetHeader className="border-b px-4 py-3 pr-12">
          <SheetTitle className="text-base">Exotel agent status</SheetTitle>
          <p className="text-xs font-normal text-muted-foreground">
            Live availability from Exotel CCM · polled while Call Analytics is open
          </p>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {listQ.isLoading ? <p className="text-sm text-muted-foreground">Loading presence…</p> : null}
          {listQ.data ? (
            <ExotelTeamAvailabilityPanel
              agents={listQ.data.agents}
              asOf={listQ.data.asOf}
              canToggleOthers={canToggleOthers}
            />
          ) : null}

          <div className="space-y-2 border-t pt-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Agent detail</p>
            <Select value={pickPhone || undefined} onValueChange={setPickPhone}>
              <SelectTrigger className="h-9 bg-card">
                <SelectValue placeholder="Choose an agent" />
              </SelectTrigger>
              <SelectContent>
                {sortedAgents.map((a) => (
                  <SelectItem key={a.agentPhone} value={a.agentPhone}>
                    {a.agentName} · {a.agentPhone}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {context === "agent" && !pickPhone && initialAgentPhone ? (
              <Button type="button" size="sm" variant="secondary" className="h-8" onClick={() => setPickPhone(initialAgentPhone)}>
                Use selected agent
              </Button>
            ) : null}
          </div>

          {pickPhone && selectedPresence ? (
            <div className="space-y-2">
              <ExotelPresenceInline agent={selectedPresence} />
              <ExotelAgentPresenceDay
                daily={agentQ.data?.daily}
                asOf={agentQ.data?.asOf ?? listQ.data?.asOf ?? new Date().toISOString()}
              />
            </div>
          ) : pickPhone ? (
            <p className="text-sm text-muted-foreground">No Exotel map for this agent number.</p>
          ) : (
            <p className="text-sm text-muted-foreground">Select an agent to see today&apos;s status log and timeline.</p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}