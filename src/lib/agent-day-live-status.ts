/** Live presence dot on Agent Day table (from Support Analytics activity). */
export function agentDayStatusDotClass(presenceStatusLabel?: string | null): string {
  const s = (presenceStatusLabel || "").toLowerCase();
  if (s.includes("on a call") || s.includes("on call")) return "bg-orange-500";
  if (s.includes("available") || s.includes("online")) return "bg-emerald-500";
  if (s.includes("away") || s.includes("break") || s.includes("lunch") || s.includes("busy")) return "bg-amber-500";
  if (s.includes("offline")) return "bg-muted-foreground/45";
  return "bg-muted-foreground/35";
}

export function formatAgentDayTableNum(value: number | null | undefined, hasData = true): string {
  if (!hasData || value == null) return "—";
  return String(value);
}