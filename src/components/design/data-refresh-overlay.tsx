import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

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
        "flex items-center justify-center gap-3 rounded-lg border-2 border-primary/40 bg-primary/10 px-4 py-3 shadow-sm motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1",
        className,
      )}
    >
      <Loader2 className="size-6 shrink-0 animate-spin text-primary" aria-hidden />
      <span className="text-sm font-semibold text-primary sm:text-base">{label}</span>
      <span className="sr-only">Please wait while data loads.</span>
      <div className="hidden h-1 w-24 overflow-hidden rounded-full bg-primary/20 sm:block" aria-hidden>
        <div className="h-full w-1/2 animate-pulse rounded-full bg-primary motion-safe:animate-[pulse_0.9s_ease-in-out_infinite]" />
      </div>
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
  /** Use inside dialogs or smaller panels. */
  compact?: boolean;
}) {
  if (!active) return null;
  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-[inherit] bg-background/75 backdrop-blur-[2px]",
        className,
      )}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div
        className={cn(
          "flex flex-col items-center gap-3 rounded-xl border-2 border-primary/45 bg-card text-center shadow-lg",
          compact ? "px-5 py-4" : "px-8 py-6",
        )}
      >
        <Loader2
          className={cn("animate-spin text-primary", compact ? "size-8" : "size-11")}
          aria-hidden
        />
        <p className={cn("font-semibold text-foreground", compact ? "text-sm" : "text-base")}>{label}</p>
        <div className="h-1.5 w-36 overflow-hidden rounded-full bg-muted sm:w-48" aria-hidden>
          <div className="h-full w-full origin-left motion-safe:animate-pulse bg-primary/80" />
        </div>
        <span className="sr-only">Please wait while data loads.</span>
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
  /** Show a full-width banner above content instead of (or in addition to) overlay. */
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