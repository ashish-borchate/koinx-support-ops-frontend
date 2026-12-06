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

export type DialOptions = {
  agentPhone: string | null;
  canClickToCall: boolean;
  callerIds: string[];
  defaultCallerId: string | null;
};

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

  const optionsQ = useQuery({
    queryKey: ["call-analytics-mapped-phone"],
    queryFn: () => api<DialOptions>("/api/call-analytics/me/mapped-phone"),
    enabled: open,
    staleTime: STALE.operational,
  });

  useEffect(() => {
    if (open && initialTo) setTo(initialTo);
  }, [open, initialTo]);

  useEffect(() => {
    if (!open) return;
    const def = optionsQ.data?.defaultCallerId;
    if (def) setCallerId(def);
    else if (optionsQ.data?.callerIds?.length) setCallerId(optionsQ.data.callerIds[0]!);
  }, [open, optionsQ.data?.defaultCallerId, optionsQ.data?.callerIds]);

  const dialM = useMutation({
    mutationFn: () =>
      api<{ connectSid: string }>("/api/call-analytics/dial/outbound", {
        method: "POST",
        body: JSON.stringify({ to: to.trim(), callerId }),
      }),
    onSuccess: () => {
      toast.success("Calling — your phone will ring first, then we connect the customer.");
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const canDial = optionsQ.data?.canClickToCall && !dialBlockedReason;
  const agentPhone = optionsQ.data?.agentPhone;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Make a call</DialogTitle>
          <DialogDescription>
            Like Exotel: your mapped number rings first, then the customer. Choose which company line shows as caller ID.
          </DialogDescription>
        </DialogHeader>

        {!canDial ? (
          <p className="text-sm text-muted-foreground">
            {dialBlockedReason || "Map your Exotel number in Hub and ensure Exotel API is configured to use click-to-call."}
          </p>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="make-call-to">Customer number</Label>
              <Input
                id="make-call-to"
                className="bg-card"
                placeholder="10-digit mobile or customer number"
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

            <div className="space-y-1.5">
              <Label htmlFor="make-call-from">From (ExoPhone / caller ID)</Label>
              <Select value={callerId || undefined} onValueChange={setCallerId}>
                <SelectTrigger id="make-call-from" className="bg-card">
                  <SelectValue placeholder="Choose line" />
                </SelectTrigger>
                <SelectContent>
                  {(optionsQ.data?.callerIds ?? []).map((id) => (
                    <SelectItem key={id} value={id}>
                      {id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button
              type="button"
              className="w-full gap-2"
              disabled={dialM.isPending || to.replace(/\D/g, "").length < 10 || !callerId}
              onClick={() => dialM.mutate()}
            >
              <Phone className="size-4" />
              {dialM.isPending ? "Dialing…" : "Call"}
            </Button>
          </div>
        )}
      </DialogContent>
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