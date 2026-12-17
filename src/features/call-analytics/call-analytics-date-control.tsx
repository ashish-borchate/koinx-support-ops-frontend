import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  type CallAnalyticsDatePreset,
  HISTORICAL_PRESET_LABELS,
  resolveCallAnalyticsPresetRange,
} from "@/lib/call-analytics-date-range";
import { formatMonth, monthKey } from "@/lib/format";
import { monthGridDateKeys, shiftMonthKey } from "@/lib/ist-calendar-grid";
import { cn } from "@/lib/utils";
import { DOW_LABELS } from "@/components/agent-calendar/constants";

const PRESET_LABELS: Record<CallAnalyticsDatePreset, string> = {
  today: "Live today",
  yesterday: "Yesterday",
  this_week: "This week",
  last_week: "Last week",
  this_month: "This month",
  last_month: "Last month",
  custom: "Custom",
};

function formatRangeChip(from: string, to: string) {
  const fmt = (d: string) =>
    new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return from === to ? fmt(from) : `${fmt(from)} – ${fmt(to)}`;
}

function RangeMonth({
  viewMonth,
  rangeFrom,
  rangeTo,
  picking,
  onPick,
}: {
  viewMonth: string;
  rangeFrom: string;
  rangeTo: string;
  picking: "start" | "end";
  onPick: (d: string) => void;
}) {
  const grid = useMemo(() => monthGridDateKeys(viewMonth), [viewMonth]);
  const monthPrefix = `${viewMonth}-`;
  const low = rangeFrom <= rangeTo ? rangeFrom : rangeTo;
  const high = rangeFrom <= rangeTo ? rangeTo : rangeFrom;

  return (
    <div className="w-[min(16rem,42vw)]">
      <p className="mb-2 text-center text-xs font-semibold text-muted-foreground">{formatMonth(viewMonth)}</p>
      <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] text-muted-foreground">
        {DOW_LABELS.map((d) => (
          <span key={d} className="py-0.5 font-medium">
            {d}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {grid.map((d) => {
          const inMonth = d.startsWith(monthPrefix);
          const inRange = d >= low && d <= high;
          const isEnd = d === rangeFrom || d === rangeTo;
          return (
            <button
              key={d}
              type="button"
              disabled={!inMonth}
              onClick={() => inMonth && onPick(d)}
              className={cn(
                "h-8 rounded-md text-xs tabular-nums transition-colors",
                !inMonth && "invisible",
                inMonth && !inRange && "hover:bg-muted",
                inRange && "bg-primary/15",
                isEnd && "bg-primary text-primary-foreground",
              )}
            >
              {d.slice(8)}
            </button>
          );
        })}
      </div>
      <p className="mt-1 text-center text-[10px] text-muted-foreground">
        {picking === "start" ? "Select start" : "Select end"}
      </p>
    </div>
  );
}

export function CallAnalyticsDateControl({
  preset,
  from,
  to,
  onPresetChange,
  onRangeApply,
}: {
  preset: CallAnalyticsDatePreset;
  from: string;
  to: string;
  onPresetChange: (p: CallAnalyticsDatePreset) => void;
  onRangeApply: (from: string, to: string) => void;
}) {
  const [customOpen, setCustomOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState(from);
  const [draftTo, setDraftTo] = useState(to);
  const [picking, setPicking] = useState<"start" | "end">("start");
  const [leftMonth, setLeftMonth] = useState(() => from.slice(0, 7) || monthKey());

  useEffect(() => {
    if (customOpen) {
      setDraftFrom(from);
      setDraftTo(to);
      setPicking("start");
      setLeftMonth(from.slice(0, 7) || monthKey());
    }
  }, [customOpen, from, to]);

  const rightMonth = shiftMonthKey(leftMonth, 1);

  const onPick = (d: string) => {
    if (picking === "start") {
      setDraftFrom(d);
      setDraftTo(d);
      setPicking("end");
      return;
    }
    if (d < draftFrom) {
      setDraftTo(draftFrom);
      setDraftFrom(d);
    } else {
      setDraftTo(d);
    }
    setPicking("start");
  };

  const handlePreset = (p: CallAnalyticsDatePreset) => {
    if (p === "custom") {
      onPresetChange("custom");
      setCustomOpen(true);
      return;
    }
    const r = resolveCallAnalyticsPresetRange(p);
    onPresetChange(p);
    onRangeApply(r.from, r.to);
  };

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <Select
        value={preset === "custom" ? "custom" : preset}
        onValueChange={(v) => handlePreset(v as CallAnalyticsDatePreset)}
      >
        <SelectTrigger className="h-9 w-[8.25rem] bg-card text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(PRESET_LABELS) as CallAnalyticsDatePreset[]).map((k) => (
            <SelectItem key={k} value={k}>
              {PRESET_LABELS[k]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {preset === "custom" ? (
        <Popover open={customOpen} onOpenChange={setCustomOpen}>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" size="sm" className="h-9 max-w-[9rem] truncate px-2.5 text-xs tabular-nums">
              {formatRangeChip(from, to)}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-auto max-w-[calc(100vw-2rem)] p-0">
            <div className="flex flex-col gap-0 sm:flex-row">
              <div className="flex flex-col gap-0.5 border-b border-border p-3 sm:border-b-0 sm:border-r">
                {(
                  [
                    "today",
                    "yesterday",
                    "this_week",
                    "last_week",
                    "this_month",
                    "last_month",
                  ] as const
                ).map((p) => (
                  <button
                    key={p}
                    type="button"
                    className="rounded-md px-3 py-1.5 text-left text-sm hover:bg-muted"
                    onClick={() => {
                      const r = resolveCallAnalyticsPresetRange(p);
                      onPresetChange(p);
                      onRangeApply(r.from, r.to);
                      setCustomOpen(false);
                    }}
                  >
                    {p === "today" ? "Live today" : HISTORICAL_PRESET_LABELS[p]}
                  </button>
                ))}
              </div>
              <div className="p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <Button type="button" size="icon" variant="ghost" className="size-7" aria-label="Previous month" title="Previous month" onClick={() => setLeftMonth(shiftMonthKey(leftMonth, -1))}>
                    <ChevronLeft className="size-4" />
                  </Button>
                  <Button type="button" size="icon" variant="ghost" className="size-7" aria-label="Next month" title="Next month" onClick={() => setLeftMonth(shiftMonthKey(leftMonth, 1))}>
                    <ChevronRight className="size-4" />
                  </Button>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <RangeMonth viewMonth={leftMonth} rangeFrom={draftFrom} rangeTo={draftTo} picking={picking} onPick={onPick} />
                  <RangeMonth viewMonth={rightMonth} rangeFrom={draftFrom} rangeTo={draftTo} picking={picking} onPick={onPick} />
                </div>
                <div className="mt-3 flex justify-end gap-2 border-t border-border pt-3">
                  <Button type="button" size="sm" variant="ghost" onClick={() => setCustomOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const low = draftFrom <= draftTo ? draftFrom : draftTo;
                      const high = draftFrom <= draftTo ? draftTo : draftFrom;
                      onPresetChange("custom");
                      onRangeApply(low, high);
                      setCustomOpen(false);
                    }}
                  >
                    Apply
                  </Button>
                </div>
              </div>
            </div>
          </PopoverContent>
        </Popover>
      ) : null}
    </div>
  );
}