import { Info } from "lucide-react";

export const KPI_TIMING_PENDING_DEFAULT_MESSAGE =
  "Response-time metrics and your KPI score are updated every Monday from Freshdesk. Check back then.";

export function KpiTimingPendingCard({ message }: { message?: string | null }) {
  return (
    <div
      className="flex gap-2 rounded-xl border border-border/80 bg-muted/30 px-4 py-3 text-sm leading-relaxed text-muted-foreground"
      role="status"
    >
      <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <p>{message?.trim() || KPI_TIMING_PENDING_DEFAULT_MESSAGE}</p>
    </div>
  );
}