import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { incrementalPhaseProgressLabel } from "@/lib/support-analytics-incremental-phase";

export function formatSyncUpdatedAgo(iso: string | null | undefined, nowMs = Date.now()): string {
  if (!iso) return "Not synced yet";
  const mins = Math.floor((nowMs - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return "Updated just now";
  if (mins < 60) return `Updated ${mins}m ago`;
  const h = Math.floor(mins / 60);
  const r = mins % 60;
  return r ? `Updated ${h}h ${r}m ago` : `Updated ${h}h ago`;
}

export function SupportSyncChip({
  syncing,
  incrementalPhase,
  lastSuccessAt,
  className,
}: {
  syncing: boolean;
  incrementalPhase?: string;
  lastSuccessAt: string | null;
  className?: string;
}) {
  const phaseLabel = incrementalPhaseProgressLabel((incrementalPhase ?? "") as "" | "initial" | "catchup");

  if (syncing) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary",
          className,
        )}
        aria-live="polite"
      >
        <Loader2 className="size-3 animate-spin" />
        Syncing Freshdesk…
      </span>
    );
  }

  if (phaseLabel) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-900 dark:text-amber-100",
          className,
        )}
        aria-live="polite"
      >
        <Loader2 className="size-3 animate-spin text-amber-700" />
        {phaseLabel}
      </span>
    );
  }

  return (
    <span className={cn("rounded-full border bg-muted/30 px-2.5 py-1 text-xs text-muted-foreground", className)}>
      {formatSyncUpdatedAgo(lastSuccessAt)}
    </span>
  );
}