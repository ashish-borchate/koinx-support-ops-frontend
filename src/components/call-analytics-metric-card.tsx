import { Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export type MetricTrend = {
  current: number | null;
  previous: number | null;
  pctChange: number | null;
  periodLabel: string;
  good: boolean | null;
};

function MetricInfo({ definition, formula }: { definition: string; formula: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="text-muted-foreground hover:text-foreground" aria-label="Definition">
          <Info className="size-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="max-w-xs text-sm" side="top">
        <p>{definition}</p>
        <p className="mt-2 font-mono text-xs text-muted-foreground">{formula}</p>
      </PopoverContent>
    </Popover>
  );
}

export function MetricTrendLine({ trend }: { trend?: MetricTrend }) {
  if (trend?.pctChange == null) return null;
  const arrow = trend.pctChange > 0 ? "▲" : trend.pctChange < 0 ? "▼" : "—";
  const color =
    trend.good === true ? "text-emerald-600" : trend.good === false ? "text-destructive" : "text-muted-foreground";
  return (
    <p className={cn("mt-0.5 text-[10px] tabular-nums leading-tight", color)}>
      {arrow} {Math.abs(trend.pctChange)}% vs {trend.periodLabel}
    </p>
  );
}

export function CallAnalyticsMetricCard({
  label,
  value,
  definition,
  formula,
  onDrill,
  alert,
  trend,
}: {
  label: string;
  value: string;
  definition: string;
  formula: string;
  onDrill?: () => void;
  alert?: boolean;
  trend?: MetricTrend;
}) {
  const inner = (
    <div
      className={cn(
        "rounded-lg border bg-card px-3 py-2.5 shadow-[var(--shadow-card)] text-left w-full",
        alert && "border-destructive/60 bg-destructive/5",
      )}
    >
      <div className="flex items-center gap-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
        <MetricInfo definition={definition} formula={formula} />
      </div>
      <p className={cn("mt-1 text-lg font-semibold tabular-nums", alert && "text-destructive")}>{value}</p>
      <MetricTrendLine trend={trend} />
    </div>
  );
  if (onDrill) {
    return (
      <button type="button" onClick={onDrill} className="cursor-pointer rounded-lg transition hover:ring-2 hover:ring-primary/30">
        {inner}
      </button>
    );
  }
  return inner;
}