export function callbackSourceChip(row: {
  outcome?: string;
  ivrDrop?: boolean;
  afterHours?: boolean;
  source?: string;
}): string {
  if (row.source === "ivr_drop" || row.ivrDrop || row.outcome === "ivr_callback") return "IVR drop";
  if (row.source === "outside_hours" || row.afterHours || row.outcome === "after_hours_callback") {
    return "Outside hours";
  }
  return "Agent miss";
}

export function missedByCell(row: {
  outcome?: string;
  ivrDrop?: boolean;
  afterHours?: boolean;
  agentName?: string | null;
}): string {
  const chip = callbackSourceChip(row);
  if (chip === "IVR drop") return "IVR drop";
  if (chip === "Outside hours") return "Outside hours";
  return row.agentName?.trim() || "—";
}