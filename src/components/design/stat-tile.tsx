import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { motionClass, surfaceInteractive } from "./tokens";

export type StatTileTone = "default" | "success" | "warning" | "critical" | "muted";

const toneStyles: Record<StatTileTone, { border: string; value: string; bar: string }> = {
  default: { border: "border-t-primary/60", value: "", bar: "bg-primary" },
  success: { border: "border-t-emerald-500", value: "text-emerald-700 dark:text-emerald-400", bar: "bg-emerald-500" },
  warning: { border: "border-t-amber-500", value: "text-amber-800 dark:text-amber-200", bar: "bg-amber-500" },
  critical: { border: "border-t-red-500", value: "text-red-700 dark:text-red-400", bar: "bg-red-500" },
  muted: { border: "border-t-muted-foreground/40", value: "text-muted-foreground", bar: "bg-muted-foreground/30" },
};

export function StatTile({
  label,
  value,
  target,
  weightChip,
  deltaPill,
  progress,
  sparkline,
  tone = "default",
  onClick,
  footer,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  target?: ReactNode;
  weightChip?: string;
  deltaPill?: ReactNode;
  /** 0–1 progress toward target */
  progress?: number | null;
  sparkline?: number[];
  footer?: ReactNode;
  tone?: StatTileTone;
  onClick?: () => void;
  className?: string;
}) {
  const t = toneStyles[tone];
  const Wrapper = onClick ? "button" : "div";
  const pct = progress != null ? Math.max(0, Math.min(1, progress)) : null;

  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        surfaceInteractive,
        motionClass,
        "flex min-h-[8.5rem] flex-col border-t-[3px] p-3 text-left",
        t.border,
        onClick && "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
        {weightChip ? (
          <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
            {weightChip}
          </span>
        ) : null}
      </div>
      <p className={cn("mt-1.5 text-2xl font-semibold tabular-nums tracking-tight", t.value)}>{value}</p>
      {target ? <p className="mt-0.5 text-[11px] text-muted-foreground">{target}</p> : null}
      {pct != null ? (
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted/50">
          <div className={cn("h-full rounded-full transition-all", t.bar)} style={{ width: `${pct * 100}%` }} />
        </div>
      ) : null}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
        {deltaPill}
      </div>
      {sparkline && sparkline.length > 1 ? (
        <svg className="mt-2 h-7 w-full text-primary/80" viewBox="0 0 120 28" preserveAspectRatio="none" aria-hidden>
          <polyline
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            points={sparkline
              .map((v, i) => {
                const max = Math.max(...sparkline, 1);
                const x = (i / (sparkline.length - 1)) * 120;
                const y = 28 - (v / max) * 24;
                return `${x},${y}`;
              })
              .join(" ")}
          />
        </svg>
      ) : null}
      {footer ? <div className="mt-2 w-full">{footer}</div> : null}
    </Wrapper>
  );
}