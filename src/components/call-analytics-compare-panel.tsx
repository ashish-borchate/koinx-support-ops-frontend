import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftRight, GitCompare, Users, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { DataRefreshShell, ErrorBlock, LoadingBlock } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { IstDatePicker } from "@/components/ui/ist-date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { api } from "@/lib/api";
import {
  addDays,
  currentWeekStart,
  formatNumber,
  lastCompletedWeekStart,
  monthKey,
  previousMonthKey,
} from "@/lib/format";
import { STALE } from "@/lib/query-client";

type DatePreset = "yesterday" | "this_week" | "last_week" | "this_month" | "last_month" | "custom";

const PRESET_LABELS: Record<DatePreset, string> = {
  yesterday: "Yesterday",
  this_week: "This week",
  last_week: "Last week",
  this_month: "This month",
  last_month: "Last month",
  custom: "Custom range",
};

function calendarDateIst(d = new Date()) {
  return new Date(d.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function lastMonthRange() {
  const mk = previousMonthKey(monthKey());
  const [y, m] = mk.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
  return { from: `${mk}-01`, to: `${mk}-${String(lastDay).padStart(2, "0")}` };
}

function applyDatePreset(
  p: DatePreset,
  setPreset: (v: DatePreset) => void,
  setFrom: (v: string) => void,
  setTo: (v: string) => void,
) {
  setPreset(p);
  const y = addDays(calendarDateIst(), -1);
  if (p === "yesterday") {
    setFrom(y);
    setTo(y);
    return;
  }
  if (p === "this_week") {
    const weekStart = currentWeekStart();
    const today = calendarDateIst();
    setFrom(weekStart);
    setTo(today < weekStart ? weekStart : today);
    return;
  }
  if (p === "last_week") {
    const w = lastCompletedWeekStart();
    setFrom(w);
    setTo(addDays(w, 6));
    return;
  }
  if (p === "this_month") {
    const monthStart = `${monthKey()}-01`;
    const today = calendarDateIst();
    setFrom(monthStart);
    setTo(today < monthStart ? monthStart : today);
    return;
  }
  if (p === "last_month") {
    const r = lastMonthRange();
    setFrom(r.from);
    setTo(r.to);
  }
}

type TeamMetrics = {
  inboundAnswerRate: number | null;
  missed: number;
  openCallbacks: number;
  callbacksDone: number;
  teamCallbackRate: number | null;
  avgTimeToCallbackSec: number | null;
  ivrAbandoned: number;
  ivrCallbacks: number;
  totalOutbound: number;
  outboundConnectRate: number | null;
};

type AgentMetrics = {
  agentPhone: string;
  agentName: string;
  outbound: number;
  inboundAnswerRate: number | null;
  missed: number;
  avgTimeToCallbackSec: number | null;
  shortCalls: number;
  shortCallsAvailable: boolean;
};

type CompareMode = "team_agent" | "agent_agent";

type CompareRow = {
  label: string;
  hint: "higher" | "lower" | "neutral";
  leftTeam: (t: TeamMetrics) => string;
  leftAgent: (a: AgentMetrics) => string;
  rightTeam: (t: TeamMetrics) => string;
  rightAgent: (a: AgentMetrics) => string;
};

const COMPARE_ROWS: CompareRow[] = [
  {
    label: "Outbound calls",
    hint: "neutral",
    leftTeam: (t) => formatNumber(t.totalOutbound, 0),
    leftAgent: (a) => formatNumber(a.outbound, 0),
    rightTeam: (t) => formatNumber(t.totalOutbound, 0),
    rightAgent: (a) => formatNumber(a.outbound, 0),
  },
  {
    label: "Missed calls",
    hint: "lower",
    leftTeam: (t) => formatNumber(t.missed, 0),
    leftAgent: (a) => formatNumber(a.missed, 0),
    rightTeam: (t) => formatNumber(t.missed, 0),
    rightAgent: (a) => formatNumber(a.missed, 0),
  },
  {
    label: "Inbound answer rate",
    hint: "higher",
    leftTeam: (t) => fmtRate(t.inboundAnswerRate),
    leftAgent: (a) => fmtRate(a.inboundAnswerRate),
    rightTeam: (t) => fmtRate(t.inboundAnswerRate),
    rightAgent: (a) => fmtRate(a.inboundAnswerRate),
  },
  {
    label: "Outbound connect rate",
    hint: "higher",
    leftTeam: (t) => fmtRate(t.outboundConnectRate),
    leftAgent: () => "—",
    rightTeam: (t) => fmtRate(t.outboundConnectRate),
    rightAgent: () => "—",
  },
  {
    label: "IVR drops",
    hint: "lower",
    leftTeam: (t) => formatNumber(t.ivrAbandoned + t.ivrCallbacks, 0),
    leftAgent: () => "—",
    rightTeam: (t) => formatNumber(t.ivrAbandoned + t.ivrCallbacks, 0),
    rightAgent: () => "—",
  },
  {
    label: "Open callbacks",
    hint: "lower",
    leftTeam: (t) => formatNumber(t.openCallbacks, 0),
    leftAgent: () => "—",
    rightTeam: (t) => formatNumber(t.openCallbacks, 0),
    rightAgent: () => "—",
  },
  {
    label: "Callback rate",
    hint: "higher",
    leftTeam: (t) => fmtRate(t.teamCallbackRate),
    leftAgent: () => "—",
    rightTeam: (t) => fmtRate(t.teamCallbackRate),
    rightAgent: () => "—",
  },
  {
    label: "Avg time to callback",
    hint: "lower",
    leftTeam: (t) => fmtDuration(t.avgTimeToCallbackSec),
    leftAgent: (a) => fmtDuration(a.avgTimeToCallbackSec),
    rightTeam: (t) => fmtDuration(t.avgTimeToCallbackSec),
    rightAgent: (a) => fmtDuration(a.avgTimeToCallbackSec),
  },
  {
    label: "Short calls",
    hint: "lower",
    leftTeam: () => "—",
    leftAgent: (a) => (a.shortCallsAvailable ? formatNumber(a.shortCalls, 0) : "CSV"),
    rightTeam: () => "—",
    rightAgent: (a) => (a.shortCallsAvailable ? formatNumber(a.shortCalls, 0) : "CSV"),
  },
];

function fmtRate(v: number | null) {
  return v != null ? `${v}%` : "—";
}

function fmtDuration(sec: number | null) {
  if (sec == null) return "—";
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

function parseMetricNumber(text: string): number | null {
  if (!text || text === "—" || text === "CSV") return null;
  const pct = text.match(/^([\d.]+)%$/);
  if (pct) return Number(pct[1]);
  const sec = text.match(/^(\d+)s$/);
  if (sec) return Number(sec[1]);
  const minSec = text.match(/^(\d+)m\s*(\d+)s$/);
  if (minSec) return Number(minSec[1]) * 60 + Number(minSec[2]);
  const digits = text.replace(/,/g, "");
  if (/^\d+$/.test(digits)) return Number(digits);
  return null;
}

function barWidths(left: string, right: string): { leftPct: number; rightPct: number } | null {
  const a = parseMetricNumber(left);
  const b = parseMetricNumber(right);
  if (a == null || b == null) return null;
  if (a === 0 && b === 0) return { leftPct: 50, rightPct: 50 };
  const max = Math.max(a, b, 1);
  return { leftPct: (a / max) * 100, rightPct: (b / max) * 100 };
}

function betterSide(
  left: string,
  right: string,
  hint: CompareRow["hint"],
): "left" | "right" | "tie" | null {
  if (hint === "neutral") return null;
  const a = parseMetricNumber(left);
  const b = parseMetricNumber(right);
  if (a == null || b == null || a === b) return a != null && b != null && a === b ? "tie" : null;
  if (hint === "higher") return a > b ? "left" : "right";
  return a < b ? "left" : "right";
}

function AgentSelect({
  agents,
  value,
  onChange,
  placeholder,
}: {
  agents: AgentMetrics[];
  value: string;
  onChange: (phone: string) => void;
  placeholder: string;
}) {
  const safeValue = value && agents.some((a) => a.agentPhone === value) ? value : agents[0]?.agentPhone ?? "";
  if (!agents.length) {
    return <span className="text-sm text-muted-foreground">No agents in range</span>;
  }
  if (agents.length === 1) {
    return <span className="text-sm font-medium">{agents[0]!.agentName}</span>;
  }
  return (
    <Select value={safeValue || undefined} onValueChange={onChange}>
      <SelectTrigger className="h-9 w-full bg-card">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="z-[320]">
        {agents.map((a) => (
          <SelectItem key={a.agentPhone} value={a.agentPhone}>
            {a.agentName}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function CompareColumnCard({
  title,
  subtitle,
  tone,
  icon,
}: {
  title: string;
  subtitle?: string;
  tone: "team" | "agentA" | "agentB";
  icon: React.ReactNode;
}) {
  const toneClass =
    tone === "team"
      ? "border-sky-500/30 bg-gradient-to-br from-sky-500/15 to-sky-500/5"
      : tone === "agentA"
        ? "border-violet-500/30 bg-gradient-to-br from-violet-500/15 to-violet-500/5"
        : "border-emerald-500/30 bg-gradient-to-br from-emerald-500/15 to-emerald-500/5";
  return (
    <div className={cn("flex min-w-0 flex-1 items-center gap-3 rounded-xl border p-3", toneClass)}>
      <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-background/80 text-muted-foreground shadow-sm">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold leading-tight">{title}</p>
        {subtitle ? <p className="truncate font-mono text-[10px] text-muted-foreground">{subtitle}</p> : null}
      </div>
    </div>
  );
}

export function CallAnalyticsCompareRecordsButton({
  onClick,
  className,
}: {
  onClick: () => void;
  className?: string;
}) {
  return (
    <Button type="button" variant="default" size="sm" className={cn("h-9 gap-1.5", className)} onClick={onClick}>
      <GitCompare className="size-3.5" />
      Compare records
    </Button>
  );
}

export function CallAnalyticsCompareSheet({
  open,
  onOpenChange,
  context,
  initialAgentPhone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  context: "team" | "agent";
  initialAgentPhone?: string;
}) {
  const [preset, setPreset] = useState<DatePreset>("last_month");
  const [from, setFrom] = useState(() => lastMonthRange().from);
  const [to, setTo] = useState(() => lastMonthRange().to);
  const [mode, setMode] = useState<CompareMode>(context === "team" ? "team_agent" : "agent_agent");
  const [agentLeft, setAgentLeft] = useState("");
  const [agentRight, setAgentRight] = useState("");

  const rangeLabel = from === to ? from : `${from} → ${to}`;

  const metricsQ = useQuery({
    queryKey: ["call-analytics-metrics-compare", from, to],
    queryFn: () =>
      api<{ team: TeamMetrics; agents: AgentMetrics[] }>(
        `/api/call-analytics/metrics?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      ),
    enabled: open && from <= to,
    staleTime: STALE.operational,
  });

  const team = metricsQ.data?.team;
  const agents = metricsQ.data?.agents ?? [];
  const loading = metricsQ.isLoading || (metricsQ.isFetching && !metricsQ.data);
  const metricsRefreshing = Boolean(metricsQ.data) && metricsQ.isFetching && !loading;
  const errorMessage = metricsQ.isError ? (metricsQ.error as Error).message : null;

  useEffect(() => {
    if (!open) return;
    setMode(context === "team" ? "team_agent" : "agent_agent");
  }, [open, context]);

  useEffect(() => {
    if (!agents.length) {
      setAgentLeft("");
      setAgentRight("");
      return;
    }
    const seed = initialAgentPhone && agents.some((a) => a.agentPhone === initialAgentPhone)
      ? initialAgentPhone
      : agents[0]!.agentPhone;
    if (!agents.some((a) => a.agentPhone === agentLeft)) setAgentLeft(seed);
    if (!agents.some((a) => a.agentPhone === agentRight)) {
      const other = agents.find((a) => a.agentPhone !== seed);
      setAgentRight(other?.agentPhone ?? seed);
    }
  }, [agents, agentLeft, agentRight, initialAgentPhone]);

  const agentA = agents.find((a) => a.agentPhone === agentLeft) ?? null;
  const agentB = agents.find((a) => a.agentPhone === agentRight) ?? null;

  const leftHeader = mode === "team_agent" ? "Team (all calls)" : (agentA?.agentName ?? "Agent A");
  const rightHeader = agentB?.agentName ?? "Agent";

  const tableRows = useMemo(() => {
    if (!team) return [];
    const leftIsTeam = mode === "team_agent";
    return COMPARE_ROWS.map((row) => {
      const leftText = leftIsTeam ? row.leftTeam(team) : agentA ? row.leftAgent(agentA) : "—";
      const rightText = agentB ? row.rightAgent(agentB) : "—";
      return {
        label: row.label,
        hint: row.hint,
        leftText,
        rightText,
        bars: barWidths(leftText, rightText),
        winner: betterSide(leftText, rightText, row.hint),
      };
    });
  }, [agentA, agentB, mode, team]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className={cn(
          "flex h-full w-[min(96vw,42rem)] max-w-[42rem] flex-col gap-0 border-l p-0",
          "sm:max-w-[42rem]",
        )}
      >
        <SheetHeader className="shrink-0 border-b bg-gradient-to-r from-primary/10 via-background to-background px-4 py-4 pr-12">
          <SheetTitle className="flex items-center gap-2 text-lg">
            <GitCompare className="size-5 text-primary" />
            Compare records
          </SheetTitle>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 space-y-4">
          <div className="flex flex-col gap-3 rounded-xl border bg-card/60 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Period</p>
            <div className="flex flex-col gap-2">
              <Select value={preset} onValueChange={(v) => applyDatePreset(v as DatePreset, setPreset, setFrom, setTo)}>
                <SelectTrigger className="h-9 w-full bg-card">
                  <SelectValue>{PRESET_LABELS[preset]}</SelectValue>
                </SelectTrigger>
                <SelectContent className="z-[320]">
                  <SelectItem value="yesterday">Yesterday</SelectItem>
                  <SelectItem value="this_week">This week</SelectItem>
                  <SelectItem value="last_week">Last week</SelectItem>
                  <SelectItem value="this_month">This month</SelectItem>
                  <SelectItem value="last_month">Last month</SelectItem>
                  <SelectItem value="custom">Custom range</SelectItem>
                </SelectContent>
              </Select>
              {preset === "custom" ? (
                <div className="grid grid-cols-2 gap-2">
                  <IstDatePicker
                    value={from}
                    onChange={(v) => {
                      setFrom(v);
                      setPreset("custom");
                    }}
                    className="h-9 w-full bg-card"
                  />
                  <IstDatePicker
                    value={to}
                    onChange={(v) => {
                      setTo(v);
                      setPreset("custom");
                    }}
                    className="h-9 w-full bg-card"
                  />
                </div>
              ) : (
                <p className="rounded-md border bg-background px-3 py-2 text-sm tabular-nums text-muted-foreground">
                  {rangeLabel}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border bg-card/60 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Comparison type</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode("team_agent")}
                className={cn(
                  "rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                  mode === "team_agent"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border hover:bg-muted/50",
                )}
              >
                <span className="flex items-center gap-1.5 font-medium">
                  <Users className="size-3.5" /> Team vs agent
                </span>
                <span className="mt-0.5 block text-[11px] text-muted-foreground">Team totals against one agent</span>
              </button>
              <button
                type="button"
                onClick={() => setMode("agent_agent")}
                className={cn(
                  "rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                  mode === "agent_agent"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border hover:bg-muted/50",
                )}
              >
                <span className="flex items-center gap-1.5 font-medium">
                  <ArrowLeftRight className="size-3.5" /> Agent vs agent
                </span>
                <span className="mt-0.5 block text-[11px] text-muted-foreground">Two agents side by side</span>
              </button>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {mode === "agent_agent" ? (
                <div className="space-y-1">
                  <p className="text-[11px] font-medium text-muted-foreground">First agent</p>
                  <AgentSelect agents={agents} value={agentLeft} onChange={setAgentLeft} placeholder="Agent A" />
                </div>
              ) : null}
              <div className={cn("space-y-1", mode === "team_agent" && "sm:col-span-2 sm:max-w-md")}>
                <p className="text-[11px] font-medium text-muted-foreground">
                  {mode === "team_agent" ? "Compare to agent" : "Second agent"}
                </p>
                <AgentSelect agents={agents} value={agentRight} onChange={setAgentRight} placeholder="Agent" />
              </div>
            </div>
          </div>

          {loading ? <LoadingBlock label="Loading metrics for comparison…" /> : null}
          {errorMessage ? <ErrorBlock message={errorMessage} /> : null}

          {team && tableRows.length && !loading ? (
            <DataRefreshShell refreshing={metricsRefreshing} label="Updating comparison…" compactOverlay>
            <>
              <div className="flex flex-col gap-2 sm:flex-row">
                <CompareColumnCard
                  title={leftHeader}
                  subtitle={mode === "team_agent" ? "Team aggregate" : agentA?.agentPhone}
                  tone={mode === "team_agent" ? "team" : "agentA"}
                  icon={
                    mode === "team_agent" ? (
                      <Users className="size-4" />
                    ) : (
                      <span className="text-xs font-bold">{initials(leftHeader)}</span>
                    )
                  }
                />
                <CompareColumnCard
                  title={rightHeader}
                  subtitle={agentB?.agentPhone}
                  tone="agentB"
                  icon={<User className="size-4" />}
                />
              </div>

              <ul className="space-y-2">
                {tableRows.map((row) => (
                  <li
                    key={row.label}
                    className="rounded-xl border bg-card/80 p-3 shadow-sm transition-colors hover:bg-card"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-foreground">{row.label}</span>
                      {row.winner && row.winner !== "tie" ? (
                        <span className="text-[10px] font-medium uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                          {row.winner === "left" ? "← better" : "better →"}
                        </span>
                      ) : null}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div
                        className={cn(
                          "rounded-lg border px-2.5 py-2 text-center tabular-nums text-sm font-semibold",
                          row.winner === "left" && "border-emerald-500/40 bg-emerald-500/10",
                        )}
                      >
                        {row.leftText}
                      </div>
                      <div
                        className={cn(
                          "rounded-lg border px-2.5 py-2 text-center tabular-nums text-sm font-semibold",
                          row.winner === "right" && "border-emerald-500/40 bg-emerald-500/10",
                        )}
                      >
                        {row.rightText}
                      </div>
                    </div>
                    {row.bars ? (
                      <div className="mt-2 flex h-1.5 gap-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className="rounded-full bg-sky-500/70 transition-all"
                          style={{ width: `${row.bars.leftPct}%` }}
                        />
                        <div
                          className="rounded-full bg-emerald-500/70 transition-all"
                          style={{ width: `${row.bars.rightPct}%` }}
                        />
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </>
            </DataRefreshShell>
          ) : !loading && !errorMessage ? (
            <p className="text-sm text-muted-foreground">
              No metrics for this period. Pick another range above or upload CDR.
            </p>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}