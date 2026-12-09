import { cn } from "@/lib/utils";

export type FlowStripItem = {
  id: string;
  label: string;
  value: string | number;
  tone?: "default" | "critical" | "warning" | "muted";
  active?: boolean;
};

export function FlowStrip({
  items,
  onSelect,
  className,
}: {
  items: FlowStripItem[];
  onSelect: (id: string) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-1 gap-y-1 rounded-lg border border-border/60 bg-card/50 px-2 py-1.5 text-sm shadow-[var(--shadow-card)]",
        className,
      )}
    >
      {items.map((item, index) => (
        <span key={item.id} className="inline-flex items-center gap-1">
          {index > 0 ? <span className="px-0.5 text-muted-foreground">·</span> : null}
          <button
            type="button"
            onClick={() => onSelect(item.id)}
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 transition-colors hover:bg-muted/50",
              item.active && "bg-muted/60 ring-1 ring-border/80",
              item.tone === "critical" && item.value !== 0 && "text-red-700 dark:text-red-300",
              item.tone === "warning" && item.value !== 0 && "text-amber-800 dark:text-amber-200",
              item.tone === "muted" && "text-muted-foreground",
            )}
          >
            <span className="text-xs font-medium text-muted-foreground">{item.label}</span>
            <span className="tabular-nums font-semibold text-foreground">{item.value}</span>
          </button>
        </span>
      ))}
    </div>
  );
}