import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { LoadingBlock } from "@/components/bits";
import { api } from "@/lib/api";
import { FreshdeskTicketLink } from "@/lib/freshdesk-ticket";
import { cn } from "@/lib/utils";
import { STALE } from "@/lib/query-client";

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

export type DrillOpenRequest = {
  metric: ActivityDrillMetric;
  freshdeskAgentId?: number | null;
  agentName?: string;
  metricLabel: string;
  dateFrom: string;
  dateTo: string;
  group: string;
};

type DrillPayload = {
  metric: string;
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
    agentFreshdeskId: number | null;
    agentName: string;
  }>;
  eventCount: number;
  ticketCount: number;
  agentName: string;
  dateFrom: string;
  dateTo: string;
};

function formatIstTime(iso: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

function formatRangeLabel(from: string, to: string) {
  const fmt = (d: string) =>
    new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(
      new Date(`${d}T12:00:00+05:30`),
    );
  return from === to ? fmt(from) : `${fmt(from)} – ${fmt(to)}`;
}

const SOURCE_CHIP: Record<string, string> = {
  email: "bg-sky-500/15 text-sky-800",
  chat: "bg-violet-500/15 text-violet-800",
  phone: "bg-emerald-500/15 text-emerald-800",
  other: "bg-muted text-muted-foreground",
};

export function AgentActivityDrillDrawer({
  request,
  onClose,
  teamView,
}: {
  request: DrillOpenRequest | null;
  onClose: () => void;
  teamView?: boolean;
}) {
  const [eventFilter, setEventFilter] = useState<string>("");
  const [sourceFilter, setSourceFilter] = useState<string>("");

  const drill = useQuery({
    queryKey: [
      "support-analytics",
      "agent-activity-drill",
      request?.metric,
      request?.freshdeskAgentId,
      request?.dateFrom,
      request?.dateTo,
      request?.group,
      eventFilter,
      sourceFilter,
    ],
    queryFn: () => {
      if (!request) throw new Error("no request");
      const p = new URLSearchParams({
        metric: request.metric,
        dateFrom: request.dateFrom,
        dateTo: request.dateTo,
      });
      if (request.group) p.set("group", request.group);
      if (request.freshdeskAgentId != null) p.set("freshdeskAgentId", String(request.freshdeskAgentId));
      if (eventFilter) p.set("eventKind", eventFilter);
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

  const eventKinds = useMemo(() => {
    const s = new Set<string>();
    for (const e of drill.data?.events ?? []) s.add(e.eventKind);
    return [...s].sort();
  }, [drill.data?.events]);

  const sources = useMemo(() => {
    const s = new Set<string>();
    for (const e of drill.data?.events ?? []) s.add(e.sourceBucket);
    return [...s].sort();
  }, [drill.data?.events]);

  const title = request
    ? `${request.agentName || (teamView ? "Team" : "All agents")} · ${request.metricLabel} · ${formatRangeLabel(request.dateFrom, request.dateTo)}`
    : "Activity";

  const subtitle = drill.data
    ? `${drill.data.eventCount} event${drill.data.eventCount === 1 ? "" : "s"} across ${drill.data.ticketCount} ticket${drill.data.ticketCount === 1 ? "" : "s"}`
    : "";

  return (
    <Sheet open={request != null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-[640px]">
        <SheetHeader className="border-b border-border px-4 py-3 text-left">
          <SheetTitle className="text-base leading-snug">{title}</SheetTitle>
          {subtitle ? <p className="text-xs text-muted-foreground">{subtitle}</p> : null}
        </SheetHeader>
        <div className="flex flex-wrap gap-2 border-b border-border px-4 py-2">
          <span className="text-xs text-muted-foreground self-center">Filter</span>
          <button
            type="button"
            className={cn(
              "rounded-full border px-2 py-0.5 text-xs",
              !eventFilter ? "border-primary bg-primary/10" : "border-border",
            )}
            onClick={() => setEventFilter("")}
          >
            All events
          </button>
          {eventKinds.map((k) => (
            <button
              key={k}
              type="button"
              className={cn(
                "rounded-full border px-2 py-0.5 text-xs capitalize",
                eventFilter === k ? "border-primary bg-primary/10" : "border-border",
              )}
              onClick={() => setEventFilter(k)}
            >
              {k.replace(/_/g, " ")}
            </button>
          ))}
          {sources.map((s) => (
            <button
              key={s}
              type="button"
              className={cn(
                "rounded-full border px-2 py-0.5 text-xs",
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
                    {head.subject ? (
                      <p className="mt-0.5 truncate text-xs text-muted-foreground" title={head.subject}>
                        {head.subject}
                      </p>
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
                                "rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wide",
                                SOURCE_CHIP[e.sourceBucket] || SOURCE_CHIP.other,
                              )}
                            >
                              {e.sourceLabel || e.sourceBucket}
                            </span>
                            {e.priorityLabel && e.priorityLabel !== "—" ? (
                              <span className="rounded border border-border px-1.5 py-0.5 text-[10px]">
                                {e.priorityLabel}
                              </span>
                            ) : null}
                            <span className="text-xs text-muted-foreground">· {e.statusLabel}</span>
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