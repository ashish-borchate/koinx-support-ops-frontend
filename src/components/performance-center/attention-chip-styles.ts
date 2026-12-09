import { calendarDateIst } from "@/lib/ist-date";

/** End of IST calendar day as UTC instant (23:59:59.999 IST). */
function endOfIstDayInstant(dateIst: string): Date {
  const [y, m, d] = dateIst.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 18, 29, 59, 999));
}

function workingDayEnded(dateIst: string, now = new Date()) {
  return now.getTime() > endOfIstDayInstant(dateIst).getTime();
}

export function attentionChipTone(
  chip: string,
  period: { preset?: string; startIst: string; endIst: string },
  now = new Date(),
): "good" | "amber" | "red" | "neutral" {
  if (chip === "All good") return "good";
  if (chip.startsWith("Guides ") && period.startIst === period.endIst) {
    const todayIst = calendarDateIst(now);
    if (period.startIst === todayIst && workingDayEnded(todayIst, now)) return "red";
    return "amber";
  }
  if (chip.includes("overdue")) return "red";
  if (chip.includes("Guide") || chip.includes("QA ack")) return "amber";
  return "neutral";
}