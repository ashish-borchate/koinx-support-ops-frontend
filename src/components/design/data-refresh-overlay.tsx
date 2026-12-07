import type { ReactNode } from "react";
import { InlineLoader } from "@/components/ui/KoinXLoader";
import { cn } from "@/lib/utils";

/** Background refetch indicator — small branded mark, not a full-page loader. */
export function DataRefreshBanner({
  active,
  label = "Updating…",
  className,
}: {
  active: boolean;
  label?: string;
  className?: string;
}) {
  if (!active) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(
        "flex items-center justify-center gap-3 rounded-lg border-2 border-primary/40 bg-primary/10 px-4 py-3 shadow-sm",
        className,
      )}
    >
      <InlineLoader label={label} size="sm" />
    </div>
  );
}

export function DataRefreshOverlay({
  active,
  label = "Updating…",
  className,
  compact,
}: {
  active: boolean;
  label?: string;
  className?: string;
  compact?: boolean;
}) {
  if (!active) return null;
  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-[inherit] bg-background/70 backdrop-blur-[1px]",
        className,
      )}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div
        className={cn(
          "rounded-xl border-2 border-primary/40 bg-card px-6 py-5 shadow-lg",
          compact ? "px-4 py-3" : "px-8 py-6",
        )}
      >
        <InlineLoader label={label} size={compact ? "sm" : "md"} />
      </div>
    </div>
  );
}

export function DataRefreshShell({
  children,
  refreshing,
  label,
  className,
  banner,
  bannerLabel,
  compactOverlay,
}: {
  children: ReactNode;
  refreshing: boolean;
  label?: string;
  className?: string;
  banner?: boolean;
  bannerLabel?: string;
  compactOverlay?: boolean;
}) {
  return (
    <div className={cn("relative", className)}>
      {banner ? (
        <DataRefreshBanner active={refreshing} label={bannerLabel ?? label} className="mb-3" />
      ) : null}
      <DataRefreshOverlay active={refreshing} label={label} compact={compactOverlay} />
      <div
        className={cn(
          refreshing && "pointer-events-none select-none opacity-45 saturate-[0.88] motion-safe:transition-opacity",
        )}
      >
        {children}
      </div>
    </div>
  );
}