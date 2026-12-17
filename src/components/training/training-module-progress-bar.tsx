import { cn } from "@/lib/utils";

export type ModuleSegment = { title: string; pct: number };

export function TrainingModuleProgressBar({ segments, className }: { segments: ModuleSegment[]; className?: string }) {
  if (!segments.length) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <div className={cn("flex h-1.5 min-w-[8rem] flex-1 overflow-hidden rounded-full bg-muted", className)} title={segments.map((s) => `${s.title} ${s.pct}%`).join(" · ")}>
      {segments.map((s, i) => (
        <div
          key={`${s.title}-${i}`}
          className="h-full border-r border-background/80 last:border-0"
          style={{
            flex: s.pct > 0 ? Math.max(1, s.pct) : 1,
            backgroundColor: s.pct >= 100 ? "hsl(var(--primary))" : s.pct > 0 ? "hsl(var(--primary) / 0.45)" : "transparent",
          }}
          title={`${s.title} · ${s.pct}%`}
        />
      ))}
    </div>
  );
}