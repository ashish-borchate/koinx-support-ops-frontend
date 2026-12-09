import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatMonth, formatWeek, recentMonths, recentWeeks } from "@/lib/format";

export function KpiPeriodControl({
  periodType,
  onPeriodTypeChange,
  week,
  onWeekChange,
  month,
  onMonthChange,
}: {
  periodType: "weekly" | "monthly";
  onPeriodTypeChange: (v: "weekly" | "monthly") => void;
  week: string;
  onWeekChange: (v: string) => void;
  month: string;
  onMonthChange: (v: string) => void;
}) {
  return (
    <>
      <Select value={periodType} onValueChange={(v) => onPeriodTypeChange(v as "weekly" | "monthly")}>
        <SelectTrigger className="h-9 w-[7.5rem] bg-card" aria-label="Period type">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="weekly">Weekly</SelectItem>
          <SelectItem value="monthly">Monthly</SelectItem>
        </SelectContent>
      </Select>
      {periodType === "weekly" ? (
        <Select value={week} onValueChange={onWeekChange}>
          <SelectTrigger className="h-9 min-w-[11rem] bg-card" aria-label="Reporting week">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[...recentWeeks(12)].reverse().map((item) => (
              <SelectItem key={item} value={item}>
                {formatWeek(item)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <Select value={month} onValueChange={onMonthChange}>
          <SelectTrigger className="h-9 min-w-[11rem] bg-card" aria-label="Reporting month">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[...recentMonths()].reverse().map((item) => (
              <SelectItem key={item} value={item}>
                {formatMonth(item)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </>
  );
}