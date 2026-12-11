import { Phone } from "lucide-react";
import { CallAnalyticsMakeCallButton } from "@/components/call-analytics-make-call-dialog";

export function DashboardMakeCallCard({ dialBlockedReason }: { dialBlockedReason?: string | null }) {
  return (
    <section className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Phone className="size-4 text-primary" aria-hidden />
          <div>
            <h2 className="text-sm font-semibold text-foreground">Make a call</h2>
            <p className="text-xs text-muted-foreground">Your phone rings first, then the customer.</p>
          </div>
        </div>
        <CallAnalyticsMakeCallButton dialBlockedReason={dialBlockedReason} variant="default" className="h-9" />
      </div>
    </section>
  );
}