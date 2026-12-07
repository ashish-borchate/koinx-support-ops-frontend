type CallOutcomeFields = {
  outcome: string;
  status?: string;
  callbackClosureType?: string | null;
  callbackResolvedAgentName?: string | null;
  callbackAt?: string | null;
};

export function formatCallRecordOutcomeLabel(r: CallOutcomeFields): string {
  if (
    r.outcome === "missed_by_agent" &&
    r.callbackClosureType === "customer_reconnected"
  ) {
    const who = r.callbackResolvedAgentName?.trim() || "agent";
    const when = r.callbackAt
      ? new Date(r.callbackAt).toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        })
      : "";
    return when
      ? `Missed · resolved, customer called back (${who}, ${when})`
      : `Missed · resolved, customer called back (${who})`;
  }
  const status = (r.status || "").trim();
  if (status) return status;
  return r.outcome.replace(/_/g, " ");
}