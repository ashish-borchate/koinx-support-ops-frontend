import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export function ApproxBadge({
  tooltip,
  delayed = false,
  size = "default",
  className,
  infoAriaLabel = "About approximate data",
}: {
  tooltip: string;
  delayed?: boolean;
  size?: "default" | "sm";
  className?: string;
  infoAriaLabel?: string;
}) {
  const label = delayed ? "Export delayed" : "Approx.";
  return (
    <span className={cn("inline-flex items-center gap-0.5 align-middle", className)}>
      <span
        className={cn(
          "rounded-full border font-semibold uppercase tracking-wide",
          delayed
            ? "border-amber-600/50 bg-amber-500/20 text-amber-950 dark:text-amber-50"
            : "border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-100",
          size === "sm" ? "px-1 py-px text-[8px]" : "px-1.5 py-0.5 text-[10px]",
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
            className={cn("text-muted-foreground/80", size === "sm" ? "size-4" : "size-5")}
            aria-label={infoAriaLabel}
            title={infoAriaLabel}
            onClick={(e) => e.stopPropagation()}
          >
            <Info className={size === "sm" ? "size-2.5" : "size-3"} />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="max-w-xs text-xs leading-relaxed" onClick={(e) => e.stopPropagation()}>
          {tooltip}
        </PopoverContent>
      </Popover>
    </span>
  );
}