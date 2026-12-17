import { cn } from "@/lib/utils";

/** Shared underline tab style (group tab strip + module subnav). */
export function hubUnderlineTabClass(active: boolean) {
  return cn(
    "relative shrink-0 border-b-2 px-3 py-2.5 text-[13px] font-medium whitespace-nowrap motion-safe:transition-colors",
    active
      ? "border-primary text-foreground"
      : "border-transparent text-muted-foreground hover:border-primary/30 hover:text-foreground",
  );
}

export const hubUnderlineNavClass = "flex gap-1 overflow-x-auto border-b border-border/70";