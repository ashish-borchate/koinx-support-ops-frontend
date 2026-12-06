import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ErrorBlock, LoadingBlock, SectionHeader } from "@/components/bits";
import { IstDatePicker } from "@/components/ui/ist-date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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

type TeamMetrics = {
  totalInbound: number;
  totalOutbound: number;
  connected: number;
  outboundConnectRate: number | null;
  inboundAnswerRate: number | null;
  missed: number;
  ivrAbandoned: number;
  callbacksDone: number;
  openCallbacks: number;
  teamCallbackRate: number | null;
  avgTimeToCallbackSec: number | null;
  totalTalkTimeSec: number;
  avgTalkTimeSec: number | null;
  repeatCallers: number;
};

type AgentMetrics = TeamMetrics & {
  agentPhone: string;
  agentName: string;
  callsReceived: number;
  callsAnswered: number;
  outbound: number;
  callbacksByAgent: number;
  missedClosedByTeammate: number;
  agentCallbackRate: number | null;
  shortCalls: number;
};

type CompareMode = "team_agent" | "agent_agent";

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

function fmtDuration(sec: number) {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

function fmtRate(v: number | null) {
  return v != null ? `${v}%` : "—";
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
    setFrom(currentWeekStart());
    setTo(y);
    return;
  }
  if (p === "last_week") {
    const w = lastCompletedWeekStart();
    setFrom(w);
    setTo(addDays(w, 6));
    return;
  }
  if (p === "this_month") {
    setFrom(`${monthKey()}-01`);
    setTo(y);
    return;
  }
  if (p === "last_month") {
    const r = lastMonthRange();
    setFrom(r.from);
    setTo(r.to);
  }
}

type CompareRow = {
  label: string;
  leftTeam: (t: TeamMetrics) => string;
  leftAgent: (a: AgentMetrics) => string;
  rightTeam: (t: TeamMetrics) => string;
  rightAgent: (a: AgentMetrics) => string;
  delta?: (left: number | null, right: number | null) => string;
  leftNumTeam?: (t: TeamMetrics) => number | null;
  leftNumAgent?: (a: AgentMetrics) => number | null;
  rightNumTeam?: (t: TeamMetrics) => number | null;
  rightNumAgent?: (a: AgentMetrics) => number | null;
};

const COMPARE_ROWS: CompareRow[] = [
  {
    label: "Inbound volume",
    leftTeam: (t) => formatNumber(t.totalInbound, 0),
    leftAgent: (a) => formatNumber(a.callsReceived, 0),
    rightTeam: (t) => formatNumber(t.totalInbound, 0),
    rightAgent: (a) => formatNumber(a.callsReceived, 0),
    leftNumTeam: (t) => t.totalInbound,
    leftNumAgent: (a) => a.callsReceived,
    rightNumTeam: (t) => t.totalInbound,
    rightNumAgent: (a) => a.callsReceived,
    delta: (l, r) => (l == null || r == null ? "—" : formatSigned(l, r)),
  },
  {
    label: "Outbound volume",
    leftTeam: (t) => formatNumber(t.totalOutbound, 0),
    leftAgent: (a) => formatNumber(a.outbound, 0),
    rightTeam: (t) => formatNumber(t.totalOutbound, 0),
    rightAgent: (a) => formatNumber(a.outbound, 0),
    leftNumTeam: (t) => t.totalOutbound,
    leftNumAgent: (a) => a.outbound,
    rightNumTeam: (t) => t.totalOutbound,
    rightNumAgent: (a) => a.outbound,
    delta: (l, r) => (l == null || r == null ? "—" : formatSigned(l, r)),
  },
  {
    label: "Connected calls",
    leftTeam: (t) => formatNumber(t.connected, 0),
    leftAgent: (a) => formatNumber(a.connected, 0),
    rightTeam: (t) => formatNumber(t.connected, 0),
    rightAgent: (a) => formatNumber(a.connected, 0),
    leftNumTeam: (t) => t.connected,
    leftNumAgent: (a) => a.connected,
    rightNumTeam: (t) => t.connected,
    rightNumAgent: (a) => a.connected,
    delta: (l, r) => (l == null || r == null ? "—" : formatSigned(l, r)),
  },
  {
    label: "Calls answered (inbound)",
    leftTeam: () => "—",
    leftAgent: (a) => formatNumber(a.callsAnswered, 0),
    rightTeam: () => "—",
    rightAgent: (a) => formatNumber(a.callsAnswered, 0),
    leftNumAgent: (a) => a.callsAnswered,
    rightNumAgent: (a) => a.callsAnswered,
    delta: (l, r) => (l == null || r == null ? "—" : formatSigned(l, r)),
  },
  {
    label: "Missed calls",
    leftTeam: (t) => formatNumber(t.missed, 0),
    leftAgent: (a) => formatNumber(a.missed, 0),
    rightTeam: (t) => formatNumber(t.missed, 0),
    rightAgent: (a) => formatNumber(a.missed, 0),
    leftNumTeam: (t) => t.missed,
    leftNumAgent: (a) => a.missed,
    rightNumTeam: (t) => t.missed,
    rightNumAgent: (a) => a.missed,
    delta: (l, r) => (l == null || r == null ? "—" : formatSigned(l, r)),
  },
  {
    label: "Inbound answer rate",
    leftTeam: (t) => fmtRate(t.inboundAnswerRate),
    leftAgent: (a) => fmtRate(a.inboundAnswerRate),
    rightTeam: (t) => fmtRate(t.inboundAnswerRate),
    rightAgent: (a) => fmtRate(a.inboundAnswerRate),
  },
  {
    label: "Outbound connect rate",
    leftTeam: (t) => fmtRate(t.outboundConnectRate),
    leftAgent: (a) => fmtRate(a.outboundConnectRate),
    rightTeam: (t) => fmtRate(t.outboundConnectRate),
    rightAgent: (a) => fmtRate(a.outboundConnectRate),
  },
  {
    label: "IVR abandoned",
    leftTeam: (t) => formatNumber(t.ivrAbandoned, 0),
    leftAgent: () => "—",
    rightTeam: (t) => formatNumber(t.ivrAbandoned, 0),
    rightAgent: () => "—",
  },
  {
    label: "Callbacks closed",
    leftTeam: (t) => formatNumber(t.callbacksDone, 0),
    leftAgent: (a) => formatNumber(a.callbacksByAgent, 0),
    rightTeam: (t) => formatNumber(t.callbacksDone, 0),
    rightAgent: (a) => formatNumber(a.callbacksByAgent, 0),
    leftNumTeam: (t) => t.callbacksDone,
    leftNumAgent: (a) => a.callbacksByAgent,
    rightNumTeam: (t) => t.callbacksDone,
    rightNumAgent: (a) => a.callbacksByAgent,
    delta: (l, r) => (l == null || r == null ? "—" : formatSigned(l, r)),
  },
  {
    label: "Open callbacks",
    leftTeam: (t) => formatNumber(t.openCallbacks, 0),
    leftAgent: (a) => formatNumber(a.openCallbacks, 0),
    rightTeam: (t) => formatNumber(t.openCallbacks, 0),
    rightAgent: (a) => formatNumber(a.openCallbacks, 0),
  },
  {
    label: "Callback rate",
    leftTeam: (t) => fmtRate(t.teamCallbackRate),
    leftAgent: (a) => fmtRate(a.agentCallbackRate),
    rightTeam: (t) => fmtRate(t.teamCallbackRate),
    rightAgent: (a) => fmtRate(a.agentCallbackRate),
  },
  {
    label: "Avg time to callback",
    leftTeam: (t) => (t.avgTimeToCallbackSec != null ? fmtDuration(t.avgTimeToCallbackSec) : "—"),
    leftAgent: (a) => (a.avgTimeToCallbackSec != null ? fmtDuration(a.avgTimeToCallbackSec) : "—"),
    rightTeam: (t) => (t.avgTimeToCallbackSec != null ? fmtDuration(t.avgTimeToCallbackSec) : "—"),
    rightAgent: (a) => (a.avgTimeToCallbackSec != null ? fmtDuration(a.avgTimeToCallbackSec) : "—"),
  },
  {
    label: "Total talk time",
    leftTeam: (t) => fmtDuration(t.totalTalkTimeSec),
    leftAgent: (a) => fmtDuration(a.totalTalkTimeSec),
    rightTeam: (t) => fmtDuration(t.totalTalkTimeSec),
    rightAgent: (a) => fmtDuration(a.totalTalkTimeSec),
  },
  {
    label: "Avg talk time",
    leftTeam: (t) => (t.avgTalkTimeSec != null ? fmtDuration(t.avgTalkTimeSec) : "—"),
    leftAgent: (a) => (a.avgTalkTimeSec != null ? fmtDuration(a.avgTalkTimeSec) : "—"),
    rightTeam: (t) => (t.avgTalkTimeSec != null ? fmtDuration(t.avgTalkTimeSec) : "—"),
    rightAgent: (a) => (a.avgTalkTimeSec != null ? fmtDuration(a.avgTalkTimeSec) : "—"),
  },
  {
    label: "Short calls (<15s)",
    leftTeam: () => "—",
    leftAgent: (a) => formatNumber(a.shortCalls, 0),
    rightTeam: () => "—",
    rightAgent: (a) => formatNumber(a.shortCalls, 0),
    leftNumAgent: (a) => a.shortCalls,
    rightNumAgent: (a) => a.shortCalls,
    delta: (l, r) => (l == null || r == null ? "—" : formatSigned(l, r)),
  },
  {
    label: "Repeat callers (team inbound)",
    leftTeam: (t) => formatNumber(t.repeatCallers, 0),
    leftAgent: () => "—",
    rightTeam: (t) => formatNumber(t.repeatCallers, 0),
    rightAgent: () => "—",
  },
  {
    label: "Missed closed by teammate",
    leftTeam: () => "—",
    leftAgent: (a) => formatNumber(a.missedClosedByTeammate, 0),
    rightTeam: () => "—",
    rightAgent: (a) => formatNumber(a.missedClosedByTeammate, 0),
    leftNumAgent: (a) => a.missedClosedByTeammate,
    rightNumAgent: (a) => a.missedClosedByTeammate,
    delta: (l, r) => (l == null || r == null ? "—" : formatSigned(l, r)),
  },
];

function formatSigned(left: number, right: number) {
  const d = right - left;
  if (d === 0) return "0";
  const sign = d > 0 ? "+" : "";
  return `${sign}${formatNumber(d, 0)}`;
}

function AgentSelect({
  agents,
  value,
  onChange,
  placeholder,
  className,
}: {
  agents: AgentMetrics[];
  value: string;
  onChange: (phone: string) => void;
  placeholder: string;
  className?: string;
}) {
  const safeValue = value && agents.some((a) => a.agentPhone === value) ? value : agents[0]?.agentPhone ?? "";
  if (!agents.length) {
    return <p className="text-sm text-muted-foreground">No agents in this date range.</p>;
  }
  if (agents.length === 1) {
    return <p className="text-sm font-medium">{agents[0]!.agentName}</p>;
  }
  if (!safeValue) return null;
  return (
    <Select value={safeValue} onValueChange={onChange}>
      <SelectTrigger className={className ?? "h-9 w-full min-w-[12rem] max-w-md bg-card"}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {agents.map((a) => (
          <SelectItem key={a.agentPhone} value={a.agentPhone}>
            {a.agentName}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function CallAnalyticsComparePanel() {
  const [mode, setMode] = useState<CompareMode>("team_agent");
  const [preset, setPreset] = useState<DatePreset>("last_month");
  const [from, setFrom] = useState(() => lastMonthRange().from);
  const [to, setTo] = useState(() => lastMonthRange().to);
  const [agentLeft, setAgentLeft] = useState("");
  const [agentRight, setAgentRight] = useState("");

  const dateLabel = from === to ? from : `${from} → ${to}`;

  const metricsQ = useQuery({
    queryKey: ["call-analytics-metrics-compare", from, to],
    queryFn: () =>
      api<{ team: TeamMetrics; agents: AgentMetrics[] }>(
        `/api/call-analytics/metrics?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      ),
    staleTime: STALE.operational,
  });

  const agents = metricsQ.data?.agents ?? [];
  const team = metricsQ.data?.team;

  useEffect(() => {
    if (!agents.length) {
      setAgentLeft("");
      setAgentRight("");
      return;
    }
    if (!agents.some((a) => a.agentPhone === agentLeft)) {
      setAgentLeft(agents[0]!.agentPhone);
    }
    if (!agents.some((a) => a.agentPhone === agentRight)) {
      setAgentRight(agents[1]?.agentPhone ?? agents[0]!.agentPhone);
    }
  }, [agents, agentLeft, agentRight]);

  const agentA = agents.find((a) => a.agentPhone === agentLeft) ?? null;
  const agentB = agents.find((a) => a.agentPhone === agentRight) ?? null;

  const leftLabel = useMemo(() => {
    if (mode === "team_agent") return "Team (all)";
    return agentA?.agentName ?? "Agent A";
  }, [agentA?.agentName, mode]);

  const rightLabel = useMemo(() => {
    if (mode === "team_agent") return agentB?.agentName ?? "Agent";
    return agentB?.agentName ?? "Agent B";
  }, [agentB?.agentName, mode]);

  const tableRows = useMemo(() => {
    if (!team) return [];
    const leftIsTeam = mode === "team_agent";
    const rightIsTeam = false;
    return COMPARE_ROWS.map((row) => {
      const leftText = leftIsTeam
        ? row.leftTeam(team)
        : agentA
          ? row.leftAgent(agentA)
          : "—";
      const rightText = rightIsTeam
        ? row.rightTeam(team)
        : agentB
          ? row.rightAgent(agentB)
          : "—";

      let leftNum: number | null = null;
      let rightNum: number | null = null;
      if (row.delta) {
        if (leftIsTeam && row.leftNumTeam) leftNum = row.leftNumTeam(team);
        else if (!leftIsTeam && agentA && row.leftNumAgent) leftNum = row.leftNumAgent(agentA);
        if (rightIsTeam && row.rightNumTeam) rightNum = row.rightNumTeam(team);
        else if (!rightIsTeam && agentB && row.rightNumAgent) rightNum = row.rightNumAgent(agentB);
      }

      const deltaText = row.delta && leftNum != null && rightNum != null ? row.delta(leftNum, rightNum) : "—";

      return { label: row.label, leftText, rightText, deltaText };
    });
  }, [agentA, agentB, mode, team]);

  return (
    <div className="space-y-4">
      <SectionHeader title="Compare" />
      <p className="text-sm text-muted-foreground">
        Side-by-side metrics for the comparison period below (independent of Team / Agent tab dates).
      </p>

      <div className="flex flex-col gap-2 rounded-lg border bg-card p-3 md:flex-row md:flex-wrap md:items-center">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Period</span>
        <Select value={preset} onValueChange={(v) => applyDatePreset(v as DatePreset, setPreset, setFrom, setTo)}>
          <SelectTrigger className="h-9 w-full bg-background md:w-[10.5rem]">
            <SelectValue>{PRESET_LABELS[preset]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="yesterday">Yesterday</SelectItem>
            <SelectItem value="this_week">This week</SelectItem>
            <SelectItem value="last_week">Last week</SelectItem>
            <SelectItem value="this_month">This month</SelectItem>
            <SelectItem value="last_month">Last month</SelectItem>
            <SelectItem value="custom">Custom range</SelectItem>
          </SelectContent>
        </Select>
        {preset === "custom" ? (
          <>
            <IstDatePicker
              value={from}
              onChange={(v) => {
                setFrom(v);
                setPreset("custom");
              }}
              className="h-9 w-full bg-background md:w-[10.5rem]"
            />
            <span className="hidden text-muted-foreground md:inline" aria-hidden>
              →
            </span>
            <IstDatePicker
              value={to}
              onChange={(v) => {
                setTo(v);
                setPreset("custom");
              }}
              className="h-9 w-full bg-background md:w-[10.5rem]"
            />
          </>
        ) : (
          <div className="flex h-9 items-center rounded-md border border-input bg-background px-3 text-sm tabular-nums text-muted-foreground">
            {dateLabel}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-lg border bg-muted/20 p-3 md:flex-row md:flex-wrap md:items-end">
        <div className="space-y-1.5">
          <span className="text-xs text-muted-foreground">Comparison type</span>
          <Select value={mode} onValueChange={(v) => setMode(v as CompareMode)}>
            <SelectTrigger className="h-9 w-full bg-card md:w-[14rem]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="team_agent">Team vs agent</SelectItem>
              <SelectItem value="agent_agent">Agent vs agent</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {mode === "agent_agent" ? (
          <div className="space-y-1.5">
            <span className="text-xs text-muted-foreground">Left column</span>
            <AgentSelect agents={agents} value={agentLeft} onChange={setAgentLeft} placeholder="First agent" />
          </div>
        ) : (
          <div className="space-y-1.5">
            <span className="text-xs text-muted-foreground">Left column</span>
            <p className="flex h-9 items-center text-sm font-medium">Team (all calls)</p>
          </div>
        )}
        <div className="space-y-1.5">
          <span className="text-xs text-muted-foreground">Right column</span>
          <AgentSelect agents={agents} value={agentRight} onChange={setAgentRight} placeholder="Compare agent" />
        </div>
      </div>

      {metricsQ.isLoading ? <LoadingBlock /> : null}
      {metricsQ.isError ? <ErrorBlock message={(metricsQ.error as Error).message} /> : null}

      {team && tableRows.length ? (
        <div className="overflow-auto rounded-lg border bg-card">
          <table className="w-full min-w-[32rem] text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                <th className="px-4 py-2.5 font-medium">Metric</th>
                <th className="px-4 py-2.5 font-medium">{leftLabel}</th>
                <th className="px-4 py-2.5 font-medium">{rightLabel}</th>
                <th className="px-4 py-2.5 font-medium">Δ (right − left)</th>
              </tr>
            </thead>
            <tbody>
              {tableRows.map((row) => (
                <tr key={row.label} className="border-b border-border/50">
                  <td className="px-4 py-2.5 text-muted-foreground">{row.label}</td>
                  <td className="px-4 py-2.5 tabular-nums font-medium">{row.leftText}</td>
                  <td className="px-4 py-2.5 tabular-nums font-medium">{row.rightText}</td>
                  <td className="px-4 py-2.5 tabular-nums text-muted-foreground">{row.deltaText}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : !metricsQ.isLoading && !metricsQ.isError ? (
        <p className="text-sm text-muted-foreground">No data for this period. Adjust the date range or upload CDR.</p>
      ) : null}
    </div>
  );
}