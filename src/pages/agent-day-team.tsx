import { useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDurationMinutes, formatDurationSeconds } from "@/lib/format-agent-day";

type TeamRow = {
  hubAgentId: string;
  agentName: string;
  tiles: {
    loggedInMinutes: number;
    availableMinutes: number;
    ticketTimeSeconds: number;
    callTimeSeconds: number;
    accountedPct: number | null;
    idleGapCount: number;
  };
  flags: string[];
  replies: number;
  resolves: number;
  missedCalls: number;
  status: string;
};

function todayIst() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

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

export function AgentDayTeamPage() {
  const { can, user } = useAuth();
  const canTeam = can("agent_day.view_team");
  const [dateIst, setDateIst] = useState(todayIst());
  const [sortKey, setSortKey] = useState<keyof TeamRow["tiles"] | "agentName" | "accountedPct">("agentName");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  if (!canTeam && can("agent_day.view_own")) {
    return <Navigate to={`/team/agent-day/${user?.id}?date=${dateIst}`} replace />;
  }
  if (!canTeam) {
    return <p className="p-6 text-sm text-muted-foreground">You do not have access to Agent Day.</p>;
  }

  const teamQ = useQuery({
    queryKey: ["agent-day-team", dateIst],
    queryFn: () =>
      api<{ rows: TeamRow[]; trends: Record<string, number[]>; teamMedianAccountedPct: number }>(
        `/api/agent-day/team?dateIst=${encodeURIComponent(dateIst)}`,
      ),
  });

  const rows = useMemo(() => {
    const list = [...(teamQ.data?.rows ?? [])];
    list.sort((a, b) => {
      let av: number | string = a.agentName;
      let bv: number | string = b.agentName;
      if (sortKey === "agentName") {
        av = a.agentName;
        bv = b.agentName;
      } else if (sortKey === "accountedPct") {
        av = a.tiles.accountedPct ?? -1;
        bv = b.tiles.accountedPct ?? -1;
      } else {
        av = a.tiles[sortKey];
        bv = b.tiles[sortKey];
      }
      if (av < bv) return sortDir === "asc" ? -1 : 1;
      if (av > bv) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
    return list;
  }, [teamQ.data?.rows, sortKey, sortDir]);

  const toggleSort = (key: typeof sortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 p-6 print:p-4" data-testid="agent-day-team-page">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Agent Day</h1>
          <p className="text-sm text-muted-foreground">Live shift accountability — ticket time, calls, presence, idle gaps.</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm text-muted-foreground">Date (IST)</label>
          <input
            type="date"
            className="h-9 rounded-md border bg-background px-2"
            value={dateIst}
            onChange={(e) => setDateIst(e.target.value)}
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[1100px] text-sm">
          <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="cursor-pointer p-3" onClick={() => toggleSort("agentName")}>
                Agent
              </th>
              <th className="cursor-pointer p-3" onClick={() => toggleSort("loggedInMinutes")}>
                Logged in
              </th>
              <th className="cursor-pointer p-3" onClick={() => toggleSort("availableMinutes")}>
                Available
              </th>
              <th className="cursor-pointer p-3" onClick={() => toggleSort("ticketTimeSeconds")}>
                Ticket time
              </th>
              <th className="cursor-pointer p-3" onClick={() => toggleSort("callTimeSeconds")}>
                Call time
              </th>
              <th className="cursor-pointer p-3" onClick={() => toggleSort("accountedPct")}>
                Accounted %
              </th>
              <th className="p-3">Idle gaps</th>
              <th className="p-3">Missed in</th>
              <th className="p-3">Replies</th>
              <th className="p-3">Resolves</th>
              <th className="p-3">Flags</th>
              <th className="p-3">7d trend</th>
            </tr>
          </thead>
          <tbody>
            {teamQ.isLoading ? (
              <tr>
                <td colSpan={12} className="p-6 text-muted-foreground">
                  Loading…
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.hubAgentId} className="border-t hover:bg-muted/30">
                  <td className="p-3 font-medium">
                    <Link className="text-primary hover:underline" to={`/team/agent-day/${row.hubAgentId}?date=${dateIst}`}>
                      {row.agentName}
                    </Link>
                  </td>
                  <td className="p-3 tabular-nums">{formatDurationMinutes(row.tiles.loggedInMinutes)}</td>
                  <td className="p-3 tabular-nums">{formatDurationMinutes(row.tiles.availableMinutes)}</td>
                  <td className="p-3 tabular-nums">{formatDurationSeconds(row.tiles.ticketTimeSeconds)}</td>
                  <td className="p-3 tabular-nums">{formatDurationSeconds(row.tiles.callTimeSeconds)}</td>
                  <td className="p-3 tabular-nums">{row.tiles.accountedPct != null ? `${row.tiles.accountedPct}%` : "—"}</td>
                  <td className="p-3 tabular-nums">{row.tiles.idleGapCount}</td>
                  <td className="p-3 tabular-nums">{row.missedCalls}</td>
                  <td className="p-3 tabular-nums">{row.replies}</td>
                  <td className="p-3 tabular-nums">{row.resolves}</td>
                  <td className="p-3">
                    {row.flags.length ? (
                      <span className="text-amber-700 dark:text-amber-400">{row.flags.length}</span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="p-3">
                    <Sparkline values={teamQ.data?.trends[row.hubAgentId] ?? []} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {teamQ.data?.teamMedianAccountedPct != null ? (
        <p className="text-xs text-muted-foreground">
          Team median accounted %: {teamQ.data.teamMedianAccountedPct}%
        </p>
      ) : null}
    </div>
  );
}