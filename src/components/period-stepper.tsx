import { useState } from "react";
import { ChevronLeft, ChevronRight, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

type Props = {
  mode: "weekly" | "monthly";
  onModeChange: (m: "weekly" | "monthly") => void;
  periodKey: string;
  periodLabel: string;
  periodOptions: Array<{ key: string; label: string }>;
  onPeriodChange: (key: string) => void;
  onStepPrev: () => void;
  onStepNext: () => void;
  canStepPrev?: boolean;
  canStepNext?: boolean;
  istTooltip?: string;
  className?: string;
};

export function PeriodStepper({
  mode,
  onModeChange,
  periodKey,
  periodLabel,
  periodOptions,
  onPeriodChange,
  onStepPrev,
  onStepNext,
  canStepPrev = true,
  canStepNext = true,
  istTooltip = "Weeks run Monday–Sunday, Asia/Kolkata",
  className,
}: Props) {
  const [open, setOpen] = useState(false);
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <div className="inline-flex rounded-md border border-border/80 bg-muted/30 p-0.5" title={istTooltip}>
        {(["weekly", "monthly"] as const).map((m) => (
          <button
            key={m}
            type="button"
            className={cn(
              "rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors",
              mode === m ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
            onClick={() => onModeChange(m)}
          >
            {m}
          </button>
        ))}
      </div>
      <div className="inline-flex items-center gap-0.5 rounded-md border border-border/80 bg-card">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 shrink-0"
          disabled={!canStepPrev}
          onClick={onStepPrev}
          aria-label="Previous period"
        >
          <ChevronLeft className="size-4" />
        </Button>
        <DropdownMenu open={open} onOpenChange={setOpen}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex min-w-0 max-w-[14rem] items-center gap-1 px-2 py-1.5 text-xs font-medium tabular-nums sm:max-w-none sm:text-sm"
            >
              <span className="truncate">{periodLabel}</span>
              <ChevronDown className="size-3.5 shrink-0 opacity-60" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center" className="max-h-64 overflow-y-auto">
            {periodOptions.map((o) => (
              <DropdownMenuItem
                key={o.key}
                className={cn(periodKey === o.key && "bg-muted font-medium")}
                onSelect={() => {
                  onPeriodChange(o.key);
                  setOpen(false);
                }}
              >
                {o.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 shrink-0"
          disabled={!canStepNext}
          onClick={onStepNext}
          aria-label="Next period"
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}