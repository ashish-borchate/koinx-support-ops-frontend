import { formatCalendarDate } from "@/lib/format";

/** Normalize API date keys / ISO strings to Hub calendar display (e.g. 8 Dec 2026). */
export function formatNrDisplayDate(value?: string | null) {
  if (!value) return "—";
  const trimmed = value.trim();
  const key = /^\d{4}-\d{2}-\d{2}/.test(trimmed) ? trimmed.slice(0, 10) : trimmed;
  if (/^\d{4}-\d{2}-\d{2}$/.test(key)) return formatCalendarDate(key);
  const d = new Date(trimmed);
  if (!Number.isNaN(d.getTime())) {
    return d.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    });
  }
  return trimmed;
}

export function formatAgentShortName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return fullName.trim() || "Agent";
  const first = parts[0];
  const last = parts[parts.length - 1];
  const initial = last[0]?.toUpperCase();
  return initial ? `${first} ${initial}.` : first;
}