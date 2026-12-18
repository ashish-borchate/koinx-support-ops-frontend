import type { ReactNode } from "react";
import { surfaceCard } from "@/components/design/tokens";
import { firstNameFromFullName, istDashboardGreetingLine } from "@/lib/dashboard-greeting";
import { cn } from "@/lib/utils";

export function DashboardGreetingHero({
  displayName,
  compact,
  action,
}: {
  displayName: string;
  compact?: boolean;
  action?: ReactNode;
}) {
  const first = firstNameFromFullName(displayName);
  const headline = istDashboardGreetingLine(first);

  return (
    <div
      className={cn(
        surfaceCard,
        "relative overflow-hidden border-primary/15 bg-gradient-to-br from-slate-100/80 via-card to-card shadow-[var(--shadow-card)] dark:from-primary/[0.06] dark:via-card",
        compact ? "flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5" : "px-6 py-6 md:px-8 md:py-7",
      )}
    >
      {!compact ?
        <div
          className="pointer-events-none absolute -top-20 right-0 h-56 w-56 rounded-full bg-primary/[0.07] blur-3xl dark:bg-primary/[0.12]"
          aria-hidden
        />
      : null}
      <div className={cn("relative min-w-0 flex-1", compact && "flex items-center gap-3")}>
        <h1
          className={cn(
            "font-semibold tracking-tight text-foreground",
            compact ? "text-lg md:text-xl" : "text-2xl md:text-[1.65rem]",
          )}
        >
          {headline}
        </h1>
      </div>
      {action ? <div className="relative shrink-0">{action}</div> : null}
    </div>
  );
}
