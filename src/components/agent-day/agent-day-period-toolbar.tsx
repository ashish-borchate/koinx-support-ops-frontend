import { useMemo } from "react";
import { calendarDateIst } from "@/lib/ist-date";
import { addDays } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatAgentDayDateIst } from "@/lib/format-agent-day";

export type AgentDayDatePreset = "today" | "yesterday" | "week" | "month" | "custom";

export type AgentDayRange = { dateFrom: string; dateTo: string; preset: AgentDayDatePreset };

function mondayOfWeekIst(today: string) {
  const d = new Date(`${today}T12:00:00+05:30`);
  const day = d.getDay();
  const diff = (day + 6) % 7;
  return addDays(today, -diff);
}

export function presetToRange(
  preset: AgentDayDatePreset,
  customFrom: string,
  customTo: string,
): { dateFrom: string; dateTo: string } {
  const today = calendarDateIst(new Date());
  if (preset === "today") return { dateFrom: today, dateTo: today };
  if (preset === "yesterday") {
    const y = addDays(today, -1);
    return { dateFrom: y, dateTo: y };
  }
  if (preset === "week") return { dateFrom: mondayOfWeekIst(today), dateTo: today };
  if (preset === "month") {
    const [y, m] = today.split("-");
    return { dateFrom: `${y}-${m}-01`, dateTo: today };
  }
  if (customFrom && customTo) return { dateFrom: customFrom, dateTo: customTo };
  return { dateFrom: today, dateTo: today };
}

export function AgentDayPeriodToolbar({
  preset,
  onPresetChange,
  customFrom,
  customTo,
  onCustomFrom,
  onCustomTo,
  groupFilter,
  onGroupFilter,
  availableGroups,
}: {
  preset: AgentDayDatePreset;
  onPresetChange: (p: AgentDayDatePreset) => void;
  customFrom: string;
  customTo: string;
  onCustomFrom: (v: string) => void;
  onCustomTo: (v: string) => void;
  groupFilter: string;
  onGroupFilter: (v: string) => void;
  availableGroups: string[];
}) {
  const range = useMemo(() => presetToRange(preset, customFrom, customTo), [preset, customFrom, customTo]);
  const rangeLabel =
    range.dateFrom === range.dateTo ?
      formatAgentDayDateIst(range.dateTo)
    : `${formatAgentDayDateIst(range.dateFrom)} – ${formatAgentDayDateIst(range.dateTo)}`;

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex flex-wrap gap-1 rounded-lg border bg-muted/30 p-1">
        {(
          [
            ["today", "Today"],
            ["yesterday", "Yesterday"],
            ["week", "This week"],
            ["month", "This month"],
            ["custom", "Custom"],
          ] as const
        ).map(([id, label]) => (
          <Button
            key={id}
            type="button"
            size="sm"
            variant={preset === id ? "secondary" : "ghost"}
            className={cn("h-8 rounded-md px-3 text-xs", preset === id && "shadow-sm")}
            onClick={() => onPresetChange(id)}
          >
            {label}
          </Button>
        ))}
      </div>
      {preset === "custom" ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <input
            type="date"
            className="h-9 rounded-md border bg-background px-2"
            value={customFrom}
            onChange={(e) => onCustomFrom(e.target.value)}
          />
          <span className="text-muted-foreground">to</span>
          <input
            type="date"
            className="h-9 rounded-md border bg-background px-2"
            value={customTo}
            onChange={(e) => onCustomTo(e.target.value)}
          />
        </div>
      ) : (
        <span className="text-sm text-muted-foreground">{rangeLabel}</span>
      )}
      {availableGroups.length ? (
        <div className="ml-auto flex items-center gap-2">
          <label className="text-xs text-muted-foreground">Group</label>
          <select
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={groupFilter}
            onChange={(e) => onGroupFilter(e.target.value)}
          >
            <option value="">All groups</option>
            {availableGroups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
      ) : null}
    </div>
  );
}