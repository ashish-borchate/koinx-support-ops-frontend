import { useMemo, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  accountedPctBarClass,
  formatAgentDayClockIst,
  formatDurationMinutes,
  formatDurationSeconds,
  formatPresenceDuration,
  formatAhtLabel,
  formatEstTicketLabel,
} from "@/lib/format-agent-day";
import { AGENT_DAY_TEAM_PATH } from "@/lib/agent-day-paths";
import { AgentDayAgentSheet } from "@/components/agent-day/agent-day-agent-sheet";
import {
  AgentDayPeriodToolbar,
  presetToRange,
  type AgentDayDatePreset,
} from "@/components/agent-day/agent-day-period-toolbar";
import { cn } from "@/lib/utils";

type TeamRow = {
  hubAgentId: string;
  agentName: string;
  tiles: {
    loggedInMinutes: number;
    availableMinutes: number;
    awayMinutes?: number;
    ticketTimeSeconds: number;
    ahtSeconds?: number;
    estimateSeconds?: number;
    callTimeSeconds: number;
    accountedPct: number | null;
    idleGapCount: number;
    idleGapMinutes: number;
    hasPresenceData?: boolean;
  };
  flags: string[];
  replies: number;
  notes: number;
  assigns: number;
  resolves: number;
  ticketsTouched: number;
  openNow: number | null;
  missedCalls: number;
  lastActiveAt: string | null;
};

type TeamPayload = {
  rows: TeamRow[];
  trends: Record<string, number[]>;
  teamMedianAccountedPct: number;
  dateFrom?: string;
  dateTo?: string;
  dateIst: string;
};

function Sparkline({ values }: { values: number[] }) {
  if (!values.length) return <span className="text-muted-foreground">—</span>;
  const max = Math.max(...values, 1);
  const w = 56;
  const h = 18;
  const pts = values
    .map((v, i) => {
      const x = (i / Math.max(values.length - 1, 1)) * w;
      const y = h - (v / max) * h;
      return `${x},${y}`;
    })
    .join(" ");
  return (
    <svg width={w} height={h} className="text-primary" aria-hidden>
      <polyline fill="none" stroke="currentColor" strokeWidth="1.5" points={pts} />
    </svg>
  );
}

const COL_TOOLTIPS: Record<string, string> = {
  agent: "Support agent on today's roster.",
  loggedIn: "Minutes with any Freshdesk presence (login to logout).",
  available: "Minutes in Available / Online status.",
  away: "Minutes in Away, Break, or Lunch.",
  ticketTime: "Freshdesk timers when present; otherwise estimated from ticket work.",
  callTime: "Talk time plus 2m wrap per Exotel call.",
  accounted: "Ticket time + call time ÷ available time.",
  tickets: "Distinct tickets touched (replies, notes, or ticket events).",
  replies: "Public replies on tickets.",
  notes: "Private notes on tickets.",
  assigned: "Assign or reassign events.",
  resolved: "Tickets marked resolved.",
  open: "Open tickets currently assigned (when synced).",
  idle: "Idle gaps longer than the threshold while Available.",
  missed: "Inbound calls not connected.",
  flags: "Attention flags for this period.",
  lastActive: "Last ticket or call activity timestamp (IST).",
  trend: "Accounted % over the last 7 days ending on the selected range.",
};

function Th({
  label,
  tip,
  sortable,
  active,
  dir,
  onClick,
}: {
  label: string;
  tip: string;
  sortable?: boolean;
  active?: boolean;
  dir?: "asc" | "desc";
  onClick?: () => void;
}) {
  return (
    <th
      className={cn("p-2 font-medium", sortable && "cursor-pointer select-none hover:text-foreground")}
      title={tip}
      onClick={onClick}
    >
      {label}
      {active ? (dir === "asc" ? " ↑" : " ↓") : null}
    </th>
  );
}

function todayIst() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

export function AgentDayTeamPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const panelAgentId = searchParams.get("agent");
  const panelDate = searchParams.get("date") || todayIst();
  const { can, user } = useAuth();
  const canTeam = can("agent_day.view_team");
  const [preset, setPreset] = useState<AgentDayDatePreset>("today");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [sortKey, setSortKey] = useState<string>("agentName");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const range = presetToRange(preset, customFrom, customTo);

  if (!canTeam && can("agent_day.view_own")) {
    const q = new URLSearchParams({ agent: user?.id || "" });
    return <Navigate to={`${AGENT_DAY_TEAM_PATH}?${q.toString()}`} replace />;
  }
  if (!canTeam) {
    return <p className="p-6 text-sm text-muted-foreground">You do not have access to Agent Day.</p>;
  }

  const groupsQ = useQuery({
    queryKey: ["agent-day-groups"],
    queryFn: () =>
      api<{ agents: { agentName: string }[]; availableGroups?: string[] }>(
        `/api/support-analytics/agent-activity?dateFrom=${range.dateFrom}&dateTo=${range.dateTo}`,
      ).catch(() => ({ agents: [], availableGroups: [] as string[] })),
    staleTime: 60_000,
  });

  const teamQ = useQuery({
    queryKey: ["agent-day-team", range.dateFrom, range.dateTo],
    queryFn: () =>
      api<TeamPayload>(
        `/api/agent-day/team?dateFrom=${encodeURIComponent(range.dateFrom)}&dateTo=${encodeURIComponent(range.dateTo)}`,
      ),
  });

  const rows = useMemo(() => {
    let list = [...(teamQ.data?.rows ?? [])];
    if (groupFilter) {
      // Group filter applies to workload view in SA; roster is unchanged — keep all agents for v2.
      void groupFilter;
    }
    list.sort((a, b) => {
      const pick = (r: TeamRow): number | string => {
        if (sortKey === "agentName") return r.agentName;
        if (sortKey === "accountedPct") return r.tiles.accountedPct ?? -1;
        if (sortKey === "loggedInMinutes") return r.tiles.loggedInMinutes;
        if (sortKey === "availableMinutes") return r.tiles.availableMinutes;
        if (sortKey === "awayMinutes") return r.tiles.awayMinutes ?? 0;
        if (sortKey === "ticketTimeSeconds") return r.tiles.ticketTimeSeconds;
        if (sortKey === "callTimeSeconds") return r.tiles.callTimeSeconds;
        if (sortKey === "ticketsTouched") return r.ticketsTouched;
        if (sortKey === "replies") return r.replies;
        if (sortKey === "notes") return r.notes;
        if (sortKey === "assigns") return r.assigns;
        if (sortKey === "resolves") return r.resolves;
        return 0;
      };
      const av = pick(a);
      const bv = pick(b);
      if (av < bv) return sortDir === "asc" ? -1 : 1;
      if (av > bv) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
    return list;
  }, [teamQ.data?.rows, sortKey, sortDir, groupFilter]);

  const totals = useMemo(() => {
    const list = teamQ.data?.rows ?? [];
    return {
      loggedIn: list.reduce((s, r) => s + (r.tiles.hasPresenceData ? r.tiles.loggedInMinutes : 0), 0),
      available: list.reduce((s, r) => s + r.tiles.availableMinutes, 0),
      ticket: list.reduce((s, r) => s + r.tiles.ticketTimeSeconds, 0),
      call: list.reduce((s, r) => s + r.tiles.callTimeSeconds, 0),
      idle: list.reduce((s, r) => s + r.tiles.idleGapMinutes, 0),
      missed: list.reduce((s, r) => s + r.missedCalls, 0),
      accounted:
        list.length ?
          list.reduce((s, r) => s + (r.tiles.accountedPct ?? 0), 0) / list.filter((r) => r.tiles.accountedPct != null).length
        : 0,
    };
  }, [teamQ.data?.rows]);

  const toggleSort = (key: string) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const detailDate = range.dateTo;

  return (
    <div className="mx-auto max-w-[1680px] space-y-5 p-6 print:p-4" data-testid="agent-day-team-page">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Agent Day</h1>
        <p className="text-sm text-muted-foreground">
          Per-agent presence, ticket time, calls, and output — Live Ops accountability.
        </p>
      </div>

      <AgentDayPeriodToolbar
        preset={preset}
        onPresetChange={setPreset}
        customFrom={customFrom}
        customTo={customTo}
        onCustomFrom={setCustomFrom}
        onCustomTo={setCustomTo}
        groupFilter={groupFilter}
        onGroupFilter={setGroupFilter}
        availableGroups={groupsQ.data?.availableGroups ?? []}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {(
          [
            ["Team logged in", formatDurationMinutes(totals.loggedIn)],
            ["Available", formatDurationMinutes(totals.available)],
            ["Ticket time", formatDurationSeconds(totals.ticket)],
            ["Call time", formatDurationSeconds(totals.call)],
            ["Avg accounted %", Number.isFinite(totals.accounted) ? `${Math.round(totals.accounted)}%` : "—"],
            ["Idle time", formatDurationMinutes(totals.idle)],
          ] as const
        ).map(([label, val]) => (
          <div key={label} className="rounded-xl border bg-card px-4 py-3 shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{val}</p>
          </div>
        ))}
        <div className="rounded-xl border bg-card px-4 py-3 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Missed calls</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{totals.missed}</p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[1400px] text-sm">
          <thead className="bg-muted/40 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th colSpan={1} className="p-2" />
              <th colSpan={3} className="border-l p-2 text-center font-semibold normal-case text-foreground">
                Time
              </th>
              <th colSpan={4} className="border-l p-2 text-center font-semibold normal-case text-foreground">
                Work
              </th>
              <th colSpan={6} className="border-l p-2 text-center font-semibold normal-case text-foreground">
                Output
              </th>
              <th colSpan={4} className="border-l p-2" />
            </tr>
            <tr className="border-t">
              <Th label="Agent" tip={COL_TOOLTIPS.agent} sortable active={sortKey === "agentName"} dir={sortDir} onClick={() => toggleSort("agentName")} />
              <Th label="Logged in" tip={COL_TOOLTIPS.loggedIn} sortable onClick={() => toggleSort("loggedInMinutes")} />
              <Th label="Available" tip={COL_TOOLTIPS.available} sortable onClick={() => toggleSort("availableMinutes")} />
              <Th label="Away" tip={COL_TOOLTIPS.away} sortable onClick={() => toggleSort("awayMinutes")} />
              <Th label="AHT" tip="Time on ticket screen (Freshdesk stopwatch; pauses on tab switch)." sortable onClick={() => toggleSort("ticketTimeSeconds")} />
              <Th label="Est. work" tip="Replies × 4m + notes × 2m + resolves × 3m (editable in settings)." />
              <Th label="Call time" tip={COL_TOOLTIPS.callTime} sortable onClick={() => toggleSort("callTimeSeconds")} />
              <Th label="Accounted %" tip={COL_TOOLTIPS.accounted} sortable active={sortKey === "accountedPct"} dir={sortDir} onClick={() => toggleSort("accountedPct")} />
              <Th label="Tickets" tip={COL_TOOLTIPS.tickets} sortable onClick={() => toggleSort("ticketsTouched")} />
              <Th label="Replies" tip={COL_TOOLTIPS.replies} sortable onClick={() => toggleSort("replies")} />
              <Th label="Notes" tip={COL_TOOLTIPS.notes} sortable onClick={() => toggleSort("notes")} />
              <Th label="Assigned" tip={COL_TOOLTIPS.assigned} sortable onClick={() => toggleSort("assigns")} />
              <Th label="Resolved" tip={COL_TOOLTIPS.resolved} sortable onClick={() => toggleSort("resolves")} />
              <Th label="Open" tip={COL_TOOLTIPS.open} />
              <Th label="Idle gaps" tip={COL_TOOLTIPS.idle} />
              <Th label="Missed" tip={COL_TOOLTIPS.missed} />
              <Th label="Flags" tip={COL_TOOLTIPS.flags} />
              <Th label="Last active" tip={COL_TOOLTIPS.lastActive} />
              <Th label="7-day trend" tip={COL_TOOLTIPS.trend} />
            </tr>
          </thead>
          <tbody>
            {teamQ.isLoading ? (
              <tr>
                <td colSpan={19} className="p-6 text-muted-foreground">
                  Loading…
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const hasWork =
                  row.replies > 0 || row.notes > 0 || row.resolves > 0 || row.tiles.callTimeSeconds > 0;
                return (
                  <tr
                    key={row.hubAgentId}
                    className="cursor-pointer border-t hover:bg-muted/30"
                    onClick={() => {
                      const q = new URLSearchParams(searchParams);
                      q.set("agent", row.hubAgentId);
                      q.set("date", detailDate);
                      setSearchParams(q);
                    }}
                  >
                    <td className="p-2 font-medium">{row.agentName}</td>
                    <td
                      className="p-2 tabular-nums"
                      title={!row.tiles.hasPresenceData ? "No Freshdesk presence for this period" : undefined}
                    >
                      {formatPresenceDuration(row.tiles.loggedInMinutes, row.tiles.hasPresenceData)}
                    </td>
                    <td className="p-2 tabular-nums">
                      {formatPresenceDuration(row.tiles.availableMinutes, row.tiles.hasPresenceData)}
                    </td>
                    <td className="p-2 tabular-nums">
                      {formatPresenceDuration(row.tiles.awayMinutes ?? 0, row.tiles.hasPresenceData)}
                    </td>
                    <td className="p-2 tabular-nums" title="Time on ticket screen (AHT)">
                      {formatAhtLabel(row.tiles.ahtSeconds ?? 0)}
                    </td>
                    <td className="p-2 tabular-nums" title="Est. ticket work from replies, notes, resolves">
                      {row.tiles.estimateSeconds
                        ? formatEstTicketLabel(row.tiles.estimateSeconds)
                        : hasWork
                          ? "~0s est."
                          : "—"}
                    </td>
                    <td className="p-2 tabular-nums">{formatDurationSeconds(row.tiles.callTimeSeconds)}</td>
                    <td className="p-2">
                      <div className="flex min-w-[88px] items-center gap-2">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                          <div
                            className={cn("h-full rounded-full", accountedPctBarClass(row.tiles.accountedPct))}
                            style={{ width: `${Math.min(100, row.tiles.accountedPct ?? 0)}%` }}
                          />
                        </div>
                        <span className="w-10 text-right text-xs tabular-nums">
                          {row.tiles.accountedPct != null ? `${row.tiles.accountedPct}%` : "—"}
                        </span>
                      </div>
                    </td>
                    <td className="p-2 tabular-nums text-right">{row.ticketsTouched || "—"}</td>
                    <td className="p-2 tabular-nums text-right">{row.replies || "—"}</td>
                    <td className="p-2 tabular-nums text-right">{row.notes || "—"}</td>
                    <td className="p-2 tabular-nums text-right">{row.assigns || "—"}</td>
                    <td className="p-2 tabular-nums text-right">{row.resolves || "—"}</td>
                    <td className="p-2 tabular-nums text-right">{row.openNow ?? "—"}</td>
                    <td className="p-2 tabular-nums">
                      {row.tiles.idleGapCount ? `${row.tiles.idleGapCount} · ${row.tiles.idleGapMinutes}m` : "—"}
                    </td>
                    <td className="p-2 tabular-nums">{row.missedCalls || "—"}</td>
                    <td className="p-2">
                      <div className="flex max-w-[200px] flex-wrap gap-1">
                        {row.flags.length ?
                          row.flags.map((f) => (
                            <span
                              key={f}
                              className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-900 dark:text-amber-100"
                            >
                              {f}
                            </span>
                          ))
                        : "—"}
                      </div>
                    </td>
                    <td className="p-2 tabular-nums whitespace-nowrap">
                      {row.lastActiveAt ? formatAgentDayClockIst(row.lastActiveAt) : "—"}
                    </td>
                    <td className="p-2">
                      <Sparkline values={teamQ.data?.trends[row.hubAgentId] ?? []} />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <AgentDayAgentSheet
        agentId={panelAgentId}
        dateIst={panelDate}
        open={Boolean(panelAgentId)}
        onOpenChange={(open) => {
          if (!open) {
            const q = new URLSearchParams(searchParams);
            q.delete("agent");
            setSearchParams(q);
          }
        }}
        onDateChange={(dateIst) => {
          const q = new URLSearchParams(searchParams);
          q.set("date", dateIst);
          if (panelAgentId) q.set("agent", panelAgentId);
          setSearchParams(q);
        }}
      />
    </div>
  );
}