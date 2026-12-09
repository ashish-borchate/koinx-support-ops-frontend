import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DateRangeDialog } from "@/components/date-range-dialog";
import { formatCalendarDate } from "@/lib/format";
import { resolveDatePreset, type DatePresetId } from "@/lib/support-analytics-date-presets";
import { cn } from "@/lib/utils";
import type { CoachingPeriod } from "./types";

const PERIOD_PRESETS: { value: CoachingPeriod | DatePresetId; label: string }[] = [
  { value: "all", label: "All time" },
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "this_week", label: "This week" },
  { value: "last_week", label: "Last week" },
  { value: "this_month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "custom", label: "Custom…" },
];

const STATUS_OPTS = [
  { value: "all", label: "All statuses" },
  { value: "Pending", label: "Open" },
  { value: "In Progress", label: "In progress" },
  { value: "Pending Acknowledgement", label: "Awaiting ack" },
  { value: "Acknowledgement Disputed", label: "Disputed" },
  { value: "Completed", label: "Completed" },
];

const SOURCE_OPTS = [
  { value: "all", label: "All sources" },
  { value: "qa", label: "QA" },
  { value: "negative_review", label: "DSAT" },
  { value: "manual", label: "Manual" },
];

export type CoachingToolbarState = {
  q: string;
  status: string;
  agent: string;
  source: string;
  owner: string;
  period: CoachingPeriod;
  customFrom: string;
  customTo: string;
};

type Props = {
  teamView: boolean;
  state: CoachingToolbarState;
  onChange: (patch: Partial<CoachingToolbarState>) => void;
  agents: { id: string; name: string }[];
  owners: { id: string; name: string }[];
  onClearAll: () => void;
};

export function CoachingToolbar({ teamView, state, onChange, agents, owners, onClearAll }: Props) {
  const [rangeOpen, setRangeOpen] = useState(false);

  const periodLabel = useMemo(() => {
    if (state.period === "custom" && state.customFrom && state.customTo) {
      return `${formatCalendarDate(state.customFrom)} – ${formatCalendarDate(state.customTo)}`;
    }
    return PERIOD_PRESETS.find((p) => p.value === state.period)?.label ?? state.period;
  }, [state.period, state.customFrom, state.customTo]);

  const activeChips = useMemo(() => {
    const chips: { key: string; label: string; onRemove: () => void }[] = [];
    if (state.q.trim()) chips.push({ key: "q", label: `Search: ${state.q.trim()}`, onRemove: () => onChange({ q: "" }) });
    if (state.status !== "all") {
      const l = STATUS_OPTS.find((o) => o.value === state.status)?.label ?? state.status;
      chips.push({ key: "status", label: `Status: ${l}`, onRemove: () => onChange({ status: "all" }) });
    }
    if (teamView && state.agent !== "all") {
      const l = agents.find((a) => a.id === state.agent)?.name ?? state.agent;
      chips.push({ key: "agent", label: `Agent: ${l}`, onRemove: () => onChange({ agent: "all" }) });
    }
    if (state.source !== "all") {
      const l = SOURCE_OPTS.find((o) => o.value === state.source)?.label ?? state.source;
      chips.push({ key: "source", label: `Source: ${l}`, onRemove: () => onChange({ source: "all" }) });
    }
    if (teamView && state.owner !== "all") {
      const l =
        state.owner === "unassigned" ? "Unassigned" : owners.find((o) => o.id === state.owner)?.name ?? state.owner;
      chips.push({ key: "owner", label: `Owner: ${l}`, onRemove: () => onChange({ owner: "all" }) });
    }
    if (state.period !== "this_month") {
      chips.push({ key: "period", label: `Period: ${periodLabel}`, onRemove: () => onChange({ period: "this_month", customFrom: "", customTo: "" }) });
    }
    return chips;
  }, [state, teamView, agents, owners, periodLabel, onChange]);

  const onPeriodSelect = (value: string) => {
    if (value === "custom") {
      setRangeOpen(true);
      return;
    }
    onChange({ period: value as CoachingPeriod, customFrom: "", customTo: "" });
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card/60 p-2.5 shadow-[var(--shadow-card)]">
        <Input
          placeholder="Search agent, reason, source…"
          value={state.q}
          onChange={(e) => onChange({ q: e.target.value })}
          className="h-9 min-w-[10rem] flex-1 bg-background"
        />
        <Select value={state.status} onValueChange={(v) => onChange({ status: v })}>
          <SelectTrigger className="h-9 w-[9.5rem]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {teamView ? (
          <Select value={state.agent} onValueChange={(v) => onChange({ agent: v })}>
            <SelectTrigger className="h-9 w-[9rem]">
              <SelectValue placeholder="Agent" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All agents</SelectItem>
              {agents.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <Select value={state.source} onValueChange={(v) => onChange({ source: v })}>
          <SelectTrigger className="h-9 w-[8.5rem]">
            <SelectValue placeholder="Source" />
          </SelectTrigger>
          <SelectContent>
            {SOURCE_OPTS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {teamView ? (
          <Select value={state.owner} onValueChange={(v) => onChange({ owner: v })}>
            <SelectTrigger className="h-9 w-[9rem]">
              <SelectValue placeholder="Owner" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All owners</SelectItem>
              <SelectItem value="unassigned">Unassigned</SelectItem>
              {owners.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <Select value={state.period === "custom" ? "custom" : state.period} onValueChange={onPeriodSelect}>
          <SelectTrigger className="h-9 w-[9.5rem]">
            <SelectValue placeholder="Date range" />
          </SelectTrigger>
          <SelectContent>
            {PERIOD_PRESETS.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="hidden text-xs text-muted-foreground xl:inline">{periodLabel}</span>
      </div>

      {activeChips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 px-0.5">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onRemove}
              className={cn(
                "inline-flex max-w-full items-center gap-1 rounded-full border border-border/60 bg-muted/30 py-0.5 pr-1.5 pl-2 text-[11px] font-medium",
              )}
            >
              <span className="truncate">{chip.label}</span>
              <X className="size-3 shrink-0 opacity-60" />
            </button>
          ))}
          <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={onClearAll}>
            Clear all
          </Button>
        </div>
      ) : null}

      <DateRangeDialog
        open={rangeOpen}
        onOpenChange={setRangeOpen}
        initialFrom={state.customFrom || resolveDatePreset("thisMonth").from}
        initialTo={state.customTo || resolveDatePreset("thisMonth").to}
        onConfirm={(from, to) => onChange({ period: "custom", customFrom: from, customTo: to })}
      />
    </div>
  );
}