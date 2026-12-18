import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { useAuth } from "@/lib/auth";
import { formatDurationSeconds, formatEstTicketLabel } from "@/lib/format-agent-day";
import { AgentDayAgentSheet } from "@/components/agent-day/agent-day-agent-sheet";
import { AgentDaySettingsDialog } from "@/components/agent-day/agent-day-settings-dialog";
import {
  AgentDayPeriodToolbar,
  presetToRange,
  type AgentDayDatePreset,
} from "@/components/agent-day/agent-day-period-toolbar";
import { agentDayStatusDotClass, formatAgentDayTableNum, type AgentPresenceDot } from "@/lib/agent-day-live-status";
import { cn } from "@/lib/utils";
import type { AgentActivityDrawerAgent, AgentActivityDrawerTeam, ActivityDrillMetric } from "@/components/support-analytics/agent-activity-drill-drawer";
import { AgentDayMetricDialog, type AgentDayMetricDialogState } from "@/components/agent-day/agent-day-metric-dialog";
import { AgentDayTodayGlance } from "@/components/agent-day/agent-day-today-glance";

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
  items: { typeLabel: string; title: string; href?: string; overdue: boolean }[];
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
  tickets: "Tickets you replied to or noted today.",
  replies: "Public replies on tickets.",
  notes: "Private notes on tickets.",
  assigned: "Tickets newly assigned to you today.",
  resolved: "Tickets you resolved after you replied or noted on them that day (excludes automation-only closes).",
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

function NumBtn({
  value,
  disabled,
  onClick,
  className,
}: {
  value: string | number;
  disabled?: boolean;
  onClick?: (e: MouseEvent) => void;
  className?: string;
}) {
  if (disabled || value === "—") {
    return <span className={cn("tabular-nums", className)}>{value}</span>;
  }
  return (
    <button
      type="button"
      className={cn(
        "tabular-nums text-primary underline-offset-2 hover:underline",
        className,
      )}
      onClick={onClick}
    >
      {value}
    </button>
  );
}

export function AgentDayTeamPage() {
  const { effective, can } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const panelAgentId = searchParams.get("agent");
  const panelDate = searchParams.get("date") || todayIst();
  const canTeam = can("agent_day.view_team");
  const selfOnly = !canTeam && can("agent_day.view_own");
  const panelDismissedRef = useRef(false);
  const [preset, setPreset] = useState<AgentDayDatePreset>("today");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [sortKey, setSortKey] = useState<string>("agentName");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [metricDialog, setMetricDialog] = useState<AgentDayMetricDialogState>(null);

  const range = presetToRange(preset, customFrom, customTo);

  const activityQ = useQuery({
    queryKey: ["support-analytics", "agent-activity", range.dateFrom, range.dateTo],
    queryFn: () => {
      const p = new URLSearchParams({ dateFrom: range.dateFrom, dateTo: range.dateTo });
      return api<ActivityPayload>(`/api/support-analytics/agent-activity?${p.toString()}`);
    },
    staleTime: STALE.operational,
    enabled: canTeam || selfOnly,
  });

  const teamQ = useQuery({
    queryKey: ["agent-day-team", range.dateFrom, range.dateTo],
    queryFn: () =>
      api<{ rows: TeamRow[] }>(
        `/api/agent-day/team?dateFrom=${encodeURIComponent(range.dateFrom)}&dateTo=${encodeURIComponent(range.dateTo)}`,
      ),
    enabled: canTeam,
  });

  const mySummaryQ = useQuery({
    queryKey: ["agent-day-my-summary", range.dateFrom, range.dateTo],
    queryFn: () =>
      api<{ row: TeamRow | null; hubAgentId: string; agentName: string }>(
        `/api/agent-day/my-summary?dateFrom=${encodeURIComponent(range.dateFrom)}&dateTo=${encodeURIComponent(range.dateTo)}`,
      ),
    enabled: selfOnly && Boolean(effective?.id),
  });

  const pendingQ = useQuery({
    queryKey: ["agent-pending-summaries"],
    queryFn: () => api<{ summaries: Record<string, PendingSummary> }>("/api/agent-pending-summaries"),
    enabled: canTeam,
    staleTime: STALE.operational,
  });

  const selfPendingQ = useQuery({
    queryKey: ["agent-pending", "me", "summary"],
    queryFn: () => api<{ pending: PendingSummary }>("/api/agent-pending/me"),
    enabled: selfOnly && Boolean(effective?.id),
    staleTime: STALE.operational,
  });

  useEffect(() => {
    if (!selfOnly || !effective?.id) return;
    if (panelAgentId === effective.id) {
      panelDismissedRef.current = false;
      return;
    }
    if (panelDismissedRef.current) return;
    const q = new URLSearchParams(searchParams);
    q.set("agent", effective.id);
    if (!q.get("date")) q.set("date", range.dateTo);
    setSearchParams(q, { replace: true });
  }, [selfOnly, effective?.id, panelAgentId, range.dateTo, searchParams, setSearchParams]);

  const rows = useMemo(() => {
    const actByFd = new Map((activityQ.data?.agents ?? []).map((a) => [a.agentFreshdeskId, a]));
    if (selfOnly) {
      const t = mySummaryQ.data?.row;
      if (!t) return [];
      const act = t.freshdeskAgentId ? actByFd.get(t.freshdeskAgentId) : undefined;
      const pending = selfPendingQ.data?.pending;
      const hubId = mySummaryQ.data?.hubAgentId || t.hubAgentId;
      const name = mySummaryQ.data?.agentName || t.agentName;
      return [
        {
          hubAgentId: hubId,
          agentName: name,
          freshdeskAgentId: t.freshdeskAgentId ?? null,
          presenceStatusLabel: act?.presenceStatusLabel ?? undefined,
          presenceDot: act?.presenceDot ?? undefined,
          pending,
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
        } satisfies MergedRow,
      ];
    }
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
    const filtered = merged;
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
        return 0;
      };
      const av = pick(a);
      const bv = pick(b);
      if (av < bv) return sortDir === "asc" ? -1 : 1;
      if (av > bv) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
    return filtered;
  }, [
    selfOnly,
    mySummaryQ.data,
    selfPendingQ.data?.pending,
    teamQ.data?.rows,
    activityQ.data?.agents,
    pendingQ.data?.summaries,
    sortKey,
    sortDir,
  ]);

  const openActivityDrill = (
    row: MergedRow,
    metric: ActivityDrillMetric,
    title: string,
    e: React.MouseEvent,
  ) => {
    e.stopPropagation();
    if (row.freshdeskAgentId == null) return;
    setMetricDialog({
      kind: "activity",
      metric,
      title: `${title} — ${row.agentName}`,
      freshdeskAgentId: row.freshdeskAgentId,
      agentName: row.agentName,
      dateFrom: range.dateFrom,
      dateTo: range.dateTo,
    });
  };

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

  if (!canTeam && !selfOnly) {
    return <p className="p-6 text-sm text-muted-foreground">You do not have access to Agent Day.</p>;
  }

  const tableLoading = selfOnly ?
    mySummaryQ.isLoading || activityQ.isLoading || selfPendingQ.isLoading
  : teamQ.isLoading || activityQ.isLoading;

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
        />
        {canTeam ? <AgentDaySettingsDialog /> : null}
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
              <Th label="Guides today" tip={COL_TIPS.guidesToday} className="text-right" />
              <Th label="Pending" tip={COL_TIPS.pending} className="text-right" />
            </tr>
          </thead>
          <tbody>
            {tableLoading ?
              <tr>
                <td colSpan={12} className="p-8 text-muted-foreground">
                  Loading…
                </td>
              </tr>
            : rows.map((row) => (
                <tr
                  key={row.hubAgentId}
                  className="cursor-pointer border-t hover:bg-muted/30"
                  onClick={() => {
                    panelDismissedRef.current = false;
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
                  <td className="p-2 text-right whitespace-nowrap">
                    <NumBtn
                      value={formatAgentDayTableNum(row.tickets)}
                      onClick={(e) => openActivityDrill(row, "unique_tickets", "Tickets", e)}
                    />
                  </td>
                  <td className="p-2 text-right whitespace-nowrap">
                    <NumBtn value={formatAgentDayTableNum(row.replies)} onClick={(e) => openActivityDrill(row, "replies", "Replies", e)} />
                  </td>
                  <td className="p-2 text-right whitespace-nowrap">
                    <NumBtn value={formatAgentDayTableNum(row.notes)} onClick={(e) => openActivityDrill(row, "notes", "Notes", e)} />
                  </td>
                  <td className="p-2 text-right whitespace-nowrap">
                    <NumBtn value={formatAgentDayTableNum(row.assigned)} onClick={(e) => openActivityDrill(row, "assigned", "Assigned", e)} />
                  </td>
                  <td className="p-2 text-right whitespace-nowrap">
                    <NumBtn value={formatAgentDayTableNum(row.resolved)} onClick={(e) => openActivityDrill(row, "resolved", "Resolved", e)} />
                  </td>
                  <td className="p-2 text-right whitespace-nowrap">
                    <NumBtn
                      value={row.open == null ? "—" : formatAgentDayTableNum(row.open)}
                      disabled={row.open == null}
                      onClick={(e) => openActivityDrill(row, "open_now", "Open tickets", e)}
                    />
                  </td>
                  <td className="p-2 text-right tabular-nums whitespace-nowrap">
                    {row.estimateSeconds > 0 ? formatEstTicketLabel(row.estimateSeconds) : row.replies + row.notes + row.resolved > 0 ? "~0s est." : "—"}
                  </td>
                  <td className="p-2 text-right whitespace-nowrap">
                    {row.inboundCalls === 0 && row.outboundCalls === 0 ?
                      "—"
                    : <button
                        type="button"
                        className="tabular-nums text-primary hover:underline"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMetricDialog({
                            kind: "calls",
                            hubAgentId: row.hubAgentId,
                            agentName: row.agentName,
                            dateFrom: range.dateFrom,
                            dateTo: range.dateTo,
                          });
                        }}
                      >
                        {row.inboundCalls} / {row.outboundCalls}
                      </button>
                    }
                  </td>
                  <td className="p-2 text-right tabular-nums whitespace-nowrap">
                    {row.callTimeSeconds > 0 ? formatDurationSeconds(row.callTimeSeconds) : "—"}
                  </td>
                  <td className={cn("p-2 text-right tabular-nums whitespace-nowrap", row.pending?.guidesToday.behind && "text-red-600 font-medium")}>
                    {row.pending ? `${row.pending.guidesToday.done}/${row.pending.guidesToday.required}` : "—"}
                  </td>
                  <td className="p-2 text-right whitespace-nowrap">
                    {row.pending ?
                      row.pending.count === 0 ?
                        <span className="text-emerald-600">✓</span>
                      : <button
                          type="button"
                          className={cn(
                            "tabular-nums underline-offset-2 hover:underline",
                            row.pending.hasOverdue ? "font-medium text-red-600" : "text-amber-700",
                          )}
                          onClick={(e) => {
                            e.stopPropagation();
                            setMetricDialog({
                              kind: "pending",
                              hubAgentId: row.hubAgentId,
                              agentName: row.agentName,
                              items: row.pending!.items,
                            });
                          }}
                        >
                          {row.pending.count}
                        </button>
                    : "—"}
                  </td>
                </tr>
              ))
            }
          </tbody>
        </table>
      </div>

      {canTeam ? <AgentDayTodayGlance /> : null}

      <AgentDayMetricDialog state={metricDialog} onClose={() => setMetricDialog(null)} />

      <AgentDayAgentSheet
        agentId={panelAgentId}
        dateIst={panelDate}
        dateFrom={range.dateFrom}
        dateTo={range.dateTo}
        pagePreset={preset}
        open={Boolean(panelAgentId)}
        presenceDot={panelRow?.presenceDot}
        activityAgent={panelActivityAgent}
        teamAverages={teamAverages}
        presenceStatusLabel={panelRow?.presenceStatusLabel}
        hubAgentId={panelRow?.hubAgentId}
        onOpenChange={(open) => {
          if (!open) {
            panelDismissedRef.current = true;
            const q = new URLSearchParams(searchParams);
            q.delete("agent");
            setSearchParams(q, { replace: true });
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