import { useMemo, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { useAuth } from "@/lib/auth";
import { formatAgentDayClockIst, formatDurationSeconds, formatEstTicketLabel } from "@/lib/format-agent-day";
import { AGENT_DAY_TEAM_PATH } from "@/lib/agent-day-paths";
import { AgentDayAgentSheet } from "@/components/agent-day/agent-day-agent-sheet";
import { AgentDaySettingsDialog } from "@/components/agent-day/agent-day-settings-dialog";
import {
  AgentDayPeriodToolbar,
  presetToRange,
  type AgentDayDatePreset,
} from "@/components/agent-day/agent-day-period-toolbar";
import { agentDayStatusDotClass, formatAgentDayTableNum, type AgentPresenceDot } from "@/lib/agent-day-live-status";
import { cn } from "@/lib/utils";
import type { AgentActivityDrawerAgent, AgentActivityDrawerTeam } from "@/components/support-analytics/agent-activity-drill-drawer";

type TeamRow = {
  hubAgentId: string;
  agentName: string;
  freshdeskAgentId?: number | null;
  tiles: {
    estimateSeconds?: number;
    callTimeSeconds: number;
  };
  ticketsTouched: number;
  replies: number;
  notes: number;
  assigns: number;
  resolves: number;
  openNow: number | null;
  inboundCalls?: number;
  outboundCalls?: number;
  lastActiveAt: string | null;
};

type ActivityAgent = {
  agentFreshdeskId: number;
  agentName: string;
  uniqueTicketsTouched: number;
  publicReplies: number;
  privateNotes: number;
  assignedToday: number;
  resolvedToday: number;
  openNow: number;
  presenceStatusLabel?: string | null;
  presenceDot?: AgentPresenceDot | null;
  lastActivityAt?: string | null;
  lastActivityMinutesAgo: number | null;
  repliesPerHourOnline: number | null;
};

type PendingSummary = {
  count: number;
  overdueCount: number;
  hasOverdue: boolean;
  items: { typeLabel: string; title: string; overdue: boolean }[];
  guidesToday: { done: number; required: number; behind: boolean };
};

type ActivityPayload = {
  availableGroups: string[];
  teamAverages: {
    uniqueTicketsTouched: number;
    publicReplies: number;
    privateNotes: number;
    assignedToday: number;
    resolvedToday: number;
    repliesPerHourOnline: number | null;
  };
  agents: ActivityAgent[];
};

type MergedRow = {
  hubAgentId: string;
  agentName: string;
  freshdeskAgentId: number | null;
  presenceStatusLabel?: string | null;
  presenceDot?: AgentPresenceDot | null;
  pending?: PendingSummary;
  tickets: number;
  replies: number;
  notes: number;
  assigned: number;
  resolved: number;
  open: number | null;
  estimateSeconds: number;
  inboundCalls: number;
  outboundCalls: number;
  callTimeSeconds: number;
  lastActiveAt: string | null;
  activityAgent?: ActivityAgent;
};

const COL_TIPS: Record<string, string> = {
  agent: "Support agent · dot = live Freshdesk / shift status when Today is selected.",
  tickets: "Distinct tickets touched (replies, notes, or ticket events) in the range.",
  replies: "Public replies on tickets.",
  notes: "Private notes on tickets.",
  assigned: "Assign or reassign events.",
  resolved: "Tickets marked resolved.",
  open: "Open tickets currently assigned (when synced).",
  ticketTime: "Estimated ticket work from replies and private notes. Calls are separate.",
  calls: "Inbound / outbound Exotel calls connected in the range.",
  callTime: "Talk time plus 2m wrap per call.",
  lastActive: "Last ticket or call activity (IST).",
  guidesToday: "Product guide audits completed today vs required (no carry-over).",
  pending: "Open items the agent owes (QA, coaching, callbacks, training, etc.).",
};

function Th({
  label,
  tip,
  sortable,
  active,
  dir,
  onClick,
  className,
}: {
  label: string;
  tip: string;
  sortable?: boolean;
  active?: boolean;
  dir?: "asc" | "desc";
  onClick?: () => void;
  className?: string;
}) {
  return (
    <th
      className={cn(
        "whitespace-nowrap p-2 text-left text-[11px] font-medium uppercase tracking-wide text-muted-foreground",
        sortable && "cursor-pointer select-none hover:text-foreground",
        className,
      )}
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

const AGENT_TICKET_TIME_TIP =
  "This is an estimate. The confirmed number is updated the next day.";

export function AgentDayTeamPage() {
  const { effective } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const panelAgentId = searchParams.get("agent");
  const panelDate = searchParams.get("date") || todayIst();
  const { can } = useAuth();
  const canTeam = can("agent_day.view_team");
  const [preset, setPreset] = useState<AgentDayDatePreset>("today");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [sortKey, setSortKey] = useState<string>("agentName");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const range = presetToRange(preset, customFrom, customTo);

  if (!canTeam && can("agent_day.view_own")) {
    const q = new URLSearchParams({ agent: effective?.id || "" });
    return <Navigate to={`${AGENT_DAY_TEAM_PATH}?${q.toString()}`} replace />;
  }
  if (!canTeam) {
    return <p className="p-6 text-sm text-muted-foreground">You do not have access to Agent Day.</p>;
  }

  const activityQ = useQuery({
    queryKey: ["support-analytics", "agent-activity", range.dateFrom, range.dateTo, groupFilter],
    queryFn: () => {
      const p = new URLSearchParams({ dateFrom: range.dateFrom, dateTo: range.dateTo });
      if (groupFilter) p.set("group", groupFilter);
      return api<ActivityPayload>(`/api/support-analytics/agent-activity?${p.toString()}`);
    },
    staleTime: STALE.operational,
  });

  const teamQ = useQuery({
    queryKey: ["agent-day-team", range.dateFrom, range.dateTo],
    queryFn: () =>
      api<{ rows: TeamRow[] }>(
        `/api/agent-day/team?dateFrom=${encodeURIComponent(range.dateFrom)}&dateTo=${encodeURIComponent(range.dateTo)}`,
      ),
  });

  const pendingQ = useQuery({
    queryKey: ["agent-pending-summaries"],
    queryFn: () => api<{ summaries: Record<string, PendingSummary> }>("/api/agent-pending-summaries"),
    enabled: canTeam,
    staleTime: STALE.operational,
  });

  const rows = useMemo(() => {
    const actByFd = new Map((activityQ.data?.agents ?? []).map((a) => [a.agentFreshdeskId, a]));
    const fdInGroup = groupFilter ? new Set((activityQ.data?.agents ?? []).map((a) => a.agentFreshdeskId)) : null;
    const merged: MergedRow[] = (teamQ.data?.rows ?? []).map((t) => {
      const act = t.freshdeskAgentId ? actByFd.get(t.freshdeskAgentId) : undefined;
      return {
        hubAgentId: t.hubAgentId,
        agentName: t.agentName,
        freshdeskAgentId: t.freshdeskAgentId ?? null,
        presenceStatusLabel: act?.presenceStatusLabel ?? undefined,
        presenceDot: act?.presenceDot ?? undefined,
        pending: pendingQ.data?.summaries[t.hubAgentId],
        tickets: act?.uniqueTicketsTouched ?? t.ticketsTouched,
        replies: act?.publicReplies ?? t.replies,
        notes: act?.privateNotes ?? t.notes,
        assigned: act?.assignedToday ?? t.assigns,
        resolved: act?.resolvedToday ?? t.resolves,
        open: act?.openNow ?? t.openNow,
        estimateSeconds: t.tiles.estimateSeconds ?? 0,
        inboundCalls: t.inboundCalls ?? 0,
        outboundCalls: t.outboundCalls ?? 0,
        callTimeSeconds: t.tiles.callTimeSeconds,
        lastActiveAt: act?.lastActivityAt || t.lastActiveAt,
        activityAgent: act,
      };
    });
    const filtered =
      fdInGroup ?
        merged.filter((r) => r.freshdeskAgentId != null && fdInGroup.has(r.freshdeskAgentId))
      : merged;
    filtered.sort((a, b) => {
      const pick = (r: MergedRow): number | string => {
        if (sortKey === "agentName") return r.agentName;
        if (sortKey === "tickets") return r.tickets;
        if (sortKey === "replies") return r.replies;
        if (sortKey === "notes") return r.notes;
        if (sortKey === "assigned") return r.assigned;
        if (sortKey === "resolved") return r.resolved;
        if (sortKey === "open") return r.open ?? -1;
        if (sortKey === "estimateSeconds") return r.estimateSeconds;
        if (sortKey === "callTimeSeconds") return r.callTimeSeconds;
        if (sortKey === "calls") return r.inboundCalls + r.outboundCalls;
        if (sortKey === "lastActive") return r.lastActiveAt ?? "";
        return 0;
      };
      const av = pick(a);
      const bv = pick(b);
      if (av < bv) return sortDir === "asc" ? -1 : 1;
      if (av > bv) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
    return filtered;
  }, [teamQ.data?.rows, activityQ.data?.agents, pendingQ.data?.summaries, groupFilter, sortKey, sortDir]);

  const panelRow = rows.find((r) => r.hubAgentId === panelAgentId);

  const teamAverages: AgentActivityDrawerTeam | undefined = activityQ.data?.teamAverages;

  const panelActivityAgent: AgentActivityDrawerAgent | undefined =
    panelRow?.activityAgent ?
      {
        agentFreshdeskId: panelRow.activityAgent.agentFreshdeskId,
        agentName: panelRow.activityAgent.agentName,
        presenceStatusLabel: panelRow.activityAgent.presenceStatusLabel,
        uniqueTicketsTouched: panelRow.activityAgent.uniqueTicketsTouched,
        publicReplies: panelRow.activityAgent.publicReplies,
        privateNotes: panelRow.activityAgent.privateNotes,
        assignedToday: panelRow.activityAgent.assignedToday,
        resolvedToday: panelRow.activityAgent.resolvedToday,
        openNow: panelRow.activityAgent.openNow,
        repliesPerHourOnline: panelRow.activityAgent.repliesPerHourOnline,
        lastActivityMinutesAgo: panelRow.activityAgent.lastActivityMinutesAgo,
      }
    : undefined;

  const toggleSort = (key: string) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const detailDate = range.dateTo;
  const settingsQ = useQuery({
    queryKey: ["agent-day-settings"],
    queryFn: () => api<{ estimateTooltip?: string }>("/api/agent-day/settings"),
    enabled:
      effective?.roleKey === "admin" ||
      effective?.roleKey === "supervisor" ||
      effective?.roleKey === "senior_agent",
  });
  const ticketTimeTip =
    settingsQ.data?.estimateTooltip ??
    (effective?.roleKey === "admin" || effective?.roleKey === "supervisor" || effective?.roleKey === "senior_agent"
      ? "Estimate: replies × 7m + notes × 5m. Calls counted separately."
      : AGENT_TICKET_TIME_TIP);
  const colTips = { ...COL_TIPS, ticketTime: ticketTimeTip };

  return (
    <div className="mx-auto max-w-[1680px] space-y-4 p-6" data-testid="agent-day-team-page">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Agent Day</h1>
        <p className="text-sm text-muted-foreground">
          Per-agent presence, ticket time, calls, and output — Live Ops accountability.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <AgentDayPeriodToolbar
          preset={preset}
          onPresetChange={setPreset}
          customFrom={customFrom}
          customTo={customTo}
          onCustomFrom={setCustomFrom}
          onCustomTo={setCustomTo}
          groupFilter={groupFilter}
          onGroupFilter={setGroupFilter}
          availableGroups={activityQ.data?.availableGroups ?? []}
        />
        <AgentDaySettingsDialog />
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[1100px] text-sm">
          <thead className="border-b bg-muted/40">
            <tr>
              <Th label="Agent" tip={COL_TIPS.agent} sortable active={sortKey === "agentName"} dir={sortDir} onClick={() => toggleSort("agentName")} />
              <Th label="Tickets" tip={COL_TIPS.tickets} sortable onClick={() => toggleSort("tickets")} className="text-right" />
              <Th label="Replies" tip={COL_TIPS.replies} sortable onClick={() => toggleSort("replies")} className="text-right" />
              <Th label="Notes" tip={COL_TIPS.notes} sortable onClick={() => toggleSort("notes")} className="text-right" />
              <Th label="Assigned" tip={COL_TIPS.assigned} sortable onClick={() => toggleSort("assigned")} className="text-right" />
              <Th label="Resolved" tip={COL_TIPS.resolved} sortable onClick={() => toggleSort("resolved")} className="text-right" />
              <Th label="Open" tip={COL_TIPS.open} sortable onClick={() => toggleSort("open")} className="text-right" />
              <Th label="Ticket time (est.)" tip={colTips.ticketTime} sortable onClick={() => toggleSort("estimateSeconds")} className="text-right" />
              <Th label="Calls (in / out)" tip={COL_TIPS.calls} sortable onClick={() => toggleSort("calls")} className="text-right" />
              <Th label="Call time" tip={COL_TIPS.callTime} sortable onClick={() => toggleSort("callTimeSeconds")} className="text-right" />
              <Th label="Last active" tip={COL_TIPS.lastActive} sortable onClick={() => toggleSort("lastActive")} className="text-right" />
              <Th label="Guides today" tip={COL_TIPS.guidesToday} className="text-right" />
              <Th label="Pending" tip={COL_TIPS.pending} className="text-right" />
            </tr>
          </thead>
          <tbody>
            {teamQ.isLoading || activityQ.isLoading ?
              <tr>
                <td colSpan={13} className="p-8 text-muted-foreground">
                  Loading…
                </td>
              </tr>
            : rows.map((row) => (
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
                  <td className="max-w-[200px] p-2">
                    <span className="inline-flex min-w-0 items-center gap-2 whitespace-nowrap">
                      <span
                        className={cn("size-2 shrink-0 rounded-full", agentDayStatusDotClass(row.presenceDot, row.presenceStatusLabel))}
                        title={row.presenceStatusLabel || "Status unknown"}
                      />
                      <span className="truncate font-medium">{row.agentName}</span>
                    </span>
                  </td>
                  <td className="p-2 text-right tabular-nums whitespace-nowrap">{formatAgentDayTableNum(row.tickets)}</td>
                  <td className="p-2 text-right tabular-nums whitespace-nowrap">{formatAgentDayTableNum(row.replies)}</td>
                  <td className="p-2 text-right tabular-nums whitespace-nowrap">{formatAgentDayTableNum(row.notes)}</td>
                  <td className="p-2 text-right tabular-nums whitespace-nowrap">{formatAgentDayTableNum(row.assigned)}</td>
                  <td className="p-2 text-right tabular-nums whitespace-nowrap">{formatAgentDayTableNum(row.resolved)}</td>
                  <td className="p-2 text-right tabular-nums whitespace-nowrap">
                    {row.open == null ? "—" : formatAgentDayTableNum(row.open)}
                  </td>
                  <td className="p-2 text-right tabular-nums whitespace-nowrap">
                    {row.estimateSeconds > 0 ? formatEstTicketLabel(row.estimateSeconds) : row.replies + row.notes + row.resolved > 0 ? "~0s est." : "—"}
                  </td>
                  <td className="p-2 text-right tabular-nums whitespace-nowrap">
                    {row.inboundCalls === 0 && row.outboundCalls === 0 ?
                      "—"
                    : `${row.inboundCalls} / ${row.outboundCalls}`}
                  </td>
                  <td className="p-2 text-right tabular-nums whitespace-nowrap">
                    {row.callTimeSeconds > 0 ? formatDurationSeconds(row.callTimeSeconds) : "—"}
                  </td>
                  <td className="p-2 text-right tabular-nums whitespace-nowrap">
                    {row.lastActiveAt ? formatAgentDayClockIst(row.lastActiveAt) : "—"}
                  </td>
                  <td className={cn("p-2 text-right tabular-nums whitespace-nowrap", row.pending?.guidesToday.behind && "text-red-600 font-medium")}>
                    {row.pending ? `${row.pending.guidesToday.done}/${row.pending.guidesToday.required}` : "—"}
                  </td>
                  <td className="p-2 text-right whitespace-nowrap">
                    {row.pending ?
                      row.pending.count === 0 ?
                        <span className="text-emerald-600">✓</span>
                      : <span
                          className={cn(
                            "tabular-nums",
                            row.pending.hasOverdue ? "font-medium text-red-600" : "text-amber-700",
                          )}
                          title={row.pending.items.map((i) => `${i.typeLabel}: ${i.title}`).join("\n")}
                        >
                          {row.pending.count}
                        </span>
                    : "—"}
                  </td>
                </tr>
              ))
            }
          </tbody>
        </table>
      </div>

      <AgentDayAgentSheet
        agentId={panelAgentId}
        dateIst={panelDate}
        open={Boolean(panelAgentId)}
        activityAgent={panelActivityAgent}
        teamAverages={teamAverages}
        presenceStatusLabel={panelRow?.presenceStatusLabel}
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