import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { LoadingBlock } from "@/components/bits";
import { api } from "@/lib/api";
import { FreshdeskTicketLink } from "@/lib/freshdesk-ticket";
import { cn } from "@/lib/utils";
import { STALE } from "@/lib/query-client";
import type { PresenceTimelineSegment } from "@/components/support-analytics/presence-daily-types";
import { segmentStatusLabel, statusVisual } from "@/components/support-analytics/presence-attendance-shared";
import { calendarDateIst } from "@/lib/ist-date";

export type ActivityDrillMetric =
  | "assigned"
  | "unassigned"
  | "replies"
  | "notes"
  | "resolved"
  | "unique_tickets"
  | "open_now"
  | "touches_all"
  | "source_email"
  | "source_chat"
  | "source_phone"
  | "source_other"
  | "priority_low"
  | "priority_medium"
  | "priority_high"
  | "priority_urgent";

export type AgentActivityDrawerAgent = {
  agentFreshdeskId: number;
  agentName: string;
  presenceStatusLabel?: string | null;
  uniqueTicketsTouched: number;
  publicReplies: number;
  privateNotes: number;
  assignedToday: number;
  resolvedToday: number;
  openNow: number;
  repliesPerHourOnline: number | null;
  lastActivityMinutesAgo: number | null;
};

export type AgentActivityDrawerTeam = {
  uniqueTicketsTouched: number;
  publicReplies: number;
  privateNotes: number;
  assignedToday: number;
  resolvedToday: number;
  repliesPerHourOnline: number | null;
};

export type DrillOpenRequest = {
  metric: ActivityDrillMetric;
  freshdeskAgentId?: number | null;
  agentName?: string;
  metricLabel: string;
  dateFrom: string;
  dateTo: string;
  group: string;
  agent?: AgentActivityDrawerAgent;
  team?: AgentActivityDrawerTeam;
};

type DrillPayload = {
  events: Array<{
    occurredAt: string;
    ticketFreshdeskId: number;
    displayId: number | null;
    subject: string;
    eventLabel: string;
    eventKind: string;
    sourceBucket: string;
    sourceLabel: string;
    priorityLabel: string;
    statusLabel: string;
    agentName: string;
  }>;
  eventCount: number;
  ticketCount: number;
};

type TimelinePayload = {
  agentName: string;
  dateIst: string;
  presenceTimeline: PresenceTimelineSegment[];
  replyMarks: { at: string; ticketFreshdeskId: number; displayId: number }[];
  noteMarks: { at: string; ticketFreshdeskId: number; displayId: number }[];
};

const SOURCE_CHIP: Record<string, string> = {
  email: "bg-sky-500/15 text-sky-800",
  chat: "bg-violet-500/15 text-violet-800",
  phone: "bg-emerald-500/15 text-emerald-800",
  other: "bg-muted text-muted-foreground",
};

const DAY_START_H = 9;
const DAY_END_H = 21;

function formatIstTime(iso: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

function istHourMinute(iso: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "numeric",
    hour12: false,
  }).formatToParts(new Date(iso));
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

function pctOnDayAxis(iso: string) {
  const mins = istHourMinute(iso);
  const start = DAY_START_H * 60;
  const end = DAY_END_H * 60;
  const span = end - start;
  return Math.max(0, Math.min(100, ((mins - start) / span) * 100));
}

function lastActiveLabel(minutes: number | null | undefined) {
  if (minutes == null) return "—";
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const h = Math.floor(minutes / 60);
  return `${h}h ago`;
}

const EVENT_CHIPS = [
  { id: "", label: "All", metric: "touches_all" as const },
  { id: "reply", label: "Replies", metric: "replies" as const },
  { id: "private_note", label: "Notes", metric: "notes" as const },
  { id: "assigned_to_agent", label: "Assigned", metric: "assigned" as const },
  { id: "resolved", label: "Resolved", metric: "resolved" as const },
];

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
      <div className="text-lg font-semibold tabular-nums">{value}</div>
      <div className="text-[10px] font-medium text-muted-foreground">{label}</div>
      {team != null ? <div className="text-[10px] text-muted-foreground">Team {team}</div> : null}
    </div>
  );
}

function AgentDayTimeline({ data, dateIst }: { data: TimelinePayload; dateIst: string }) {
  const axisLabels = [9, 12, 15, 18, 21];
  const segments = data.presenceTimeline ?? [];
  const dayStartIso = `${dateIst}T09:00:00+05:30`;
  const dayEndIso = `${dateIst}T21:00:00+05:30`;
  const dayStart = new Date(dayStartIso).getTime();
  const dayEnd = new Date(dayEndIso).getTime();
  const span = dayEnd - dayStart;

  const lane = segments
    .map((seg, i) => {
      const s = Math.max(new Date(seg.start).getTime(), dayStart);
      const e = Math.min(seg.end ? new Date(seg.end).getTime() : Date.now(), dayEnd);
      if (e <= s) return null;
      const left = ((s - dayStart) / span) * 100;
      const width = ((e - s) / span) * 100;
      const label = segmentStatusLabel(seg);
      const vis = statusVisual(label, false);
      return (
        <div
          key={i}
          title={`${label} (${seg.durationMinutes}m)`}
          className={cn("absolute top-0 h-full", vis.bar)}
          style={{ left: `${left}%`, width: `${Math.max(width, 0.4)}%` }}
        />
      );
    })
    .filter(Boolean);

  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <p className="text-xs font-medium text-muted-foreground">Timeline · {dateIst} (9am–9pm IST)</p>
      <div className="flex flex-wrap gap-3 text-[10px] text-muted-foreground">
        {[
          { label: "Online", cls: "bg-emerald-500" },
          { label: "Break", cls: "bg-orange-500" },
          { label: "Lunch", cls: "bg-amber-500" },
          { label: "Offline", cls: "bg-slate-400" },
        ].map((x) => (
          <span key={x.label} className="inline-flex items-center gap-1">
            <span className={cn("h-2 w-2 rounded-sm", x.cls)} />
            {x.label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-sky-500" />
          Reply
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-slate-500" />
          Note
        </span>
      </div>
      <div className="relative h-7 overflow-hidden rounded-md border border-border bg-muted/30">
        <div className="relative h-full w-full">{lane}</div>
      </div>
      <div className="relative h-4">
        {data.replyMarks.map((m, i) => (
          <div
            key={`r-${i}`}
            title={`Reply · #${m.displayId} · ${formatIstTime(m.at)}`}
            className="absolute top-1 h-2 w-2 -translate-x-1/2 rounded-full bg-sky-500"
            style={{ left: `${pctOnDayAxis(m.at)}%` }}
          />
        ))}
        {data.noteMarks.map((m, i) => (
          <div
            key={`n-${i}`}
            title={`Note · #${m.displayId} · ${formatIstTime(m.at)}`}
            className="absolute top-1 h-2 w-2 -translate-x-1/2 rounded-full bg-slate-500"
            style={{ left: `${pctOnDayAxis(m.at)}%` }}
          />
        ))}
      </div>
      <div className="flex justify-between text-[10px] tabular-nums text-muted-foreground">
        {axisLabels.map((h) => (
          <span key={h}>{h === 12 ? "12pm" : h < 12 ? `${h}am` : `${h - 12}pm`}</span>
        ))}
      </div>
    </div>
  );
}

export function AgentActivityDrillDrawer({
  request,
  onClose,
  teamView,
}: {
  request: DrillOpenRequest | null;
  onClose: () => void;
  teamView?: boolean;
}) {
  const [eventKind, setEventKind] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [drillMetric, setDrillMetric] = useState<ActivityDrillMetric>("touches_all");

  useEffect(() => {
    if (!request) return;
    setSourceFilter("");
    const chip = EVENT_CHIPS.find((c) => c.metric === request.metric);
    if (chip && chip.id) {
      setEventKind(chip.id);
      setDrillMetric(request.metric);
    } else if (request.metric === "touches_all" || request.metric === "unique_tickets") {
      setEventKind("");
      setDrillMetric("touches_all");
    } else {
      setEventKind("");
      setDrillMetric(request.metric);
    }
  }, [request]);

  const singleDay = request && request.dateFrom === request.dateTo ? request.dateTo : null;

  const timeline = useQuery({
    queryKey: ["support-analytics", "agent-activity-timeline", request?.agent?.agentFreshdeskId, singleDay],
    queryFn: () =>
      api<TimelinePayload>(
        `/api/support-analytics/agent-activity/${request!.agent!.agentFreshdeskId}/timeline?dateIst=${encodeURIComponent(singleDay!)}`,
      ),
    enabled: Boolean(request?.agent && singleDay),
    staleTime: STALE.operational,
  });

  const drill = useQuery({
    queryKey: [
      "support-analytics",
      "agent-activity-drill",
      drillMetric,
      request?.freshdeskAgentId,
      request?.dateFrom,
      request?.dateTo,
      request?.group,
      eventKind,
      sourceFilter,
    ],
    queryFn: () => {
      if (!request) throw new Error("no request");
      const p = new URLSearchParams({
        metric: drillMetric,
        dateFrom: request.dateFrom,
        dateTo: request.dateTo,
      });
      if (request.group) p.set("group", request.group);
      if (request.freshdeskAgentId != null) p.set("freshdeskAgentId", String(request.freshdeskAgentId));
      if (eventKind) p.set("eventKind", eventKind);
      if (sourceFilter) p.set("sourceBucket", sourceFilter);
      return api<DrillPayload>(`/api/support-analytics/agent-activity/drill?${p.toString()}`);
    },
    enabled: request != null,
    staleTime: STALE.operational,
  });

  const grouped = useMemo(() => {
    const events = drill.data?.events ?? [];
    const byTicket = new Map<number, DrillPayload["events"]>();
    for (const e of events) {
      const list = byTicket.get(e.ticketFreshdeskId) ?? [];
      list.push(e);
      byTicket.set(e.ticketFreshdeskId, list);
    }
    return [...byTicket.entries()].sort((a, b) => {
      const ta = a[1][0]?.occurredAt ?? "";
      const tb = b[1][0]?.occurredAt ?? "";
      return tb.localeCompare(ta);
    });
  }, [drill.data?.events]);

  const sources = useMemo(() => {
    const s = new Set<string>();
    for (const e of drill.data?.events ?? []) s.add(e.sourceBucket);
    return [...s].sort();
  }, [drill.data?.events]);

  const agent = request?.agent;
  const team = request?.team;
  const todayIst = calendarDateIst(new Date());
  const headerTitle =
    agent && singleDay === todayIst
      ? `${agent.agentName} · Today's timeline`
      : agent
        ? agent.agentName
        : request
          ? `${request.agentName || (teamView ? "Team" : "All agents")} · ${request.metricLabel}`
          : "Activity";

  return (
    <Sheet open={request != null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-[720px]">
        <SheetHeader className="border-b border-border px-4 py-3 text-left">
          <SheetTitle className="text-base leading-snug">{headerTitle}</SheetTitle>
          {agent ? (
            <p className="text-xs text-muted-foreground">
              {agent.presenceStatusLabel || "Status unknown"}
              {" · "}
              Last active {lastActiveLabel(agent.lastActivityMinutesAgo)}
            </p>
          ) : drill.data ? (
            <p className="text-xs text-muted-foreground">
              {drill.data.eventCount} events across {drill.data.ticketCount} tickets
            </p>
          ) : null}
        </SheetHeader>

        {agent && team ? (
          <div className="flex flex-wrap gap-2 border-b border-border px-4 py-3">
            <SummaryTile label="Tickets" value={agent.uniqueTicketsTouched} team={fmtTeam(team.uniqueTicketsTouched)} />
            <SummaryTile label="Replies" value={agent.publicReplies} team={fmtTeam(team.publicReplies)} />
            <SummaryTile label="Notes" value={agent.privateNotes} team={fmtTeam(team.privateNotes)} />
            <SummaryTile label="Assigned" value={agent.assignedToday} team={fmtTeam(team.assignedToday)} />
            <SummaryTile label="Resolved" value={agent.resolvedToday} team={fmtTeam(team.resolvedToday)} />
            <SummaryTile label="Open" value={agent.openNow} team="—" />
            <SummaryTile
              label="Replies/hr"
              value={agent.repliesPerHourOnline ?? "—"}
              team={team.repliesPerHourOnline ?? "—"}
            />
          </div>
        ) : null}

        {agent && singleDay ? (
          <div className="border-b border-border px-4 py-3">
            {timeline.isLoading ? <LoadingBlock label="Loading timeline…" /> : null}
            {timeline.data ? <AgentDayTimeline data={timeline.data} dateIst={singleDay} /> : null}
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2 border-b border-border px-4 py-2">
          {EVENT_CHIPS.map((c) => (
            <button
              key={c.label}
              type="button"
              className={cn(
                "rounded-full border px-2 py-0.5 text-xs",
                eventKind === c.id ? "border-primary bg-primary/10" : "border-border",
              )}
              onClick={() => {
                setEventKind(c.id);
                setDrillMetric(c.metric);
              }}
            >
              {c.label}
            </button>
          ))}
          {sources.map((s) => (
            <button
              key={s}
              type="button"
              className={cn(
                "rounded-full border px-2 py-0.5 text-xs capitalize",
                sourceFilter === s ? "border-primary bg-primary/10" : "border-border",
              )}
              onClick={() => setSourceFilter(sourceFilter === s ? "" : s)}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {drill.isLoading ? <LoadingBlock label="Loading events…" /> : null}
          {grouped.length === 0 && !drill.isLoading ? (
            <p className="text-sm text-muted-foreground">No events for this selection.</p>
          ) : null}
          <ul className="space-y-4">
            {grouped.map(([ticketId, evs]) => {
              const head = evs[0]!;
              const display = head.displayId ?? ticketId;
              return (
                <li key={ticketId} className="rounded-lg border border-border">
                  <div className="border-b border-border bg-muted/30 px-3 py-2 text-sm">
                    <FreshdeskTicketLink ticketRef={display} className="font-medium text-primary hover:underline" />
                    {evs.length > 1 ? (
                      <span className="text-muted-foreground"> · {evs.length} events</span>
                    ) : null}
                  </div>
                  <ul className="divide-y divide-border text-sm">
                    {evs.map((e, i) => (
                      <li key={`${e.occurredAt}-${i}`} className="grid grid-cols-[5rem_1fr] gap-2 px-3 py-2">
                        <span className="text-xs text-muted-foreground">{formatIstTime(e.occurredAt)}</span>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{e.eventLabel}</span>
                            {teamView && e.agentName ? (
                              <span className="text-xs text-muted-foreground">{e.agentName}</span>
                            ) : null}
                            <span
                              className={cn(
                                "rounded px-1.5 py-0.5 text-[10px]",
                                SOURCE_CHIP[e.sourceBucket] || SOURCE_CHIP.other,
                              )}
                            >
                              {e.sourceLabel}
                            </span>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function fmtTeam(n: number) {
  return Number.isInteger(n) ? n : n.toFixed(1);
}