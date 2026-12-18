import { useEffect, useMemo, useState, type MouseEvent } from "react";
import {
  AgentDayDoneTodayBlock,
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
  agentDayDoneEmptyMessage,
  agentDayDoneSectionTitle,
  agentDayPeriodHeaderLabel,
  formatDurationSeconds,
  formatEstTicketLabel,
  formatPresenceDuration,
} from "@/lib/format-agent-day";
import { calendarDateIst } from "@/lib/ist-date";
import { AgentDayEventsFeed, AgentDayTimeline } from "@/components/agent-day/agent-day-timeline";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { agentDayStatusDotClass, type AgentPresenceDot } from "@/lib/agent-day-live-status";
import type {
  AgentActivityDrawerAgent,
  AgentActivityDrawerTeam,
  ActivityDrillMetric,
} from "@/components/support-analytics/agent-activity-drill-drawer";
import {
  AgentDayPeriodToolbar,
  presetToRange,
  type AgentDayDatePreset,
} from "@/components/agent-day/agent-day-period-toolbar";
import { AgentDayMetricDialog, type AgentDayMetricDialogState } from "@/components/agent-day/agent-day-metric-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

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

type TeamRangeRow = {
  hubAgentId: string;
  tiles: {
    loggedInMinutes: number;
    estimateSeconds?: number;
    callTimeSeconds: number;
    hasPresenceData?: boolean;
  };
  inboundCalls?: number;
  outboundCalls?: number;
  missedCalls?: number;
};

type CallDrillRow = { direction: string; outcome: string; talkSeconds: number };

function computeCallStats(blocks: CallDrillRow[]) {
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
    } else if (c.direction === "outbound") {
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
}

function normalizePendingItems(items: AgentPendingItem[], preset: AgentDayDatePreset) {
  if (preset === "today") return items;
  return items.map((item) => {
    if (item.type !== "guide_audit" && !/\bremaining today$/i.test(item.title)) return item;
    return { ...item, title: item.title.replace(/ today$/i, "") };
  });
}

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
  onClick,
}: {
  label: string;
  value: string | number;
  team?: string | number | null;
  onClick?: (e: MouseEvent) => void;
}) {
  return (
    <button
      type="button"
      disabled={!onClick}
      onClick={onClick}
      className="min-w-[4.5rem] flex-1 rounded-lg border border-border bg-muted/20 px-2 py-2 text-center disabled:cursor-default"
    >
      <div className={cn("text-lg font-semibold tabular-nums leading-tight", onClick && "text-primary")}>{value}</div>
      <div className="text-[10px] font-medium text-muted-foreground">{label}</div>
      {team != null ? <div className="text-[10px] text-muted-foreground">Team avg {team}</div> : null}
    </button>
  );
}

function fmtTeam(n: number | null | undefined) {
  if (n == null) return "—";
  return Number.isInteger(n) ? n : n.toFixed(1);
}

export function AgentDayAgentSheet({
  agentId,
  dateIst: _dateIst,
  dateFrom: dateFromProp,
  dateTo: dateToProp,
  pagePreset,
  open,
  onOpenChange,
  onDateChange: _onDateChange,
  activityAgent,
  teamAverages,
  presenceStatusLabel,
  presenceDot,
  hubAgentId,
}: {
  agentId: string | null;
  dateIst: string;
  dateFrom?: string;
  dateTo?: string;
  pagePreset?: AgentDayDatePreset;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDateChange: (dateIst: string) => void;
  activityAgent?: AgentActivityDrawerAgent & { presenceDot?: AgentPresenceDot };
  teamAverages?: AgentActivityDrawerTeam;
  presenceStatusLabel?: string | null;
  presenceDot?: AgentPresenceDot | null;
  hubAgentId?: string;
}) {
  const [preset, setPreset] = useState<AgentDayDatePreset>(pagePreset || "today");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [eventsOpen, setEventsOpen] = useState(false);
  const [metricDialog, setMetricDialog] = useState<AgentDayMetricDialogState>(null);
  const range = presetToRange(preset, customFrom, customTo);
  const sheetFrom = range.dateFrom;
  const sheetTo = range.dateTo;
  const singleDay = sheetFrom === sheetTo;
  const detailDate = singleDay ? sheetFrom : sheetTo;
  const todayIst = calendarDateIst(new Date());
  const viewingLiveToday = sheetFrom === todayIst && sheetTo === todayIst;
  const parentMatchesSheet =
    dateFromProp === sheetFrom && dateToProp === sheetTo;
  useEffect(() => {
    if (pagePreset) setPreset(pagePreset);
  }, [pagePreset, agentId]);

  const dayQ = useQuery({
    queryKey: ["agent-day", agentId, detailDate],
    enabled: open && Boolean(agentId) && singleDay,
    queryFn: () => api<AgentDayPayload>(`/api/agent-day/${agentId}?dateIst=${encodeURIComponent(detailDate)}`),
  });

  const rangeRowQ = useQuery({
    queryKey: ["agent-day-team-row", sheetFrom, sheetTo, agentId],
    enabled: open && Boolean(agentId),
    queryFn: async () => {
      const team = await api<{ rows: TeamRangeRow[] }>(
        `/api/agent-day/team?dateFrom=${encodeURIComponent(sheetFrom)}&dateTo=${encodeURIComponent(sheetTo)}`,
      );
      return team.rows.find((r) => r.hubAgentId === agentId) ?? null;
    },
  });

  const callsDrillQ = useQuery({
    queryKey: ["agent-day-calls-drill", agentId, sheetFrom, sheetTo],
    enabled: open && Boolean(agentId),
    queryFn: () =>
      api<{ calls: CallDrillRow[] }>(
        `/api/agent-day/${agentId}/calls-drill?dateFrom=${encodeURIComponent(sheetFrom)}&dateTo=${encodeURIComponent(sheetTo)}`,
      ),
  });

  const pendingAgentId = hubAgentId || agentId;
  const pendingQ = useQuery({
    queryKey: ["agent-pending", pendingAgentId, sheetFrom, sheetTo],
    enabled: open && Boolean(pendingAgentId),
    queryFn: () =>
      api<{ pendingItems: AgentPendingItem[]; doneToday: AgentDoneItem[]; week: AgentWeekRow }>(
        `/api/agent-pending/${pendingAgentId}?dateFrom=${encodeURIComponent(sheetFrom)}&dateTo=${encodeURIComponent(sheetTo)}`,
      ),
  });

  const fdId = activityAgent?.agentFreshdeskId;
  const dayActivityQ = useQuery({
    queryKey: ["agent-activity-day", fdId, sheetFrom, sheetTo],
    enabled: open && Boolean(fdId),
    queryFn: async () => {
      const p = await api<{
        agents: (AgentActivityDrawerAgent & { presenceDot?: AgentPresenceDot })[];
        teamAverages: AgentActivityDrawerTeam;
      }>(`/api/support-analytics/agent-activity?dateFrom=${encodeURIComponent(sheetFrom)}&dateTo=${encodeURIComponent(sheetTo)}`);
      return {
        agent: p.agents.find((a) => a.agentFreshdeskId === fdId) ?? null,
        team: p.teamAverages,
      };
    },
  });

  const payload = dayQ.data;
  const rangeRow = rangeRowQ.data;
  const agent =
    dayActivityQ.data?.agent ??
    (parentMatchesSheet ? activityAgent : undefined);
  const team =
    dayActivityQ.data?.team ??
    (parentMatchesSheet ? teamAverages : undefined);

  const callStats = useMemo(() => {
    if (singleDay && payload?.callBlocks?.length) {
      return computeCallStats(
        (payload.callBlocks as CallDrillRow[]).map((c) => ({
          direction: c.direction,
          outcome: c.outcome,
          talkSeconds: c.talkSeconds,
        })),
      );
    }
  const drill = callsDrillQ.data?.calls ?? [];
    if (drill.length) return computeCallStats(drill);
    if (rangeRow) {
      return {
        inCount: rangeRow.inboundCalls ?? 0,
        outCount: rangeRow.outboundCalls ?? 0,
        inSec: 0,
        outSec: 0,
        missed: rangeRow.missedCalls ?? 0,
        avgTalk:
          rangeRow.tiles.callTimeSeconds > 0 && (rangeRow.inboundCalls ?? 0) + (rangeRow.outboundCalls ?? 0) > 0
            ? Math.round(
                rangeRow.tiles.callTimeSeconds /
                  ((rangeRow.inboundCalls ?? 0) + (rangeRow.outboundCalls ?? 0)),
              )
            : null,
      };
    }
    return { inCount: 0, outCount: 0, inSec: 0, outSec: 0, missed: 0, avgTalk: null };
  }, [singleDay, payload?.callBlocks, callsDrillQ.data?.calls, rangeRow]);

  const presenceMinutes =
    (singleDay && payload ? payload.tiles.loggedInMinutes : undefined) ??
    rangeRow?.tiles.loggedInMinutes ??
    (agent as { onlineMinutesInRange?: number } | undefined)?.onlineMinutesInRange ??
    0;
  const hasPresenceData =
    singleDay && payload ? payload.tiles.hasPresenceData
    : rangeRow?.tiles.hasPresenceData !== undefined ? rangeRow.tiles.hasPresenceData
    : presenceMinutes > 0;

  const statusLabel = presenceStatusLabel || (agent as { presenceStatusLabel?: string } | undefined)?.presenceStatusLabel;
  const dot =
    presenceDot ?? (agent as { presenceDot?: AgentPresenceDot } | undefined)?.presenceDot ?? null;

  const openDrill = (metric: ActivityDrillMetric, title: string) => {
    if (!fdId || !agent) return;
    setMetricDialog({
      kind: "activity",
      metric,
      title: `${title} — ${agent.agentName}`,
      freshdeskAgentId: fdId,
      agentName: agent.agentName,
      dateFrom: sheetFrom,
      dateTo: sheetTo,
    });
  };

  const doneSectionTitle = agentDayDoneSectionTitle(preset, sheetFrom, sheetTo);
  const doneEmptyMessage = agentDayDoneEmptyMessage(preset, sheetFrom, sheetTo);
  const periodHeader = agentDayPeriodHeaderLabel(sheetFrom, sheetTo);
  const pendingItems = normalizePendingItems(pendingQ.data?.pendingItems ?? [], preset);
  const estimateSeconds =
    (singleDay && payload ? payload.tiles.estimateSeconds : undefined) ?? rangeRow?.tiles.estimateSeconds ?? 0;
  const showOpsTiles = Boolean(payload || rangeRow || callsDrillQ.data);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className={cn(
          "flex w-[min(100vw,60vw)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[60vw]",
          "data-[state=open]:duration-300",
        )}
        data-testid="agent-day-agent-sheet"
        onEscapeKeyDown={(e) => {
          if (metricDialog || timelineOpen || eventsOpen) return;
          e.preventDefault();
          onOpenChange(false);
        }}
        onPointerDownOutside={() => onOpenChange(false)}
        onInteractOutside={() => onOpenChange(false)}
      >
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b bg-background/95 px-4 py-3 backdrop-blur">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-lg font-semibold leading-tight">
              {viewingLiveToday ?
                <span
                  className={cn("size-2.5 shrink-0 rounded-full", agentDayStatusDotClass(dot, statusLabel))}
                  aria-hidden
                />
              : null}
              {payload?.agentName || agent?.agentName || "Agent"}
            </p>
            <p className="text-xs text-muted-foreground">
              {periodHeader}
              {viewingLiveToday && statusLabel ? ` · ${statusLabel}` : ""}
            </p>
          </div>
          <AgentDayPeriodToolbar
            preset={preset}
            onPresetChange={setPreset}
            customFrom={customFrom}
            customTo={customTo}
            onCustomFrom={setCustomFrom}
            onCustomTo={setCustomTo}
          />
          <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => window.print()}>
            Export PDF
          </Button>
          <Button type="button" variant="ghost" size="icon" className="h-9 w-9" aria-label="Close" onClick={() => onOpenChange(false)}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {dayQ.isLoading || dayActivityQ.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
          {agent && team ?
            <>
              <section className="space-y-2">
                <h2 className="text-sm font-semibold">Pending now</h2>
                {pendingQ.isError ?
                  <div className="space-y-2 text-sm text-destructive">
                    <p>Could not load pending items.</p>
                    <Button type="button" size="sm" variant="outline" onClick={() => void pendingQ.refetch()}>
                      Retry
                    </Button>
                  </div>
                : pendingQ.isLoading ?
                  <p className="text-sm text-muted-foreground">Loading…</p>
                : pendingQ.data ?
                  <AgentDayPendingBlock items={pendingItems} />
                : null}
              </section>

              <section className="mt-4 space-y-2">
                <h2 className="text-sm font-semibold">{doneSectionTitle}</h2>
                {pendingQ.data ?
                  <AgentDayDoneTodayBlock
                    items={pendingQ.data.doneToday}
                    agentId={hubAgentId || agentId || ""}
                    emptyMessage={doneEmptyMessage}
                  />
                : null}
              </section>

              {pendingQ.data?.week ? (
                <section className="mt-4 space-y-2">
                  <h2 className="text-sm font-semibold">This week</h2>
                  <AgentDayWeekRowTable week={pendingQ.data.week} />
                </section>
              ) : null}

              <div className="mt-4 flex flex-wrap gap-2">
                <SummaryTile label="Tickets" value={agent.uniqueTicketsTouched} team={fmtTeam(team.uniqueTicketsTouched)} onClick={() => openDrill("unique_tickets", "Tickets")} />
                <SummaryTile label="Replies" value={agent.publicReplies} team={fmtTeam(team.publicReplies)} onClick={() => openDrill("replies", "Replies")} />
                <SummaryTile label="Notes" value={agent.privateNotes} team={fmtTeam(team.privateNotes)} onClick={() => openDrill("notes", "Notes")} />
                <SummaryTile label="Assigned" value={agent.assignedToday} team={fmtTeam(team.assignedToday)} onClick={() => openDrill("assigned", "Assigned")} />
                <SummaryTile label="Resolved" value={agent.resolvedToday} team={fmtTeam(team.resolvedToday)} onClick={() => openDrill("resolved", "Resolved")} />
                <SummaryTile label="Open" value={agent.openNow} team="—" onClick={() => openDrill("open_now", "Open")} />
                <SummaryTile label="Replies/hr" value={agent.repliesPerHourOnline ?? "—"} team={team.repliesPerHourOnline ?? "—"} />
              </div>

              {showOpsTiles ?
              <div className="mt-3 flex flex-wrap gap-2">
                <SummaryTile
                  label="Logged in"
                  value={formatPresenceDuration(presenceMinutes, hasPresenceData)}
                />
                <SummaryTile
                  label="Ticket time (est.)"
                  value={formatEstTicketLabel(estimateSeconds)}
                />
                <SummaryTile
                  label="Inbound calls"
                  value={`${callStats.inCount} · ${formatDurationSeconds(callStats.inSec)}`}
                  onClick={() => {
                    if (!agentId) return;
                    setMetricDialog({
                      kind: "calls",
                      hubAgentId: agentId,
                      agentName: agent.agentName,
                      dateFrom: sheetFrom,
                      dateTo: sheetTo,
                    });
                  }}
                />
                <SummaryTile
                  label="Outbound calls"
                  value={`${callStats.outCount} · ${formatDurationSeconds(callStats.outSec)}`}
                  onClick={() => {
                    if (!agentId) return;
                    setMetricDialog({
                      kind: "calls",
                      hubAgentId: agentId,
                      agentName: agent.agentName,
                      dateFrom: sheetFrom,
                      dateTo: sheetTo,
                    });
                  }}
                />
                <SummaryTile label="Missed calls" value={callStats.missed} />
                <SummaryTile label="Avg talk time" value={callStats.avgTalk != null ? formatDurationSeconds(callStats.avgTalk) : "—"} />
              </div>
              : null}

              {singleDay && payload ?
                <div className="mt-5 flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setTimelineOpen(true)}>
                    Timeline
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => setEventsOpen(true)}>
                    Events ({payload.events.length})
                  </Button>
                </div>
              : null}
            </>
          : !agent && !dayQ.isLoading ?
            <p className="text-sm text-muted-foreground">Activity metrics for this agent are not available in the selected range.</p>
          : null}
          {dayQ.isError ? <p className="text-sm text-destructive">Could not load this day.</p> : null}
        </div>
      </SheetContent>

      <AgentDayMetricDialog state={metricDialog} onClose={() => setMetricDialog(null)} />

      <Dialog open={timelineOpen} onOpenChange={setTimelineOpen}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Timeline · 9am–9pm IST</DialogTitle>
          </DialogHeader>
          {payload && singleDay ?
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
          : null}
        </DialogContent>
      </Dialog>

      <Dialog open={eventsOpen} onOpenChange={setEventsOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Events {payload ? `(${payload.events.length})` : ""}</DialogTitle>
          </DialogHeader>
          {payload ?
            <AgentDayEventsFeed ticketEvents={payload.events as FeedEvent[]} callBlocks={payload.callBlocks} />
          : null}
        </DialogContent>
      </Dialog>
    </Sheet>
  );
}