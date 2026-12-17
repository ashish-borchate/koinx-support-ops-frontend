import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { motionClass, surfaceInteractive } from "@/components/design/tokens";
import type { StatTileTone } from "@/components/design/stat-tile";
import { KpiTimingApproxBadge } from "@/components/kpi/kpi-timing-approx-badge";

const toneStyles: Record<StatTileTone, { border: string; value: string; bar: string }> = {
  default: { border: "border-t-primary/60", value: "", bar: "bg-primary" },
  success: { border: "border-t-emerald-500", value: "text-emerald-700 dark:text-emerald-400", bar: "bg-emerald-500" },
  warning: { border: "border-t-amber-500", value: "text-amber-800 dark:text-amber-200", bar: "bg-amber-500" },
  critical: { border: "border-t-red-500", value: "text-red-700 dark:text-red-400", bar: "bg-red-500" },
  muted: { border: "border-t-muted-foreground/40", value: "text-muted-foreground", bar: "bg-muted-foreground/30" },
};

function SourcePill({
  label,
  className,
  tooltip,
}: {
  label: string;
  className: string;
  tooltip: string;
}) {
  return (
    <span className="inline-flex items-center gap-0.5">
      <span
        className={cn(
          "rounded-full border px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-wide",
          className,
        )}
      >
        {label}
      </span>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="size-4 text-muted-foreground/80"
            aria-label={`About ${label} source`}
            title={`About ${label} source`}
            onClick={(e) => e.stopPropagation()}
          >
            <Info className="size-2.5" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="max-w-xs text-xs leading-relaxed" onClick={(e) => e.stopPropagation()}>
          {tooltip}
        </PopoverContent>
      </Popover>
    </span>
  );
}

export type KpiSummaryTilePill =
  | { kind: "approx"; tooltip: string | null; periodType?: "weekly" | "monthly"; timingApproxUpdatedAt?: string | null; timingExportDelayed?: boolean }
  | { kind: "pdf" }
  | { kind: "manual" };

export function KpiSummaryTile({
  shortLabel,
  weightLabel,
  value,
  target,
  tone = "default",
  progress,
  pill,
  deltaPill,
  footerNote,
  onClick,
  className,
}: {
  shortLabel: string;
  weightLabel: string;
  value: ReactNode;
  target: ReactNode;
  tone?: StatTileTone;
  progress?: number | null;
  pill?: KpiSummaryTilePill | null;
  deltaPill?: ReactNode;
  footerNote?: string | null;
  onClick?: () => void;
  className?: string;
}) {
  const t = toneStyles[tone];
  const Wrapper = onClick ? "button" : "div";
  const pct = progress != null ? Math.max(0, Math.min(1, progress)) : 0;

  let pillNode: ReactNode = null;
  if (pill?.kind === "approx") {
    pillNode = (
      <KpiTimingApproxBadge
        periodType={pill.periodType}
        timingApproxUpdatedAt={pill.timingApproxUpdatedAt}
        timingExportDelayed={pill.timingExportDelayed}
        tooltipOverride={pill.tooltip}
        size="sm"
      />
    );
  } else if (pill?.kind === "pdf") {
    pillNode = (
      <SourcePill
        label="PDF"
        className="border-sky-500/35 bg-sky-500/10 text-sky-950 dark:text-sky-100"
        tooltip="From the imported Freshdesk KPI report for this period."
      />
    );
  } else if (pill?.kind === "manual") {
    pillNode = (
      <SourcePill
        label="Manual"
        className="border-violet-500/35 bg-violet-500/10 text-violet-950 dark:text-violet-100"
        tooltip="Manually entered value (admin override) for this period."
      />
    );
  }

  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        surfaceInteractive,
        motionClass,
        "flex h-full min-h-[10.5rem] flex-col border-t-[3px] p-3 text-left",
        t.border,
        onClick && "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <div className="flex h-5 shrink-0 items-center justify-between gap-2 whitespace-nowrap">
        <span className="min-w-0 truncate text-[11px] font-semibold leading-none text-muted-foreground">{shortLabel}</span>
        <span className="shrink-0 text-[10px] font-medium tabular-nums text-muted-foreground">{weightLabel}</span>
      </div>

      <div className="flex h-6 shrink-0 items-center">{pillNode}</div>

      <p className={cn("mt-1 text-2xl font-semibold leading-none tabular-nums tracking-tight", t.value)}>{value}</p>
      <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">{target}</p>

      <div className="mt-2 h-1 shrink-0 overflow-hidden rounded-full bg-muted/50">
        <div className={cn("h-full rounded-full transition-all", t.bar)} style={{ width: `${pct * 100}%` }} />
      </div>

      <div className="mt-auto flex min-h-[1.375rem] shrink-0 items-center pt-2">{deltaPill}</div>
      {footerNote ? <p className="mt-1 text-[10px] leading-snug text-muted-foreground">{footerNote}</p> : null}
    </Wrapper>
  );
}