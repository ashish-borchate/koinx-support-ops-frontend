import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LoadingBlock, ErrorBlock } from "@/components/bits";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { calendarDateIst } from "@/lib/ist-date";
import { addDays } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { Bug, Clock } from "lucide-react";
import {
  AgentActivityDrillDrawer,
  type ActivityDrillMetric,
  type DrillOpenRequest,
} from "@/components/support-analytics/agent-activity-drill-drawer";
import type { PresenceTimelineSegment } from "@/components/support-analytics/presence-daily-types";
import { statusVisual } from "@/components/support-analytics/presence-attendance-shared";

type Breakdown = Record<string, number>;

type AgentRow = {
  agentFreshdeskId: number;
  agentName: string;
  assignedToday: number;
  openNow: number;
  publicReplies: number;
  privateNotes: number;
  resolvedToday: number;
  uniqueTicketsTouched: number;
  lastActivityMinutesAgo: number | null;
  lastActivityStaleWhileOnline: boolean;
  onlineMinutesInRange: number;
  repliesPerHourOnline: number | null;
  repliesPerHourOnlineVsTeam: "above" | "below" | "same" | null;
  touchesBySource: Breakdown;
  touchesByPriority: Breakdown;
};

type AgentActivityPayload = {
  dateFrom: string;
  dateTo: string;
  groupFilter: string;
  availableGroups: string[];
  goLiveAt: string | null;
  generatedAt: string;
  lastSuccessfulTicketSyncAt: string | null;
  teamAverages: {
    assignedToday: number;
    openNow: number;
    publicReplies: number;
    privateNotes: number;
    resolvedToday: number;
    uniqueTicketsTouched: number;
    repliesPerHourOnline: number | null;
    touchesBySource: Breakdown;
    touchesByPriority: Breakdown;
  };
  agents: AgentRow[];
};

type WebhookDebugPayload = {
  entries: Array<{
    id: string;
    receivedAt: string;
    queryEvent: string;
    inferredEvent: string;
    triggeredEvent: string;
    agentEmail: string;
    raw: unknown;
  }>;
};

type TimelinePayload = {
  agentName: string;
  repliesByHour: Array<{ hour: number; count: number }>;
  notesByHour: Array<{ hour: number; count: number }>;
  presenceTimeline: PresenceTimelineSegment[];
};

type DatePreset = "today" | "yesterday" | "last7";

const TOOLBAR_H = "h-9";
const NUM_W = "w-20 min-w-[5rem] max-w-[5rem]";
const SOURCE_W = "w-[200px] min-w-[200px]";
const PRI_W = "w-[140px] min-w-[140px]";
const ICON_W = "w-10 min-w-[2.5rem]";

const SOURCE_DOT: Record<string, string> = {
  email: "bg-blue-500",
  chat: "bg-emerald-500",
  phone: "bg-violet-500",
  other: "bg-gray-400",
};

const PRIORITY_DOT: Record<string, string> = {
  low: "bg-gray-400",
  medium: "bg-blue-500",
  high: "bg-amber-500",
  urgent: "bg-red-500",
  unknown: "bg-gray-300",
};

function presetToRange(preset: DatePreset): { from: string; to: string } {
  const today = calendarDateIst(new Date());
  if (preset === "today") return { from: today, to: today };
  if (preset === "yesterday") {
    const y = addDays(today, -1);
    return { from: y, to: y };
  }
  return { from: addDays(today, -6), to: today };
}

function formatGoLiveShort(iso: string | null): string {
  if (!iso) return "go-live date not set";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatUpdatedAgo(iso: string | null | undefined, fallbackIso?: string) {
  const t = iso ? new Date(iso).getTime() : fallbackIso ? new Date(fallbackIso).getTime() : 0;
  if (!t) return "Updated —";
  const min = Math.max(0, Math.round((Date.now() - t) / 60_000));
  if (min < 1) return "Updated just now";
  if (min < 60) return `Updated ${min}m ago`;
  const h = Math.floor(min / 60);
  return `Updated ${h}h ago`;
}

function agentHasActivity(a: AgentRow) {
  return (
    a.uniqueTicketsTouched > 0 ||
    a.publicReplies > 0 ||
    a.privateNotes > 0 ||
    a.assignedToday > 0 ||
    a.resolvedToday > 0
  );
}

function Dash() {
  return <span className="block w-full text-right text-muted-foreground tabular-nums">—</span>;
}

function CountBtn({
  value,
  onClick,
}: {
  value: number | null | undefined;
  onClick: () => void;
}) {
  const n = value ?? 0;
  if (n <= 0) return <Dash />;
  return (
    <button
      type="button"
      onClick={onClick}
      className="block w-full cursor-pointer text-right tabular-nums hover:underline"
    >
      {n}
    </button>
  );
}

function ChipRow({
  b,
  keys,
  dots,
  max = 2,
  onChip,
  metricPrefix,
}: {
  b: Breakdown;
  keys: string[];
  dots: Record<string, string>;
  max?: number;
  onChip: (metric: ActivityDrillMetric, label: string) => void;
  metricPrefix: "source" | "priority";
}) {
  const parts = keys.filter((k) => (b[k] ?? 0) > 0);
  if (!parts.length) return <span className="text-muted-foreground">—</span>;
  const show = parts.slice(0, max);
  const extra = parts.length - show.length;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {show.map((k) => (
        <button
          key={k}
          type="button"
          disabled={(b[k] ?? 0) <= 0}
          onClick={() => onChip(`${metricPrefix}_${k}` as ActivityDrillMetric, k)}
          className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-background px-1.5 py-0.5 text-[10px] capitalize hover:bg-muted/50 disabled:pointer-events-none"
        >
          <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dots[k] || dots.other)} />
          <span className="truncate">{k}</span>
          <span className="tabular-nums text-muted-foreground">{b[k]}</span>
        </button>
      ))}
      {extra > 0 ? <span className="text-[10px] text-muted-foreground">+{extra}</span> : null}
    </div>
  );
}

function lastActivityLabel(minutes: number | null) {
  if (minutes == null) return null;
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m > 0 ? `${m}m ` : ""}ago`.trim();
}

function RepliesPerHourCell({ a }: { a: AgentRow }) {
  if (a.repliesPerHourOnline == null || a.onlineMinutesInRange < 30) return <Dash />;
  const hours = Math.round((a.onlineMinutesInRange / 60) * 10) / 10;
  const showArrow =
    a.publicReplies > 0 &&
    a.onlineMinutesInRange >= 30 &&
    a.repliesPerHourOnlineVsTeam &&
    a.repliesPerHourOnlineVsTeam !== "same";
  const tip = `${a.publicReplies} replies over ${hours} h online`;
  return (
    <span className="block w-full text-right tabular-nums" title={tip}>
      {a.repliesPerHourOnline}
      {showArrow && a.repliesPerHourOnlineVsTeam === "above" ? (
        <span className="text-[10px] text-emerald-600"> ▲</span>
      ) : null}
      {showArrow && a.repliesPerHourOnlineVsTeam === "below" ? (
        <span className="text-[10px] text-muted-foreground"> ▼</span>
      ) : null}
    </span>
  );
}

function ActivityTimelineChart({ data }: { data: TimelinePayload }) {
  const hours = useMemo(() => Array.from({ length: 24 }, (_, i) => i), []);
  const replyMap = new Map(data.repliesByHour.map((r) => [r.hour, r.count]));
  const noteMap = new Map(data.notesByHour.map((n) => [n.hour, n.count]));
  return (
    <div className="space-y-3">
      <div className="flex h-8 overflow-hidden rounded-md border border-border">
        {data.presenceTimeline.map((seg, i) => {
          const vis = statusVisual(seg.displayStatus || seg.status);
          const start = new Date(seg.start);
          const end = seg.end ? new Date(seg.end) : new Date();
          const startH = Number(
            new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "numeric", hour12: false }).format(
              start,
            ),
          );
          const endH = Number(
            new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "numeric", hour12: false }).format(end),
          );
          const width = Math.max(2, ((endH - startH + 1) / 24) * 100);
          return (
            <div
              key={i}
              title={`${seg.displayStatus || seg.status} (${seg.durationMinutes}m)`}
              className={cn("h-full shrink-0", vis.bar)}
              style={{ width: `${width}%` }}
            />
          );
        })}
      </div>
      <div className="grid grid-cols-12 gap-1 text-[10px] text-muted-foreground">
        {hours.map((h) => {
          const r = replyMap.get(h) ?? 0;
          const n = noteMap.get(h) ?? 0;
          if (!r && !n) return <span key={h} />;
          return (
            <span key={h} className="text-center tabular-nums" title={`${h}:00 IST`}>
              {r ? `▲${r}` : ""}
              {n ? `●${n}` : ""}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function SupportAnalyticsAgentActivityPanel() {
  const { canMutate } = useAuth();
  const canDebug = canMutate("support_analytics.sync");
  const [preset, setPreset] = useState<DatePreset>("today");
  const [group, setGroup] = useState("");
  const [debugOpen, setDebugOpen] = useState(false);
  const [timelineAgentId, setTimelineAgentId] = useState<number | null>(null);
  const [drill, setDrill] = useState<DrillOpenRequest | null>(null);

  const range = useMemo(() => presetToRange(preset), [preset]);

  const report = useQuery({
    queryKey: ["support-analytics", "agent-activity", range.from, range.to, group],
    queryFn: () => {
      const p = new URLSearchParams({ dateFrom: range.from, dateTo: range.to });
      if (group) p.set("group", group);
      return api<AgentActivityPayload>(`/api/support-analytics/agent-activity?${p.toString()}`);
    },
    staleTime: STALE.operational,
  });

  const webhookDebug = useQuery({
    queryKey: ["support-analytics", "agent-activity-webhook-debug"],
    queryFn: () => api<WebhookDebugPayload>("/api/support-analytics/agent-activity/webhook-debug"),
    enabled: canDebug && debugOpen,
    staleTime: 10_000,
  });

  const timeline = useQuery({
    queryKey: ["support-analytics", "agent-activity-timeline", timelineAgentId, range.to],
    queryFn: () =>
      api<TimelinePayload>(
        `/api/support-analytics/agent-activity/${timelineAgentId}/timeline?dateIst=${encodeURIComponent(range.to)}`,
      ),
    enabled: timelineAgentId != null,
    staleTime: STALE.operational,
  });

  const openDrill = (
    metric: ActivityDrillMetric,
    metricLabel: string,
    freshdeskAgentId?: number | null,
    agentName?: string,
  ) => {
    setDrill({
      metric,
      metricLabel,
      freshdeskAgentId: freshdeskAgentId ?? null,
      agentName,
      dateFrom: range.from,
      dateTo: range.to,
      group,
    });
  };

  const rows = report.data?.agents ?? [];
  const team = report.data?.teamAverages;
  const sourceKeys = ["email", "chat", "phone", "other"];
  const priorityKeys = ["low", "medium", "high", "urgent"];

  const aboutText = report.data
    ? `Hub mirror, not an official Freshdesk report. Updated by ~15 min ticket sync + Freshdesk webhooks. Counts start from go-live ${formatGoLiveShort(report.data.goLiveAt)} IST.`
    : "";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold tracking-tight">Agent activity</h2>
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="rounded-full border border-border bg-muted/30 px-2.5 py-1 text-xs text-muted-foreground hover:bg-muted/60"
              >
                ⓘ About this data
              </button>
            </PopoverTrigger>
            <PopoverContent className="max-w-sm text-sm text-muted-foreground" align="start">
              {aboutText}
            </PopoverContent>
          </Popover>
        </div>
        {report.data ? (
          <span className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground">
            {formatUpdatedAgo(report.data.lastSuccessfulTicketSyncAt, report.data.generatedAt)}
          </span>
        ) : null}
      </div>

      <div className={cn("flex flex-wrap items-center gap-2", TOOLBAR_H)}>
        <div className={cn("flex shrink-0 rounded-md border border-border p-0.5 text-sm", TOOLBAR_H)}>
          {(
            [
              { id: "today" as const, label: "Today" },
              { id: "yesterday" as const, label: "Yesterday" },
              { id: "last7" as const, label: "Last 7 days" },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              className={cn(
                "rounded px-3 text-sm leading-none",
                preset === p.id ? "bg-primary text-primary-foreground" : "text-muted-foreground",
              )}
              onClick={() => setPreset(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
        <select
          className={cn(
            "min-w-[11rem] rounded-md border border-input bg-background px-3 text-sm",
            TOOLBAR_H,
            !group && "text-muted-foreground",
          )}
          value={group}
          onChange={(e) => setGroup(e.target.value)}
          aria-label="Filter by group"
        >
          <option value="">All groups</option>
          {(report.data?.availableGroups ?? []).map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
        <div className="flex-1" />
        {canDebug ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn("shrink-0", TOOLBAR_H, "w-9")}
            title="Webhook debug"
            onClick={() => setDebugOpen(true)}
          >
            <Bug className="h-4 w-4" />
          </Button>
        ) : null}
      </div>

      {report.isLoading ? <LoadingBlock label="Loading agent activity…" /> : null}
      {report.isError ? (
        <ErrorBlock message={report.error instanceof Error ? report.error.message : "Failed to load"} />
      ) : null}

      {report.data ? (
        <div className="overflow-hidden rounded-lg border border-border">
          <div className="max-h-[min(70vh,720px)] overflow-auto">
            <table className="w-full min-w-[1180px] table-fixed border-collapse text-xs">
              <colgroup>
                <col className="min-w-[200px]" />
                <col className={NUM_W} />
                <col className={NUM_W} />
                <col className={NUM_W} />
                <col className={NUM_W} />
                <col className={NUM_W} />
                <col className={NUM_W} />
                <col className={NUM_W} />
                <col className={NUM_W} />
                <col className={SOURCE_W} />
                <col className={PRI_W} />
                <col className={ICON_W} />
              </colgroup>
              <thead className="sticky top-0 z-10 border-b border-border bg-muted/80 text-[10px] uppercase tracking-wide text-muted-foreground backdrop-blur-sm">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Agent</th>
                  <th className="px-2 py-2 text-right font-medium">Tickets</th>
                  <th className="px-2 py-2 text-right font-medium">Replies</th>
                  <th className="px-2 py-2 text-right font-medium">Notes</th>
                  <th className="px-2 py-2 text-right font-medium">Assigned</th>
                  <th className="px-2 py-2 text-right font-medium">Resolved</th>
                  <th className="px-2 py-2 text-right font-medium">Open</th>
                  <th className="px-2 py-2 text-right font-medium">Replies/hr</th>
                  <th className="px-2 py-2 text-right font-medium">Last active</th>
                  <th className="px-2 py-2 text-left font-medium">Source</th>
                  <th className="px-2 py-2 text-left font-medium">Priority</th>
                  <th className="px-1 py-2" aria-label="Timeline" />
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const inactive = !agentHasActivity(a);
                  const lastLabel = lastActivityLabel(a.lastActivityMinutesAgo);
                  return (
                    <tr
                      key={a.agentFreshdeskId}
                      className={cn(
                        "border-b border-border/50 hover:bg-muted/20",
                        inactive && "opacity-60",
                      )}
                    >
                      <td className="truncate px-3 py-2 font-medium">{a.agentName}</td>
                      <td className="px-2 py-2">
                        <CountBtn
                          value={a.uniqueTicketsTouched}
                          onClick={() =>
                            openDrill("unique_tickets", "Tickets", a.agentFreshdeskId, a.agentName)
                          }
                        />
                      </td>
                      <td className="px-2 py-2">
                        <CountBtn
                          value={a.publicReplies}
                          onClick={() => openDrill("replies", "Replies", a.agentFreshdeskId, a.agentName)}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <CountBtn
                          value={a.privateNotes}
                          onClick={() => openDrill("notes", "Notes", a.agentFreshdeskId, a.agentName)}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <CountBtn
                          value={a.assignedToday}
                          onClick={() => openDrill("assigned", "Assigned", a.agentFreshdeskId, a.agentName)}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <CountBtn
                          value={a.resolvedToday}
                          onClick={() => openDrill("resolved", "Resolved", a.agentFreshdeskId, a.agentName)}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <CountBtn
                          value={a.openNow}
                          onClick={() => openDrill("open_now", "Open", a.agentFreshdeskId, a.agentName)}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <RepliesPerHourCell a={a} />
                      </td>
                      <td className="px-2 py-2 text-right">
                        {lastLabel == null ? (
                          <Dash />
                        ) : (
                          <span
                            className={cn(
                              "tabular-nums",
                              a.lastActivityStaleWhileOnline && "font-medium text-amber-600",
                            )}
                          >
                            {lastLabel}
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-2 text-left">
                        <ChipRow
                          b={a.touchesBySource}
                          keys={sourceKeys}
                          dots={SOURCE_DOT}
                          metricPrefix="source"
                          onChip={(m, l) => openDrill(m, l, a.agentFreshdeskId, a.agentName)}
                        />
                      </td>
                      <td className="px-2 py-2 text-left">
                        <ChipRow
                          b={a.touchesByPriority}
                          keys={priorityKeys}
                          dots={PRIORITY_DOT}
                          metricPrefix="priority"
                          onChip={(m, l) => openDrill(m, l, a.agentFreshdeskId, a.agentName)}
                        />
                      </td>
                      <td className="px-1 py-2 text-center">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 shrink-0"
                          title="Timeline"
                          onClick={() => setTimelineAgentId(a.agentFreshdeskId)}
                        >
                          <Clock className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {team ? (
                <tfoot className="sticky bottom-0 z-10 border-t border-border bg-muted/90 text-muted-foreground backdrop-blur-sm">
                  <tr>
                    <td className="px-3 py-2 font-medium">Team average</td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {team.uniqueTicketsTouched > 0 ? (
                        <button
                          type="button"
                          className="hover:underline"
                          onClick={() => openDrill("unique_tickets", "Tickets", null, "Team")}
                        >
                          {team.uniqueTicketsTouched}
                        </button>
                      ) : (
                        <Dash />
                      )}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {team.publicReplies > 0 ? team.publicReplies : <Dash />}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {team.privateNotes > 0 ? team.privateNotes : <Dash />}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {team.assignedToday > 0 ? team.assignedToday : <Dash />}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {team.resolvedToday > 0 ? team.resolvedToday : <Dash />}
                    </td>
                    <td className="px-2 py-2">
                      <Dash />
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {team.repliesPerHourOnline ?? <Dash />}
                    </td>
                    <td className="px-2 py-2">
                      <Dash />
                    </td>
                    <td className="px-2 py-2">
                      <ChipRow
                        b={team.touchesBySource}
                        keys={sourceKeys}
                        dots={SOURCE_DOT}
                        metricPrefix="source"
                        onChip={(m, l) => openDrill(m, l, null, "Team")}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <ChipRow
                        b={team.touchesByPriority}
                        keys={priorityKeys}
                        dots={PRIORITY_DOT}
                        metricPrefix="priority"
                        onChip={(m, l) => openDrill(m, l, null, "Team")}
                      />
                    </td>
                    <td className="px-1 py-2" />
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
        </div>
      ) : null}

      <AgentActivityDrillDrawer
        request={drill}
        onClose={() => setDrill(null)}
        teamView={drill?.freshdeskAgentId == null}
      />

      <Dialog open={debugOpen} onOpenChange={setDebugOpen}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Webhook debug (last 20)</DialogTitle>
          </DialogHeader>
          {webhookDebug.isLoading ? <LoadingBlock label="Loading…" /> : null}
          <ul className="space-y-3">
            {(webhookDebug.data?.entries ?? []).map((e) => (
              <li key={e.id} className="rounded border border-border p-2 text-xs">
                <div className="flex flex-wrap gap-2 text-muted-foreground">
                  <span>{new Date(e.receivedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span>
                  <span>q:{e.queryEvent || "—"}</span>
                  <span>→ {e.inferredEvent || "—"}</span>
                  <span>{e.agentEmail || "no email"}</span>
                </div>
                <pre className="mt-1 max-h-36 overflow-auto whitespace-pre-wrap break-all rounded bg-muted/40 p-2 text-[10px]">
                  {JSON.stringify(e.raw, null, 2)}
                </pre>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>

      <Dialog open={timelineAgentId != null} onOpenChange={(o) => !o && setTimelineAgentId(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {timeline.data?.agentName ?? "Agent"} · {range.to} · Timeline
            </DialogTitle>
          </DialogHeader>
          {timeline.isLoading ? <LoadingBlock label="Loading timeline…" /> : null}
          {timeline.data ? <ActivityTimelineChart data={timeline.data} /> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}