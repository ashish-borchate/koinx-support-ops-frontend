import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SectionHeader, LoadingBlock, ErrorBlock } from "@/components/bits";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { calendarDateIst } from "@/lib/ist-date";
import { addDays } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import {
  AgentActivityDrillDrawer,
  type ActivityDrillMetric,
  type DrillOpenRequest,
} from "@/components/support-analytics/agent-activity-drill-drawer";
import type { PresenceTimelineSegment } from "@/components/support-analytics/presence-daily-types";
import { statusVisual } from "@/components/support-analytics/presence-attendance-shared";

type Breakdown = Record<string, number>;

type AgentActivityPayload = {
  dateFrom: string;
  dateTo: string;
  groupFilter: string;
  availableGroups: string[];
  goLiveAt: string | null;
  disclaimer: string;
  teamAverages: {
    assignedToday: number;
    openNow: number;
    publicReplies: number;
    privateNotes: number;
    resolvedToday: number;
    reassignedAway: number;
    uniqueTicketsTouched: number;
    repliesPerHourOnline: number | null;
    touchesBySource: Breakdown;
    touchesByPriority: Breakdown;
  };
  agents: Array<{
    agentFreshdeskId: number;
    agentName: string;
    assignedToday: number;
    openNow: number;
    publicReplies: number;
    privateNotes: number;
    resolvedToday: number;
    reassignedAway: number;
    uniqueTicketsTouched: number;
    lastActivityMinutesAgo: number | null;
    lastActivityStaleWhileOnline: boolean;
    repliesPerHourOnline: number | null;
    repliesPerHourOnlineVsTeam: "above" | "below" | "same" | null;
    touchesBySource: Breakdown;
    touchesByPriority: Breakdown;
  }>;
};

type WebhookDebugPayload = {
  entries: Array<{
    id: string;
    receivedAt: string;
    queryEvent: string;
    inferredEvent: string;
    triggeredEvent: string;
    agentEmail: string;
    parseOk: boolean;
    raw: unknown;
  }>;
};

type TimelinePayload = {
  agentName: string;
  dateIst: string;
  repliesByHour: Array<{ hour: number; count: number }>;
  notesByHour: Array<{ hour: number; count: number }>;
  presenceTimeline: PresenceTimelineSegment[];
};

type DatePreset = "today" | "yesterday" | "last7";

function presetToRange(preset: DatePreset): { from: string; to: string } {
  const today = calendarDateIst(new Date());
  if (preset === "today") return { from: today, to: today };
  if (preset === "yesterday") {
    const y = addDays(today, -1);
    return { from: y, to: y };
  }
  return { from: addDays(today, -6), to: today };
}

function formatGoLive(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function CountBtn({
  value,
  onClick,
  className,
  warn,
}: {
  value: number | null | undefined;
  onClick: () => void;
  className?: string;
  warn?: boolean;
}) {
  const n = value ?? 0;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "w-full cursor-pointer tabular-nums hover:underline text-right",
        warn && "text-amber-600",
        className,
      )}
    >
      {value == null ? "—" : n}
    </button>
  );
}

function breakdownChips(
  b: Breakdown,
  keys: string[],
  onChip: (metric: ActivityDrillMetric, label: string) => void,
  metricPrefix: "source" | "priority",
) {
  const parts = keys.filter((k) => (b[k] ?? 0) > 0);
  if (!parts.length) return <span className="text-muted-foreground text-xs">—</span>;
  return (
    <div className="flex flex-wrap gap-1 justify-end">
      {parts.map((k) => (
        <button
          key={k}
          type="button"
          onClick={() =>
            onChip(`${metricPrefix}_${k}` as ActivityDrillMetric, `${k} ${metricPrefix}`)
          }
          className="rounded border border-border px-1.5 py-0.5 text-[10px] tabular-nums hover:bg-muted/60 capitalize"
        >
          {k}: {b[k]}
        </button>
      ))}
    </div>
  );
}

function lastActivityLabel(minutes: number | null, stale: boolean) {
  if (minutes == null) return "—";
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return stale ? `${h}h ${m}m ago` : `${h}h ${m}m ago`;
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
      <p className="text-xs text-muted-foreground">▲ public reply · ● private note (by hour IST)</p>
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
  const priorityKeys = ["low", "medium", "high", "urgent", "unknown"];

  return (
    <div className="space-y-4">
      <SectionHeader title="Agent activity" description="Touches and workload for the selected IST range (from go-live)." />
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex rounded-md border border-border p-0.5 text-sm">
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
                "rounded px-3 py-1.5",
                preset === p.id ? "bg-primary text-primary-foreground" : "text-muted-foreground",
              )}
              onClick={() => setPreset(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
        <label className="flex min-w-[12rem] flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Group</span>
          <select
            className="rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={group}
            onChange={(e) => setGroup(e.target.value)}
          >
            <option value="">All groups</option>
            {(report.data?.availableGroups ?? []).map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>
        {canDebug ? (
          <Button type="button" variant="outline" size="sm" onClick={() => setDebugOpen(true)}>
            Webhook debug
          </Button>
        ) : null}
      </div>

      {report.isLoading ? <LoadingBlock label="Loading agent activity…" /> : null}
      {report.isError ? (
        <ErrorBlock message={report.error instanceof Error ? report.error.message : "Failed to load"} />
      ) : null}

      {report.data ? (
        <>
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 px-4 py-3 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Hub mirror, not an official Freshdesk report</p>
            <p className="mt-1">{report.data.disclaimer}</p>
            <p className="mt-2 text-xs">
              Counts from go-live {formatGoLive(report.data.goLiveAt)} (IST) through this range only.
            </p>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[1280px] text-left text-sm table-fixed">
              <colgroup>
                <col className="w-[11rem]" />
                <col className="w-[4.5rem]" />
                <col className="w-[4.5rem]" />
                <col className="w-[4.5rem]" />
                <col className="w-[4.5rem]" />
                <col className="w-[4.5rem]" />
                <col className="w-[5rem]" />
                <col className="w-[6.5rem]" />
                <col className="w-[5.5rem]" />
                <col className="w-[10rem]" />
                <col className="w-[10rem]" />
                <col className="w-[4.5rem]" />
                <col className="w-[5rem]" />
              </colgroup>
              <thead className="border-b border-border bg-muted/40 text-[10px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-2 py-2 font-medium">Agent</th>
                  <th className="px-2 py-2 font-medium text-right">Assigned</th>
                  <th className="px-2 py-2 font-medium text-right">Replies</th>
                  <th className="px-2 py-2 font-medium text-right">Notes</th>
                  <th className="px-2 py-2 font-medium text-right">Resolved</th>
                  <th className="px-2 py-2 font-medium text-right">Tickets</th>
                  <th className="px-2 py-2 font-medium text-right">Open</th>
                  <th className="px-2 py-2 font-medium text-right">Last</th>
                  <th className="px-2 py-2 font-medium text-right">Reply/h</th>
                  <th className="px-2 py-2 font-medium text-right">Source</th>
                  <th className="px-2 py-2 font-medium text-right">Priority</th>
                  <th className="px-2 py-2 font-medium text-right"> </th>
                </tr>
              </thead>
              <tbody>
                {team ? (
                  <tr className="border-b border-border bg-muted/20 text-xs font-medium">
                    <td className="px-2 py-2">Team avg</td>
                    <td className="px-2 py-2">
                      <CountBtn
                        value={team.assignedToday}
                        onClick={() => openDrill("assigned", "Assigned", null, "Team")}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <CountBtn
                        value={team.publicReplies}
                        onClick={() => openDrill("replies", "Replies", null, "Team")}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <CountBtn value={team.privateNotes} onClick={() => openDrill("notes", "Notes", null, "Team")} />
                    </td>
                    <td className="px-2 py-2">
                      <CountBtn
                        value={team.resolvedToday}
                        onClick={() => openDrill("resolved", "Resolved", null, "Team")}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <CountBtn
                        value={team.uniqueTicketsTouched}
                        onClick={() => openDrill("unique_tickets", "Unique tickets", null, "Team")}
                      />
                    </td>
                    <td className="px-2 py-2 text-right text-muted-foreground">—</td>
                    <td className="px-2 py-2 text-right">—</td>
                    <td className="px-2 py-2 text-right tabular-nums">{team.repliesPerHourOnline ?? "—"}</td>
                    <td className="px-2 py-2">
                      {breakdownChips(team.touchesBySource, sourceKeys, (m, l) => openDrill(m, l, null, "Team"), "source")}
                    </td>
                    <td className="px-2 py-2">
                      {breakdownChips(
                        team.touchesByPriority,
                        priorityKeys,
                        (m, l) => openDrill(m, l, null, "Team"),
                        "priority",
                      )}
                    </td>
                    <td className="px-2 py-2" />
                  </tr>
                ) : null}
                {rows.map((a) => (
                  <tr key={a.agentFreshdeskId} className="border-b border-border/60 text-xs hover:bg-muted/10">
                    <td className="px-2 py-2 truncate font-medium">{a.agentName}</td>
                    <td className="px-2 py-2">
                      <CountBtn
                        value={a.assignedToday}
                        onClick={() => openDrill("assigned", "Assigned", a.agentFreshdeskId, a.agentName)}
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
                        value={a.resolvedToday}
                        onClick={() => openDrill("resolved", "Resolved", a.agentFreshdeskId, a.agentName)}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <CountBtn
                        value={a.uniqueTicketsTouched}
                        onClick={() =>
                          openDrill("unique_tickets", "Unique tickets", a.agentFreshdeskId, a.agentName)
                        }
                      />
                    </td>
                    <td className="px-2 py-2">
                      <CountBtn
                        value={a.openNow}
                        onClick={() => openDrill("open_now", "Open", a.agentFreshdeskId, a.agentName)}
                      />
                    </td>
                    <td className="px-2 py-2 text-right">
                      <span
                        className={cn(
                          "tabular-nums",
                          a.lastActivityStaleWhileOnline && "font-medium text-amber-600",
                        )}
                      >
                        {lastActivityLabel(a.lastActivityMinutesAgo, a.lastActivityStaleWhileOnline)}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {a.repliesPerHourOnline ?? "—"}
                      {a.repliesPerHourOnlineVsTeam === "above" ? " ▲" : null}
                      {a.repliesPerHourOnlineVsTeam === "below" ? " ▼" : null}
                    </td>
                    <td className="px-2 py-2">
                      {breakdownChips(
                        a.touchesBySource,
                        sourceKeys,
                        (m, l) => openDrill(m, l, a.agentFreshdeskId, a.agentName),
                        "source",
                      )}
                    </td>
                    <td className="px-2 py-2">
                      {breakdownChips(
                        a.touchesByPriority,
                        priorityKeys,
                        (m, l) => openDrill(m, l, a.agentFreshdeskId, a.agentName),
                        "priority",
                      )}
                    </td>
                    <td className="px-2 py-2 text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => setTimelineAgentId(a.agentFreshdeskId)}
                      >
                        Timeline
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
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
                  <span>tr:{e.triggeredEvent || "—"}</span>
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