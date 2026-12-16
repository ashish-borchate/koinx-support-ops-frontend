import { cn } from "@/lib/utils";

export function TrainingProgressBar({
  pct,
  className,
  widthClassName = "w-20",
}: {
  pct: number;
  className?: string;
  widthClassName?: string;
}) {
  const v = Math.min(100, Math.max(0, pct));
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-full bg-muted", widthClassName, className)}>
      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${v}%` }} />
    </div>
  );
}