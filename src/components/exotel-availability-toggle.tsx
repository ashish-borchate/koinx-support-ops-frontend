import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { STALE } from "@/lib/query-client";

type PresenceAgentRow = {
  hubUserId: string;
  hubUserName: string;
  agentPhone: string;
  deviceOn: boolean;
};

type AvailabilityResponse = {
  ok: true;
  available: boolean;
  deviceOn: boolean;
  state: string;
  stateLabel: string;
  openCallbacksAssigned: number;
};

export function ExotelAvailabilityToggle({
  hubUserId,
  agentName,
  agentPhone,
  compact,
  appearance = "button",
  className,
}: {
  hubUserId?: string;
  agentName?: string;
  agentPhone?: string;
  compact?: boolean;
  appearance?: "button" | "onOff" | "headerSwitch";
  className?: string;
}) {
  const { effective, viewAs } = useAuth();
  const queryClient = useQueryClient();
  const selfId = effective?.id;
  const targetId = hubUserId ?? selfId;
  const forOther = Boolean(hubUserId && hubUserId !== selfId);
  const readOnly = Boolean(viewAs);

  const mappedPhoneQ = useQuery({
    queryKey: ["call-analytics-mapped-phone"],
    queryFn: () =>
      api<{ canClickToCall: boolean; exotelDeviceOn: boolean | null }>("/api/call-analytics/me/mapped-phone"),
    enabled: !forOther && Boolean(selfId),
    staleTime: 30_000,
  });
  const teamPresenceQ = useQuery({
    queryKey: ["call-analytics-presence", "", ""],
    queryFn: () => api<{ agents: PresenceAgentRow[] }>("/api/call-analytics/presence"),
    enabled: forOther && Boolean(hubUserId),
    staleTime: STALE.operational,
  });
  const otherAgent = useMemo(
    () => teamPresenceQ.data?.agents.find((a) => a.hubUserId === hubUserId),
    [hubUserId, teamPresenceQ.data?.agents],
  );
  const deviceOn = forOther ? otherAgent?.deviceOn : mappedPhoneQ.data?.exotelDeviceOn;
  const hasMap = forOther ? Boolean(otherAgent) : Boolean(mappedPhoneQ.data?.canClickToCall);

  const [optimisticOn, setOptimisticOn] = useState<boolean | null>(null);
  const shownOn = optimisticOn ?? Boolean(deviceOn);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingAvailable, setPendingAvailable] = useState<boolean | null>(null);
  const [openCallbacksWarn, setOpenCallbacksWarn] = useState(0);

  useEffect(() => {
    setOptimisticOn(null);
  }, [deviceOn]);

  const returnCallbacksM = useMutation({
    mutationFn: () =>
      api<{ ok: true; returned: number }>("/api/call-analytics/presence/availability/return-callbacks", {
        method: "POST",
        body: JSON.stringify({}),
      }),
  });

  const mutation = useMutation({
    mutationFn: (available: boolean) =>
      api<AvailabilityResponse>("/api/call-analytics/presence/availability", {
        method: "POST",
        body: JSON.stringify({
          available,
          ...(forOther && hubUserId ? { userId: hubUserId } : {}),
        }),
      }),
    onMutate: (available) => {
      setOptimisticOn(available);
    },
    onSuccess: (data) => {
      setOptimisticOn(null);
      void queryClient.invalidateQueries({ queryKey: ["call-analytics-presence"] });
      void queryClient.invalidateQueries({ queryKey: ["call-analytics-mapped-phone"] });
      void queryClient.invalidateQueries({ queryKey: ["call-analytics-my-day"] });
      const who = forOther ? agentName || "Agent" : "You";
      toast.success(
        forOther
          ? `${who} is ${data.available ? "online" : "offline"} on Exotel`
          : data.available
            ? "You are online on Exotel"
            : "You are offline on Exotel",
      );
    },
    onError: (error: Error) => {
      setOptimisticOn(null);
      toast.error(error.message || "Could not update Exotel availability");
    },
  });

  if (!targetId || !hasMap) return null;

  const label = shownOn ? "Online on Exotel" : "Offline on Exotel";
  const actionLabel = shownOn ? "Go offline" : "Go online";

  const runToggle = (available: boolean) => {
    if (readOnly || mutation.isPending) return;
    mutation.mutate(available);
  };

  const requestToggle = (nextOn: boolean) => {
    if (readOnly || mutation.isPending) return;
    if (forOther) {
      setPendingAvailable(nextOn);
      setConfirmOpen(true);
      return;
    }
    if (!nextOn) {
      const count =
        queryClient.getQueryData<{ openCallbacksCount?: number }>(["call-analytics-my-day"])?.openCallbacksCount ?? 0;
      if (count > 0) {
        setOpenCallbacksWarn(count);
        setPendingAvailable(false);
        setConfirmOpen(true);
        return;
      }
    }
    runToggle(nextOn);
  };

  const confirmBody = () => {
    if (forOther && pendingAvailable != null) {
      const name = agentName || agentPhone || "this agent";
      return pendingAvailable
        ? `Set ${name} online on Exotel?`
        : `Set ${name} offline on Exotel?`;
    }
    if (openCallbacksWarn > 0) {
      return `You have ${openCallbacksWarn} open callback${openCallbacksWarn === 1 ? "" : "s"} assigned to you. Call them back, or return them to the team queue before going offline.`;
    }
    return "";
  };

  return (
    <>
      <div className={cn("flex items-center gap-2", className)}>
        {appearance === "headerSwitch" ? (
          <button
            type="button"
            role="switch"
            aria-checked={shownOn}
            disabled={readOnly || mutation.isPending || !hasMap}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-full border border-border bg-card pl-1 pr-3 text-xs font-medium shadow-sm",
              readOnly && "opacity-60",
            )}
            onClick={() => requestToggle(!shownOn)}
          >
            <span
              className={cn(
                "relative inline-flex h-7 w-12 shrink-0 rounded-full transition-colors",
                shownOn ? "bg-emerald-500/90" : "bg-muted",
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 size-6 rounded-full bg-white shadow transition-transform",
                  shownOn ? "translate-x-[1.35rem]" : "translate-x-0.5",
                )}
              />
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className={cn("size-2 rounded-full", shownOn ? "bg-emerald-500" : "bg-muted-foreground/50")}
                aria-hidden
              />
              {shownOn ? "Online" : "Offline"}
            </span>
          </button>
        ) : appearance === "onOff" ? (
          <div
            className="inline-flex h-9 items-center rounded-lg border border-border bg-muted/40 p-0.5"
            role="group"
            aria-label="Exotel availability"
          >
            <Button
              type="button"
              size="sm"
              variant={shownOn ? "default" : "ghost"}
              className="h-8 rounded-md px-3 text-xs font-semibold"
              disabled={readOnly || mutation.isPending}
              onClick={() => requestToggle(true)}
            >
              On
            </Button>
            <Button
              type="button"
              size="sm"
              variant={!shownOn ? "secondary" : "ghost"}
              className="h-8 rounded-md px-3 text-xs font-semibold"
              disabled={readOnly || mutation.isPending}
              onClick={() => requestToggle(false)}
            >
              Off
            </Button>
          </div>
        ) : (
          <>
            <Button
              type="button"
              size="sm"
              variant={shownOn ? "secondary" : "outline"}
              className={cn("h-8", !compact && "min-w-[7.5rem]")}
              disabled={readOnly || mutation.isPending}
              onClick={() => requestToggle(!shownOn)}
            >
              {mutation.isPending ? "Updating…" : actionLabel}
            </Button>
            {!compact ? <span className="text-xs text-muted-foreground">{label}</span> : null}
          </>
        )}
      </div>
      <Dialog
        open={confirmOpen}
        onOpenChange={(open) => {
          setConfirmOpen(open);
          if (!open) {
            setPendingAvailable(null);
            setOpenCallbacksWarn(0);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{forOther ? "Change Exotel availability" : "Go offline on Exotel?"}</DialogTitle>
            <DialogDescription>{confirmBody()}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            {openCallbacksWarn > 0 && !forOther ? (
              <>
                <Button type="button" variant="secondary" asChild>
                  <Link to="/call-analytics" onClick={() => setConfirmOpen(false)}>
                    Call now
                  </Link>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={returnCallbacksM.isPending}
                  onClick={async () => {
                    await returnCallbacksM.mutateAsync();
                    void queryClient.invalidateQueries({ queryKey: ["call-analytics-my-day"] });
                    if (pendingAvailable != null) runToggle(pendingAvailable);
                    setConfirmOpen(false);
                  }}
                >
                  Return to queue & go offline
                </Button>
              </>
            ) : (
              <Button
                type="button"
                onClick={() => {
                  if (pendingAvailable != null) runToggle(pendingAvailable);
                  setConfirmOpen(false);
                }}
              >
                Confirm
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}