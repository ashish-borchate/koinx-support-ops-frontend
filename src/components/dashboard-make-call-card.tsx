import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Phone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  checkManualDialPreconditions,
  type DialOptions,
  FALLBACK_CALLER_OPTIONS,
  ManualDialCallerIdSelect,
  placeManualOutboundCall,
} from "@/components/call-analytics-make-call-dialog";
import { ExotelBusyBeforeCallDialog } from "@/components/exotel-busy-before-call-dialog";
import { ExotelGoOnlineBeforeCallDialog } from "@/components/exotel-go-online-before-call-dialog";
import { api } from "@/lib/api";
import {
  isValidCustomerPhoneInput,
  MANUAL_DIAL_LAST_CALLER_ID_KEY,
  manualDialBlockedReasonMessage,
  resolveStoredCallerId,
} from "@/lib/manual-dial";
import { STALE } from "@/lib/query-client";

export function DashboardMakeCallCard({ dialBlockedReason }: { dialBlockedReason?: string | null }) {
  const [to, setTo] = useState("");
  const [callerId, setCallerId] = useState("");
  const [goOnlineOpen, setGoOnlineOpen] = useState(false);
  const [busyOpen, setBusyOpen] = useState(false);

  const optionsQ = useQuery({
    queryKey: ["call-analytics-mapped-phone"],
    queryFn: () => api<DialOptions>("/api/call-analytics/me/mapped-phone"),
    staleTime: STALE.operational,
  });

  const callerOptions =
    optionsQ.data?.callerIdOptions?.length ? optionsQ.data.callerIdOptions : FALLBACK_CALLER_OPTIONS;

  useEffect(() => {
    if (!optionsQ.data) return;
    const stored =
      typeof localStorage !== "undefined" ? localStorage.getItem(MANUAL_DIAL_LAST_CALLER_ID_KEY) : null;
    setCallerId(resolveStoredCallerId(stored, callerOptions, optionsQ.data.defaultCallerId ?? null));
  }, [optionsQ.data, callerOptions]);

  const dialM = useMutation({
    mutationFn: () => {
      const selectedOption = callerOptions.find((o) => o.phone === callerId);
      const lineLabel = selectedOption?.label ?? callerId;
      return placeManualOutboundCall({ to: to.trim(), callerId, lineLabel });
    },
    onSuccess: () => setTo(""),
    onError: (e: Error) => toast.error(e.message),
  });

  const blockedMsg = manualDialBlockedReasonMessage(dialBlockedReason, optionsQ.data?.canClickToCall);
  const canDial = optionsQ.data?.canClickToCall && !dialBlockedReason;
  const phoneOk = isValidCustomerPhoneInput(to);

  const attemptCall = () => {
    if (!canDial || !callerId || !phoneOk) return;
    const pre = checkManualDialPreconditions(optionsQ.data);
    if (!pre.ok) {
      if (pre.block === "offline") setGoOnlineOpen(true);
      else setBusyOpen(true);
      return;
    }
    dialM.mutate();
  };

  return (
    <section className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-card)]">
      <div className="mb-3 flex items-center gap-2">
        <Phone className="size-4 text-primary" aria-hidden />
        <h2 className="text-sm font-semibold text-foreground">Make a call</h2>
      </div>

      {blockedMsg ? (
        <p className="text-sm text-muted-foreground">{blockedMsg}</p>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1 space-y-1.5">
            <Label htmlFor="dashboard-make-call-to" className="text-xs">
              Customer number
            </Label>
            <Input
              id="dashboard-make-call-to"
              className="h-9 bg-card"
              placeholder="10-digit or +91"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              autoComplete="tel"
            />
          </div>
          <div className="min-w-[10rem] flex-1 sm:max-w-xs">
            <ManualDialCallerIdSelect
              id="dashboard-make-call-from"
              callerId={callerId}
              onCallerIdChange={setCallerId}
              callerOptions={callerOptions}
              compact
            />
          </div>
          <Button
            type="button"
            className="h-9 shrink-0 gap-1.5 sm:w-auto"
            disabled={dialM.isPending || !phoneOk || !callerId}
            onClick={attemptCall}
          >
            <Phone className="size-3.5" />
            {dialM.isPending ? "Dialing…" : "Call"}
          </Button>
        </div>
      )}

      <ExotelGoOnlineBeforeCallDialog
        open={goOnlineOpen}
        onOpenChange={setGoOnlineOpen}
        onWentOnline={() => {
          if (phoneOk && callerId) dialM.mutate();
        }}
      />
      <ExotelBusyBeforeCallDialog open={busyOpen} onOpenChange={setBusyOpen} />
    </section>
  );
}