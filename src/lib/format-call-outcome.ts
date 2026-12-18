export function formatCallOutcomeLabel(outcome: string | null | undefined): string {
  const o = (outcome || "").toLowerCase().replace(/\s+/g, "_");
  if (o === "connected") return "Connected";
  if (o === "missed_by_agent" || o === "agent_missed") return "Not answered";
  if (o === "customer_unanswered" || o === "no_answer") return "Not answered";
  if (o === "busy") return "Busy";
  if (o === "failed" || o === "error") return "Failed";
  if (!o) return "—";
  return o.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}