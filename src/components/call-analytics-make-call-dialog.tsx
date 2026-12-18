import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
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
import { api, ApiError } from "@/lib/api";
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
  parseCustomerPhoneInput,
  callerIdPhonesMatch,
  normalizeCallerIdDigits,
  resolveStoredCallerId,
} from "@/lib/manual-dial";
import { cn } from "@/lib/utils";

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

function callerSegmentLabel(opt: CallerIdOption) {
  return `${opt.label} · ${formatExoPhoneDisplay(opt.phone)}`;
}

export const FALLBACK_CALLER_OPTIONS: CallerIdOption[] = [
  { phone: "08068507873", label: "Support Number" },
  { phone: "08047285672", label: "Sales Number" },
];

export function visibleCallerIdOptions(options: CallerIdOption[]): CallerIdOption[] {
  return options.filter((o) => o.phone !== "07314853324");
}

export function customerPhoneDisplayValue(raw: string): string {
  const parsed = parseCustomerPhoneInput(raw);
  if (parsed.ok) return parsed.digits;
  return raw.replace(/\D/g, "").replace(/^91/, "").slice(0, 10);
}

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

export function manualDialFailureMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 409) {
    const blockReason = error.payload?.blockReason;
    if (typeof blockReason === "string" && blockReason.trim()) {
      return `${error.message} — ${blockReason}`;
    }
  }
  return error instanceof Error ? error.message : "Call failed";
}

export async function placeManualOutboundCall(input: {
  to: string;
  callerId: string;
  lineLabel: string;
}) {
  const body = buildOutboundDialBody(input.to, input.callerId);
  try {
    await api<{ connectSid: string }>("/api/call-analytics/dial/outbound", {
      method: "POST",
      body: JSON.stringify(body),
    });
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      throw new ApiError(409, manualDialFailureMessage(error), error.payload);
    }
    throw error;
  }
  try {
    localStorage.setItem(MANUAL_DIAL_LAST_CALLER_ID_KEY, input.callerId);
  } catch {
    /* ignore */
  }
  toast.success(`Calling ${maskPhoneForDialToast(body.to)} from ${input.lineLabel}…`);
}

export function ManualDialCallerIdSegments({
  callerId,
  onCallerIdChange,
  callerOptions,
  showLabel = true,
}: {
  callerId: string;
  onCallerIdChange: (phone: string) => void;
  callerOptions: CallerIdOption[];
  showLabel?: boolean;
}) {
  return (
    <div className="space-y-2">
      {showLabel ? <Label className="text-xs">Caller ID</Label> : null}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Caller ID">
        {callerOptions.map((opt) => {
          const selected = callerIdPhonesMatch(callerId, opt.phone);
          return (
            <button
              key={opt.phone}
              type="button"
              role="radio"
              aria-checked={selected}
              className={cn(
                "rounded-lg border px-3 py-2.5 text-left text-xs leading-snug transition-colors",
                selected
                  ? "border-primary bg-primary/5 text-foreground ring-1 ring-primary"
                  : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:bg-muted/30",
              )}
              onClick={() => {
                onCallerIdChange(opt.phone);
                try {
                  localStorage.setItem(MANUAL_DIAL_LAST_CALLER_ID_KEY, opt.phone);
                } catch {
                  /* ignore */
                }
              }}
            >
              {callerSegmentLabel(opt)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** @deprecated Use ManualDialCallerIdSegments in the make-a-call modal. */
export function ManualDialCallerIdSelect({
  callerId,
  onCallerIdChange,
  callerOptions,
}: {
  id?: string;
  callerId: string;
  onCallerIdChange: (phone: string) => void;
  callerOptions: CallerIdOption[];
  compact?: boolean;
}) {
  return (
    <ManualDialCallerIdSegments
      callerId={callerId}
      onCallerIdChange={onCallerIdChange}
      callerOptions={callerOptions}
    />
  );
}

function CustomerNumberField({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Customer number</Label>
      <div className="flex overflow-hidden rounded-md border border-input bg-card shadow-xs focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
        <span className="flex items-center border-r border-border bg-muted/40 px-3 text-sm text-muted-foreground">
          +91
        </span>
        <Input
          id={id}
          className="border-0 bg-transparent shadow-none focus-visible:ring-0"
          inputMode="numeric"
          placeholder="10-digit mobile"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 10))}
          autoComplete="tel-national"
        />
      </div>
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
  const [otherNumber, setOtherNumber] = useState(false);
  const [customCallerId, setCustomCallerId] = useState("");
  const [goOnlineOpen, setGoOnlineOpen] = useState(false);
  const [busyOpen, setBusyOpen] = useState(false);

  const optionsQ = useQuery({
    queryKey: ["call-analytics-mapped-phone"],
    queryFn: () => api<DialOptions>("/api/call-analytics/me/mapped-phone"),
    enabled: open,
    staleTime: STALE.operational,
  });

  const callerOptions = visibleCallerIdOptions(
    optionsQ.data?.callerIdOptions?.length ? optionsQ.data.callerIdOptions : FALLBACK_CALLER_OPTIONS,
  );

  useEffect(() => {
    if (!open) return;
    setTo(initialTo ? customerPhoneDisplayValue(initialTo) : "");
    setOtherNumber(false);
    setCustomCallerId("");
  }, [open, initialTo]);

  useEffect(() => {
    if (!open || !callerOptions.length) return;
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(MANUAL_DIAL_LAST_CALLER_ID_KEY);
    } catch {
      stored = null;
    }
    setCallerId(resolveStoredCallerId(stored, callerOptions, optionsQ.data?.defaultCallerId ?? null));
  }, [open, callerOptions, optionsQ.data?.defaultCallerId]);

  const dialM = useMutation({
    mutationFn: () => {
      const activeCallerId = otherNumber ? normalizeCallerIdDigits(customCallerId) : normalizeCallerIdDigits(callerId);
      const selectedOption = callerOptions.find((o) => o.phone === activeCallerId);
      const lineLabel = selectedOption ? callerSegmentLabel(selectedOption) : formatExoPhoneDisplay(activeCallerId);
      return placeManualOutboundCall({ to, callerId: activeCallerId, lineLabel });
    },
    onSuccess: () => onOpenChange(false),
    onError: (e: Error) => toast.error(manualDialFailureMessage(e)),
  });

  const canDial = optionsQ.data?.canClickToCall && !dialBlockedReason;
  const blockedMsg =
    optionsQ.isError
      ? optionsQ.error instanceof Error
        ? optionsQ.error.message
        : "Could not load dial settings. Try again."
      : manualDialBlockedReasonMessage(dialBlockedReason, optionsQ.data?.canClickToCall);
  const agentPhone = optionsQ.data?.agentPhone;
  const phoneOk = isValidCustomerPhoneInput(to);
  const activeCallerId = otherNumber ? normalizeCallerIdDigits(customCallerId) : normalizeCallerIdDigits(callerId);
  const readyToCall = Boolean(canDial && phoneOk && activeCallerId.replace(/\D/g, "").length >= 10);

  const attemptCall = () => {
    if (!readyToCall) return;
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
      <DialogContent className="max-w-[520px] gap-4 p-6 sm:max-w-[520px]">
        <DialogHeader className="space-y-1">
          <DialogTitle>Make a call</DialogTitle>
          <DialogDescription>Your phone rings first, then the customer.</DialogDescription>
        </DialogHeader>

        {!canDial ? (
          <p className="text-sm text-muted-foreground">{blockedMsg}</p>
        ) : (
          <div className="space-y-4">
            <CustomerNumberField id="make-call-to" value={to} onChange={setTo} />

            {agentPhone ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-muted-foreground">Through (your phone)</span>
                <span className="rounded-full border border-border/80 bg-muted/40 px-2.5 py-1 font-mono text-[11px] text-foreground">
                  {agentPhone}
                </span>
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">Caller ID</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 gap-1 text-xs"
                onClick={() =>
                  void api<{ callerIdOptions: CallerIdOption[] }>("/api/call-analytics/dial/caller-ids/refresh", {
                    method: "POST",
                  }).then(() => optionsQ.refetch())
                }
              >
                <RefreshCw className="size-3" />
                Refresh
              </Button>
            </div>
            <ManualDialCallerIdSegments
              callerId={callerId}
              onCallerIdChange={(v) => {
                setOtherNumber(false);
                setCallerId(v);
              }}
              callerOptions={callerOptions}
              showLabel={false}
            />
            <button
              type="button"
              className={cn(
                "rounded-lg border px-3 py-2 text-left text-xs",
                otherNumber ? "border-primary ring-1 ring-primary" : "border-border",
              )}
              onClick={() => setOtherNumber(true)}
            >
              Other number…
            </button>
            {otherNumber ? (
              <Input
                placeholder="ExoPhone on our account"
                value={customCallerId}
                onChange={(e) => setCustomCallerId(e.target.value)}
              />
            ) : null}

            <Button
              type="button"
              variant="default"
              className={cn(
                "w-full gap-2",
                readyToCall && "bg-primary text-primary-foreground hover:bg-primary/90",
              )}
              disabled={dialM.isPending || !readyToCall}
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
          if (readyToCall) dialM.mutate();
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