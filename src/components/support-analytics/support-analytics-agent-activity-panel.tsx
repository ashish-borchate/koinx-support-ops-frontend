import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SectionHeader, LoadingBlock, ErrorBlock } from "@/components/bits";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { calendarDateIst } from "@/lib/ist-date";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
type AgentActivityPayload = {
  dateFrom: string;
  dateTo: string;
  todayIst: string;
  goLiveAt: string | null;
  lastSuccessfulTicketSyncAt: string | null;
  disclaimer: string;
  teamAverages: {
    assignedToday: number;
    openNow: number;
    publicReplies: number;
    privateNotes: number;
    resolvedToday: number;
    reassignedAway: number;
  };
  agents: Array<{
    agentFreshdeskId: number;
    agentName: string;
    hubAgentId: string | null;
    assignedToday: number;
    openNow: number;
    pendingNow: number;
    publicReplies: number;
    privateNotes: number;
    resolvedToday: number;
    reassignedAway: number;
    frtAvgMinutes: number | null;
    frtMedianMinutes: number | null;
  }>;
};

type TimelinePayload = {
  agentFreshdeskId: number;
  agentName: string;
  dateIst: string;
  repliesByHour: Array<{ hour: number; count: number }>;
  presenceTimeline: unknown[];
};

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

function numCell(v: number | null | undefined, bold?: boolean) {
  const text = v == null ? "—" : String(v);
  return (
    <span className={cn("tabular-nums", bold && "font-medium text-foreground")}>{text}</span>
  );
}

export function SupportAnalyticsAgentActivityPanel() {
  const today = calendarDateIst(new Date());
  const [dateIst, setDateIst] = useState(today);
  const [drawerAgentId, setDrawerAgentId] = useState<number | null>(null);

  const report = useQuery({
    queryKey: ["support-analytics", "agent-activity", dateIst],
    queryFn: () =>
      api<AgentActivityPayload>(
        `/api/support-analytics/agent-activity?dateFrom=${encodeURIComponent(dateIst)}&dateTo=${encodeURIComponent(dateIst)}`,
      ),
    staleTime: STALE.operational,
  });

  const timeline = useQuery({
    queryKey: ["support-analytics", "agent-activity-timeline", drawerAgentId, dateIst],
    queryFn: () =>
      api<TimelinePayload>(
        `/api/support-analytics/agent-activity/${drawerAgentId}/timeline?dateIst=${encodeURIComponent(dateIst)}`,
      ),
    enabled: drawerAgentId != null,
    staleTime: STALE.operational,
  });

  const rows = useMemo(() => report.data?.agents ?? [], [report.data]);
  const team = report.data?.teamAverages;

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Agent activity"
        description="Per-agent workload and touch counts for the selected IST day."
      />
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Date (IST)</span>
          <input
            type="date"
            className="rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={dateIst}
            onChange={(e) => setDateIst(e.target.value || today)}
          />
        </label>
        <Button type="button" variant="outline" size="sm" onClick={() => setDateIst(today)}>
          Today
        </Button>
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
              Counts include events from go-live:{" "}
              <span className="font-medium text-foreground">{formatGoLive(report.data.goLiveAt)}</span>
              {" "}
              (IST). Earlier history is not backfilled.
            </p>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Agent</th>
                  <th className="px-3 py-2 font-medium text-right">Assigned</th>
                  <th className="px-3 py-2 font-medium text-right">Open now</th>
                  <th className="px-3 py-2 font-medium text-right">Pending</th>
                  <th className="px-3 py-2 font-medium text-right">Replies</th>
                  <th className="px-3 py-2 font-medium text-right">Notes</th>
                  <th className="px-3 py-2 font-medium text-right">Resolved</th>
                  <th className="px-3 py-2 font-medium text-right">Unassigned</th>
                  <th className="px-3 py-2 font-medium text-right">FRT avg (m)</th>
                  <th className="px-3 py-2 font-medium w-24" />
                </tr>
              </thead>
              <tbody>
                {team ? (
                  <tr className="border-b border-border bg-muted/20 font-medium">
                    <td className="px-3 py-2">Team avg</td>
                    <td className="px-3 py-2 text-right">{numCell(team.assignedToday)}</td>
                    <td className="px-3 py-2 text-right">{numCell(team.openNow)}</td>
                    <td className="px-3 py-2 text-right">—</td>
                    <td className="px-3 py-2 text-right">{numCell(team.publicReplies)}</td>
                    <td className="px-3 py-2 text-right">{numCell(team.privateNotes)}</td>
                    <td className="px-3 py-2 text-right">{numCell(team.resolvedToday)}</td>
                    <td className="px-3 py-2 text-right">{numCell(team.reassignedAway)}</td>
                    <td className="px-3 py-2 text-right">—</td>
                    <td className="px-3 py-2" />
                  </tr>
                ) : null}
                {rows.map((a) => (
                  <tr key={a.agentFreshdeskId} className="border-b border-border/60 hover:bg-muted/10">
                    <td className="px-3 py-2">{a.agentName}</td>
                    <td className="px-3 py-2 text-right">{numCell(a.assignedToday)}</td>
                    <td className="px-3 py-2 text-right">{numCell(a.openNow)}</td>
                    <td className="px-3 py-2 text-right">{numCell(a.pendingNow)}</td>
                    <td className="px-3 py-2 text-right">{numCell(a.publicReplies)}</td>
                    <td className="px-3 py-2 text-right">{numCell(a.privateNotes)}</td>
                    <td className="px-3 py-2 text-right">{numCell(a.resolvedToday)}</td>
                    <td className="px-3 py-2 text-right">{numCell(a.reassignedAway)}</td>
                    <td className="px-3 py-2 text-right">{numCell(a.frtAvgMinutes)}</td>
                    <td className="px-3 py-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setDrawerAgentId(a.agentFreshdeskId)}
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

      <Dialog open={drawerAgentId != null} onOpenChange={(o) => !o && setDrawerAgentId(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {timeline.data?.agentName ?? "Agent"} · {dateIst}
            </DialogTitle>
          </DialogHeader>
          {timeline.isLoading ? <LoadingBlock label="Loading timeline…" /> : null}
          {timeline.data ? (
            <div className="space-y-4 text-sm">
              <div>
                <p className="mb-2 font-medium">Public replies by hour (IST)</p>
                {timeline.data.repliesByHour.length === 0 ? (
                  <p className="text-muted-foreground">No replies recorded for this day.</p>
                ) : (
                  <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                    {timeline.data.repliesByHour.map((h) => (
                      <li key={h.hour} className="rounded border border-border px-2 py-1 tabular-nums">
                        {String(h.hour).padStart(2, "0")}:00 — {h.count}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {Array.isArray(timeline.data.presenceTimeline) && timeline.data.presenceTimeline.length > 0 ? (
                <p className="text-xs text-muted-foreground">
                  Presence segments for this day are available on Agent Workload → presence detail.
                </p>
              ) : null}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}