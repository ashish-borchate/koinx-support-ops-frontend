export function PerformanceExcludedChip({ compact }: { compact?: boolean }) {
  return (
    <span
      className={
        compact
          ? "rounded-full bg-muted px-1.5 py-px text-[9px] font-medium text-muted-foreground"
          : "rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
      }
      title="Excluded from agent performance"
    >
      Excluded
    </span>
  );
}