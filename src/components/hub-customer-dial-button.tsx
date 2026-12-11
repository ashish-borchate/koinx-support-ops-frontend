import { useState } from "react";
import { Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CallAnalyticsMakeCallDialog } from "@/components/call-analytics-make-call-dialog";
import { cn } from "@/lib/utils";

function dialablePhone(phone: string | null | undefined) {
  const d = phone?.replace(/\D/g, "") ?? "";
  return d.length >= 10 ? phone!.trim() : null;
}

/** Opens the shared Make a call modal with this customer number pre-filled. */
export function HubCustomerDialIconButton({
  customerPhone,
  dialBlockedReason,
  disabled,
  className,
  title = "Call customer",
}: {
  customerPhone: string;
  dialBlockedReason?: string | null;
  disabled?: boolean;
  className?: string;
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const raw = dialablePhone(customerPhone);
  if (!raw) return null;

  return (
    <>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className={cn("size-8 shrink-0", className)}
        disabled={disabled}
        title={disabled ? dialBlockedReason ?? title : title}
        aria-label={title}
        onClick={() => setOpen(true)}
      >
        <Phone className="size-4" />
      </Button>
      <CallAnalyticsMakeCallDialog
        open={open}
        onOpenChange={setOpen}
        initialTo={raw}
        dialBlockedReason={dialBlockedReason}
      />
    </>
  );
}

export function HubCustomerDialHeaderButton({
  customerPhone,
  dialBlockedReason,
  disabled,
}: {
  customerPhone: string;
  dialBlockedReason?: string | null;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const raw = dialablePhone(customerPhone);
  if (!raw) return null;

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="default"
        className="h-8 gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <Phone className="size-3.5" />
        Call
      </Button>
      <CallAnalyticsMakeCallDialog
        open={open}
        onOpenChange={setOpen}
        initialTo={raw}
        dialBlockedReason={dialBlockedReason}
      />
    </>
  );
}