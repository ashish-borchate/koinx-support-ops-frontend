export type AgentPresenceDot = "available" | "on_call" | "away" | "offline";

/** Live presence dot — aligns with Agent Workload (Freshdesk + Exotel). */
export function agentDayStatusDotClass(
  presenceDot?: AgentPresenceDot | null,
  presenceStatusLabel?: string | null,
): string {
  if (presenceDot === "on_call") return "bg-orange-500";
  if (presenceDot === "available") return "bg-emerald-500";
  if (presenceDot === "away") return "bg-amber-500";
  if (presenceDot === "offline") return "bg-muted-foreground/45";
  const s = (presenceStatusLabel || "").toLowerCase();
  if (s.includes("on a call") || s.includes("on call")) return "bg-orange-500";
  if (s.includes("available") || s.includes("online")) return "bg-emerald-500";
  if (s.includes("away") || s.includes("break") || s.includes("lunch") || s.includes("busy")) return "bg-amber-500";
  if (s.includes("offline") || s.includes("unavailable")) return "bg-muted-foreground/45";
  return "bg-muted-foreground/35";
}

export function formatAgentDayTableNum(value: number | null | undefined, hasData = true): string {
  if (!hasData || value == null) return "—";
  return String(value);
}