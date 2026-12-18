import { useEffect, useMemo } from "react";
import {
  AgentDayDoneTodayBlock,
  AgentDayEventsCollapsible,
  AgentDayPendingBlock,
  AgentDayWeekRowTable,
  type AgentPendingItem,
  type AgentDoneItem,
  type AgentWeekRow,
} from "@/components/agent-day/agent-day-pending-sections";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import {
  formatAgentDayClockIst,
  formatAgentDayDateIst,
  formatDurationSeconds,
  formatEstTicketLabel,
  formatPresenceDuration,
} from "@/lib/format-agent-day";
import { AgentDayEventsFeed, AgentDayTimeline } from "@/components/agent-day/agent-day-timeline";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { agentDayStatusDotClass } from "@/lib/agent-day-live-status";
import type {
  AgentActivityDrawerAgent,
  AgentActivityDrawerTeam,
} from "@/components/support-analytics/agent-activity-drill-drawer";

type AgentDayPayload = {
  agentName: string;
  dateIst: string;
  status: "live" | "final";
  shift: { display: string | null; start: string | null; end: string | null };
  tiles: {
    loggedInMinutes: number;
    estimateSeconds?: number;
    callTimeSeconds: number;
    hasPresenceData?: boolean;
  };
  presenceTimeline: Parameters<typeof AgentDayTimeline>[0]["presenceTimeline"];
  callBlocks: Parameters<typeof AgentDayTimeline>[0]["callBlocks"];
  idleGaps: Parameters<typeof AgentDayTimeline>[0]["idleGaps"];
  events: FeedEvent[];
};

type FeedEvent = {
  at: string;
  type: string;
  subject?: string;
  ticketFreshdeskId?: number;
  ticketDisplayId?: number | null;
  direction?: string;
  outcome?: string;
  customerPhone?: string;
  recordingUrl?: string | null;
  durationSeconds?: number;
};

function SummaryTile({
  label,
  value,
  team,
}: {
  label: string;
  value: string | number;
  team?: string | number | null;
}) {
  return (
    <div className="min-w-[4.5rem] flex-1 rounded-lg border border-border bg-muted/20 px-2 py-2 text-center">
      <div className="text-lg font-semibold tabular-nums leading-tight">{value}</div>
      <div className="text-[10px] font-medium text-muted-foreground">{label}</div>
      {team != null ? <div className="text-[10px] text-muted-foreground">Team avg {team}</div> : null}
    </div>
  );
}

function fmtTeam(n: number | null | undefined) {
  if (n == null) return "—";
  return Number.isInteger(n) ? n : n.toFixed(1);
}

export function AgentDayAgentSheet({
  agentId,
  dateIst,
  open,
  onOpenChange,
  onDateChange,
  activityAgent,
  teamAverages,
  presenceStatusLabel,
}: {
  agentId: string | null;
  dateIst: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDateChange: (dateIst: string) => void;
  activityAgent?: AgentActivityDrawerAgent;
  teamAverages?: AgentActivityDrawerTeam;
  presenceStatusLabel?: string | null;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  const dayQ = useQuery({
    queryKey: ["agent-day", agentId, dateIst],
    enabled: open && Boolean(agentId),
    queryFn: () => api<AgentDayPayload>(`/api/agent-day/${agentId}?dateIst=${encodeURIComponent(dateIst)}`),
  });

  const pendingQ = useQuery({
    queryKey: ["agent-pending", agentId, dateIst],
    enabled: open && Boolean(agentId),
    queryFn: () =>
      api<{ pendingItems: AgentPendingItem[]; doneToday: AgentDoneItem[]; week: AgentWeekRow }>(
        `/api/agent-pending/${agentId}?dateIst=${encodeURIComponent(dateIst)}`,
      ),
  });

  const fdId = activityAgent?.agentFreshdeskId;
  const dayActivityQ = useQuery({
    queryKey: ["agent-activity-day", fdId, dateIst],
    enabled: open && Boolean(fdId),
    queryFn: async () => {
      const p = await api<{
        agents: AgentActivityDrawerAgent[];
        teamAverages: AgentActivityDrawerTeam;
      }>(`/api/support-analytics/agent-activity?dateFrom=${encodeURIComponent(dateIst)}&dateTo=${encodeURIComponent(dateIst)}`);
      return {
        agent: p.agents.find((a) => a.agentFreshdeskId === fdId) ?? null,
        team: p.teamAverages,
      };
    },
  });

  const payload = dayQ.data;
  const agent = dayActivityQ.data?.agent ?? activityAgent;
  const team = dayActivityQ.data?.team ?? teamAverages;

  const callStats = useMemo(() => {
    const blocks = payload?.callBlocks ?? [];
    let inCount = 0;
    let outCount = 0;
    let inSec = 0;
    let outSec = 0;
    let missed = 0;
    let talkTotal = 0;
    let talkN = 0;
    for (const c of blocks) {
      if (c.direction === "inbound") {
        inCount += 1;
        inSec += c.talkSeconds;
        if (c.outcome !== "connected") missed += 1;
      } else {
        outCount += 1;
        outSec += c.talkSeconds;
      }
      if (c.talkSeconds > 0) {
        talkTotal += c.talkSeconds;
        talkN += 1;
      }
    }
    const avgTalk = talkN ? Math.round(talkTotal / talkN) : null;
    return { inCount, outCount, inSec, outSec, missed, avgTalk };
  }, [payload?.callBlocks]);

  const lastActiveLabel = useMemo(() => {
    const at = (agent as { lastActivityAt?: string | null } | undefined)?.lastActivityAt;
    if (at) return formatAgentDayClockIst(at);
    const mins = agent?.lastActivityMinutesAgo;
    if (mins == null) return null;
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    return `${Math.floor(mins / 60)}h ago`;
  }, [agent?.lastActivityMinutesAgo]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className={cn(
          "flex w-[min(100vw,60vw)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[60vw]",
          "data-[state=open]:duration-300",
        )}
        data-testid="agent-day-agent-sheet"
      >
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b bg-background/95 px-4 py-3 backdrop-blur">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-lg font-semibold leading-tight">
              <span
                className={cn(
                  "size-2.5 shrink-0 rounded-full",
                  agentDayStatusDotClass(
                    (agent as { presenceDot?: string } | undefined)?.presenceDot as Parameters<typeof agentDayStatusDotClass>[0],
                    presenceStatusLabel,
                  ),
                )}
                aria-hidden
              />
              {payload?.agentName || agent?.agentName || "Agent"}
            </p>
            <p className="text-xs text-muted-foreground">
              {formatAgentDayDateIst(dateIst)}
              {lastActiveLabel ? ` · Last active ${lastActiveLabel}` : ""}
              {presenceStatusLabel ? ` · ${presenceStatusLabel}` : ""}
            </p>
          </div>
          <input
            type="date"
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={dateIst}
            onChange={(e) => onDateChange(e.target.value)}
          />
          <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => window.print()}>
            Export PDF
          </Button>
          <Button type="button" variant="ghost" size="icon" className="h-9 w-9" aria-label="Close" onClick={() => onOpenChange(false)}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {dayQ.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
          {payload && agent && team ?
            <>
              <section className="space-y-2">
                <h2 className="text-sm font-semibold">Pending</h2>
                {pendingQ.data ?
                  <AgentDayPendingBlock items={pendingQ.data.pendingItems} />
                : <p className="text-sm text-muted-foreground">Loading…</p>}
              </section>

              <section className="mt-4 space-y-2">
                <h2 className="text-sm font-semibold">Done today</h2>
                {pendingQ.data ? <AgentDayDoneTodayBlock items={pendingQ.data.doneToday} /> : null}
              </section>

              {pendingQ.data?.week ? (
                <section className="mt-4 space-y-2">
                  <h2 className="text-sm font-semibold">This week</h2>
                  <AgentDayWeekRowTable week={pendingQ.data.week} />
                </section>
              ) : null}

              <div className="mt-4 flex flex-wrap gap-2">
                <SummaryTile label="Tickets" value={agent.uniqueTicketsTouched} team={fmtTeam(team.uniqueTicketsTouched)} />
                <SummaryTile label="Replies" value={agent.publicReplies} team={fmtTeam(team.publicReplies)} />
                <SummaryTile label="Notes" value={agent.privateNotes} team={fmtTeam(team.privateNotes)} />
                <SummaryTile label="Assigned" value={agent.assignedToday} team={fmtTeam(team.assignedToday)} />
                <SummaryTile label="Resolved" value={agent.resolvedToday} team={fmtTeam(team.resolvedToday)} />
                <SummaryTile label="Open" value={agent.openNow} team="—" />
                <SummaryTile label="Replies/hr" value={agent.repliesPerHourOnline ?? "—"} team={team.repliesPerHourOnline ?? "—"} />
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <SummaryTile
                  label="Logged in"
                  value={formatPresenceDuration(payload.tiles.loggedInMinutes, payload.tiles.hasPresenceData)}
                />
                <SummaryTile
                  label="Ticket time (est.)"
                  value={formatEstTicketLabel(payload.tiles.estimateSeconds ?? 0)}
                />
                <SummaryTile
                  label="Inbound calls"
                  value={`${callStats.inCount} · ${formatDurationSeconds(callStats.inSec)}`}
                />
                <SummaryTile
                  label="Outbound calls"
                  value={`${callStats.outCount} · ${formatDurationSeconds(callStats.outSec)}`}
                />
                <SummaryTile label="Missed calls" value={callStats.missed} />
                <SummaryTile label="Avg talk time" value={callStats.avgTalk != null ? formatDurationSeconds(callStats.avgTalk) : "—"} />
              </div>

              <section className="mt-5 space-y-2">
                <h2 className="text-sm font-semibold">Timeline · 9am–9pm IST</h2>
                <AgentDayTimeline
                  dateIst={payload.dateIst}
                  status={payload.status}
                  shiftStart={null}
                  shiftEnd={null}
                  fixedIstDayWindow
                  presenceTimeline={payload.presenceTimeline}
                  callBlocks={payload.callBlocks}
                  idleGaps={payload.idleGaps}
                  eventMarks={payload.events
                    .filter((e) => ["reply", "note", "resolved", "assigned"].includes(e.type))
                    .map((e) => ({
                      at: e.at,
                      type: e.type,
                      ticketFreshdeskId: e.ticketFreshdeskId ?? undefined,
                      ticketDisplayId: e.ticketDisplayId ?? undefined,
                      subject: e.subject,
                      durationSeconds: e.durationSeconds,
                    }))}
                />
              </section>

              <AgentDayEventsCollapsible count={payload.events.length}>
                <AgentDayEventsFeed ticketEvents={payload.events as FeedEvent[]} callBlocks={payload.callBlocks} />
              </AgentDayEventsCollapsible>
            </>
          : payload && !agent ?
            <p className="text-sm text-muted-foreground">Activity metrics load for Today with ticket sync — widen date or check group filter.</p>
          : null}
          {dayQ.isError ? <p className="text-sm text-destructive">Could not load this day.</p> : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}