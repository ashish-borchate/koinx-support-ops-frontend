import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Phone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { ExotelGoOnlineBeforeCallDialog } from "@/components/exotel-go-online-before-call-dialog";
import { ExotelBusyBeforeCallDialog } from "@/components/exotel-busy-before-call-dialog";
import {
  buildOutboundDialBody,
  isValidCustomerPhoneInput,
  MANUAL_DIAL_LAST_CALLER_ID_KEY,
  manualDialBlockReason,
  manualDialBlockedReasonMessage,
  maskPhoneForDialToast,
  resolveStoredCallerId,
} from "@/lib/manual-dial";

export type CallerIdOption = { phone: string; label: string };

export type DialOptions = {
  agentPhone: string | null;
  phone?: string | null;
  canClickToCall: boolean;
  exotelDeviceOn?: boolean | null;
  exotelPresenceState?: string | null;
  callerIds: string[];
  callerIdOptions: CallerIdOption[];
  defaultCallerId: string | null;
};

export function formatExoPhoneDisplay(phone: string) {
  const d = phone.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("0")) {
    return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  }
  if (d.length === 10) return d;
  return phone;
}

export const FALLBACK_CALLER_OPTIONS: CallerIdOption[] = [
  { phone: "08068507873", label: "Support Number" },
  { phone: "07314853324", label: "Sales Number - DO NOT USE" },
  { phone: "08047285672", label: "Sales Number - use this" },
];

export function checkManualDialPreconditions(
  options: Pick<DialOptions, "exotelDeviceOn" | "exotelPresenceState"> | null | undefined,
): { ok: true } | { ok: false; block: "offline" | "on_call" } {
  const block = manualDialBlockReason({
    exotelDeviceOn: options?.exotelDeviceOn,
    exotelPresenceState: options?.exotelPresenceState,
  });
  if (block) return { ok: false, block };
  return { ok: true };
}

export async function placeManualOutboundCall(input: {
  to: string;
  callerId: string;
  lineLabel: string;
}) {
  const body = buildOutboundDialBody(input.to, input.callerId);
  await api<{ connectSid: string }>("/api/call-analytics/dial/outbound", {
    method: "POST",
    body: JSON.stringify(body),
  });
  try {
    localStorage.setItem(MANUAL_DIAL_LAST_CALLER_ID_KEY, input.callerId);
  } catch {
    /* ignore */
  }
  toast.success(`Calling ${maskPhoneForDialToast(body.to)} from ${input.lineLabel}…`);
}

function persistCallerIdChoice(phone: string) {
  try {
    localStorage.setItem(MANUAL_DIAL_LAST_CALLER_ID_KEY, phone);
  } catch {
    /* ignore */
  }
}

export function ManualDialCallerIdSelect({
  id,
  callerId,
  onCallerIdChange,
  callerOptions,
  compact,
}: {
  id: string;
  callerId: string;
  onCallerIdChange: (phone: string) => void;
  callerOptions: CallerIdOption[];
  compact?: boolean;
}) {
  const selectedOption = callerOptions.find((o) => o.phone === callerId);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className={compact ? "text-xs" : undefined}>
        {compact ? "Call from" : "From (ExoPhone / caller ID)"}
      </Label>
      <Select
        value={callerId || undefined}
        onValueChange={(v) => {
          onCallerIdChange(v);
          persistCallerIdChoice(v);
        }}
      >
        <SelectTrigger
          id={id}
          className={compact ? "h-9 bg-card text-left text-xs" : "h-auto min-h-9 bg-card py-2 text-left"}
        >
          <SelectValue placeholder="Choose line">
            {selectedOption ? (
              compact ? (
                <span className="truncate">{selectedOption.label}</span>
              ) : (
                <span className="flex flex-col gap-0.5 text-left">
                  <span className="text-sm font-medium leading-snug">{selectedOption.label}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {formatExoPhoneDisplay(selectedOption.phone)}
                  </span>
                </span>
              )
            ) : null}
          </SelectValue>
        </SelectTrigger>
        <SelectContent className="z-[300] max-h-[min(16rem,70vh)]">
          {callerOptions.map((opt) => (
            <SelectItem key={opt.phone} value={opt.phone} className="items-start py-2">
              <span className="flex flex-col gap-0.5">
                <span className="font-medium leading-snug">{opt.label}</span>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {formatExoPhoneDisplay(opt.phone)}
                </span>
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {!compact ? (
        <p className="text-[11px] text-muted-foreground">
          For sales callbacks use <span className="font-medium text-foreground">Sales Number - use this</span>. Do not
          use the line marked DO NOT USE unless your lead instructed you to.
        </p>
      ) : null}
    </div>
  );
}

export function CallAnalyticsMakeCallDialog({
  open,
  onOpenChange,
  initialTo,
  dialBlockedReason,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTo?: string;
  dialBlockedReason?: string | null;
}) {
  const [to, setTo] = useState("");
  const [callerId, setCallerId] = useState<string>("");
  const [goOnlineOpen, setGoOnlineOpen] = useState(false);
  const [busyOpen, setBusyOpen] = useState(false);

  const optionsQ = useQuery({
    queryKey: ["call-analytics-mapped-phone"],
    queryFn: () => api<DialOptions>("/api/call-analytics/me/mapped-phone"),
    enabled: open,
    staleTime: STALE.operational,
  });

  const callerOptions =
    optionsQ.data?.callerIdOptions?.length ? optionsQ.data.callerIdOptions : FALLBACK_CALLER_OPTIONS;

  useEffect(() => {
    if (open && initialTo) setTo(initialTo);
  }, [open, initialTo]);

  useEffect(() => {
    if (!open || !optionsQ.data) return;
    const stored =
      typeof localStorage !== "undefined" ? localStorage.getItem(MANUAL_DIAL_LAST_CALLER_ID_KEY) : null;
    setCallerId(resolveStoredCallerId(stored, callerOptions, optionsQ.data.defaultCallerId ?? null));
  }, [open, optionsQ.data, callerOptions]);

  const dialM = useMutation({
    mutationFn: () => {
      const selectedOption = callerOptions.find((o) => o.phone === callerId);
      const lineLabel = selectedOption?.label ?? formatExoPhoneDisplay(callerId);
      return placeManualOutboundCall({ to: to.trim(), callerId, lineLabel });
    },
    onSuccess: () => onOpenChange(false),
    onError: (e: Error) => toast.error(e.message),
  });

  const canDial = optionsQ.data?.canClickToCall && !dialBlockedReason;
  const blockedMsg = manualDialBlockedReasonMessage(dialBlockedReason, optionsQ.data?.canClickToCall);
  const agentPhone = optionsQ.data?.agentPhone;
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Make a call</DialogTitle>
          <DialogDescription>
            Your mapped number rings first, then the customer. Pick the caller ID line carefully — support vs sales.
          </DialogDescription>
        </DialogHeader>

        {!canDial ? (
          <p className="text-sm text-muted-foreground">{blockedMsg}</p>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="make-call-to">Customer number</Label>
              <Input
                id="make-call-to"
                className="bg-card"
                placeholder="10-digit mobile or +91"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                autoComplete="tel"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Through (your phone)</Label>
              <p className="rounded-md border bg-muted/40 px-3 py-2 font-mono text-sm">{agentPhone}</p>
              <p className="text-[11px] text-muted-foreground">This Exotel agent number rings first.</p>
            </div>

            <ManualDialCallerIdSelect
              id="make-call-from"
              callerId={callerId}
              onCallerIdChange={setCallerId}
              callerOptions={callerOptions}
            />

            <Button
              type="button"
              className="w-full gap-2"
              disabled={dialM.isPending || !phoneOk || !callerId}
              onClick={attemptCall}
            >
              <Phone className="size-4" />
              {dialM.isPending ? "Dialing…" : "Call"}
            </Button>
          </div>
        )}
      </DialogContent>
      <ExotelGoOnlineBeforeCallDialog
        open={goOnlineOpen}
        onOpenChange={setGoOnlineOpen}
        onWentOnline={() => {
          if (phoneOk && callerId) dialM.mutate();
        }}
      />
      <ExotelBusyBeforeCallDialog open={busyOpen} onOpenChange={setBusyOpen} />
    </Dialog>
  );
}

export function CallAnalyticsMakeCallButton({
  dialBlockedReason,
  initialTo,
  variant = "outline",
  size = "sm",
  className,
}: {
  dialBlockedReason?: string | null;
  initialTo?: string;
  variant?: "default" | "outline" | "secondary" | "ghost";
  size?: "sm" | "default";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        className={className ?? "h-9 gap-1.5"}
        onClick={() => setOpen(true)}
        title={dialBlockedReason ?? "Dial any customer number"}
      >
        <Phone className="size-3.5" /> Make a call
      </Button>
      <CallAnalyticsMakeCallDialog
        open={open}
        onOpenChange={setOpen}
        initialTo={initialTo}
        dialBlockedReason={dialBlockedReason}
      />
    </>
  );
}