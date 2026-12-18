import { formatIstTimeShort } from "@/lib/ist-date";

export function formatIstTime(iso: string | null | undefined): string {
  return formatIstTimeShort(iso);
}

/** e.g. 18 Dec 2026 */
export function formatIstLongDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(d);
}