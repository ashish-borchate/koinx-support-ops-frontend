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
import { Bug, PanelRightOpen } from "lucide-react";
import {
  AgentActivityDrillDrawer,
  type ActivityDrillMetric,
  type DrillOpenRequest,
} from "@/components/support-analytics/agent-activity-drill-drawer";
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
  presenceStatusLabel?: string | null;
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

type DatePreset = "today" | "yesterday" | "week" | "month" | "custom";

const TOOLBAR_H = "h-9";
const TABLE_CELL = "px-4";
const TABLE_ROW = "h-16";

function mondayOfWeekIst(today: string) {
  const d = new Date(`${today}T12:00:00+05:30`);
  const day = d.getDay();
  const diff = (day + 6) % 7;
  return addDays(today, -diff);
}

function presetToRange(preset: DatePreset, customFrom: string, customTo: string): { from: string; to: string } {
  const today = calendarDateIst(new Date());
  if (preset === "today") return { from: today, to: today };
  if (preset === "yesterday") {
    const y = addDays(today, -1);
    return { from: y, to: y };
  }
  if (preset === "week") return { from: mondayOfWeekIst(today), to: today };
  if (preset === "month") {
    const [y, m] = today.split("-");
    return { from: `${y}-${m}-01`, to: today };
  }
  if (customFrom && customTo) return { from: customFrom, to: customTo };
  return { from: today, to: today };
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
  return <span className="block w-full text-right text-base text-muted-foreground tabular-nums">—</span>;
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
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="block w-full cursor-pointer text-right text-base tabular-nums hover:underline"
    >
      {n}
    </button>
  );
}

function lastActivityLabel(minutes: number | null) {
  if (minutes == null) return null;
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (m > 0) return `${h}h ${m}m ago`;
  return `${h}h ago`;
}

export function SupportAnalyticsAgentActivityPanel() {
  const { canMutate } = useAuth();
  const canDebug = canMutate("support_analytics.sync");
  const [preset, setPreset] = useState<DatePreset>("today");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [group, setGroup] = useState("");
  const [debugOpen, setDebugOpen] = useState(false);
  const [drill, setDrill] = useState<DrillOpenRequest | null>(null);

  const range = useMemo(() => presetToRange(preset, customFrom, customTo), [preset, customFrom, customTo]);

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

  const openDrill = (
    metric: ActivityDrillMetric,
    metricLabel: string,
    agent?: AgentRow,
  ) => {
    const team = report.data?.teamAverages;
    setDrill({
      metric,
      metricLabel,
      freshdeskAgentId: agent?.agentFreshdeskId ?? null,
      agentName: agent?.agentName,
      dateFrom: range.from,
      dateTo: range.to,
      group,
      agent: agent
        ? {
            agentFreshdeskId: agent.agentFreshdeskId,
            agentName: agent.agentName,
            presenceStatusLabel: agent.presenceStatusLabel,
            uniqueTicketsTouched: agent.uniqueTicketsTouched,
            publicReplies: agent.publicReplies,
            privateNotes: agent.privateNotes,
            assignedToday: agent.assignedToday,
            resolvedToday: agent.resolvedToday,
            openNow: agent.openNow,
            repliesPerHourOnline: agent.repliesPerHourOnline,
            lastActivityMinutesAgo: agent.lastActivityMinutesAgo,
          }
        : undefined,
      team: team
        ? {
            uniqueTicketsTouched: team.uniqueTicketsTouched,
            publicReplies: team.publicReplies,
            privateNotes: team.privateNotes,
            assignedToday: team.assignedToday,
            resolvedToday: team.resolvedToday,
            repliesPerHourOnline: team.repliesPerHourOnline,
          }
        : undefined,
    });
  };

  const rows = report.data?.agents ?? [];
  const team = report.data?.teamAverages;

  const aboutText = report.data
    ? `Hub mirror, not an official Freshdesk report. Updated by ~15 min ticket sync + Freshdesk webhooks. Agent activity counts start 15 Dec 2025, 5:02 pm IST (go-live ${formatGoLiveShort(report.data.goLiveAt)}).`
    : "";

  return (
    <div className="space-y-3">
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

      <div className={cn("flex flex-wrap items-center gap-2", TOOLBAR_H)}>
        <div className={cn("flex shrink-0 rounded-md border border-border p-0.5 text-sm", TOOLBAR_H)}>
          {(
            [
              { id: "today" as const, label: "Today" },
              { id: "yesterday" as const, label: "Yesterday" },
              { id: "week" as const, label: "This week" },
              { id: "month" as const, label: "This month" },
              { id: "custom" as const, label: "Custom" },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              className={cn(
                "rounded px-2.5 text-sm leading-none",
                preset === p.id ? "bg-primary text-primary-foreground" : "text-muted-foreground",
              )}
              onClick={() => setPreset(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
        {preset === "custom" ? (
          <div className={cn("flex items-center gap-1", TOOLBAR_H)}>
            <input
              type="date"
              className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
            />
            <span className="text-muted-foreground">–</span>
            <input
              type="date"
              className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
            />
          </div>
        ) : null}
        <select
          className={cn(
            "w-[200px] shrink-0 rounded-md border border-input bg-background px-3 text-sm",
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
            aria-label="Webhook debug"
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
            <table className="w-full table-fixed border-collapse text-[15px]">
              <colgroup>
                <col className="w-[28%]" />
                <col className="w-[9%]" />
                <col className="w-[9%]" />
                <col className="w-[9%]" />
                <col className="w-[9%]" />
                <col className="w-[9%]" />
                <col className="w-[9%]" />
                <col className="w-[14%]" />
                <col className="w-[4%]" />
              </colgroup>
              <thead className="sticky top-0 z-10 border-b border-border bg-muted/80 text-xs uppercase tracking-wide text-muted-foreground backdrop-blur-sm">
                <tr className={TABLE_ROW}>
                  <th className={cn(TABLE_CELL, "text-left font-medium")}>Agent</th>
                  <th className={cn(TABLE_CELL, "text-right font-medium")}>Tickets</th>
                  <th className={cn(TABLE_CELL, "text-right font-medium")}>Replies</th>
                  <th className={cn(TABLE_CELL, "text-right font-medium")}>Notes</th>
                  <th className={cn(TABLE_CELL, "text-right font-medium")}>Assigned</th>
                  <th className={cn(TABLE_CELL, "text-right font-medium")}>Resolved</th>
                  <th className={cn(TABLE_CELL, "text-right font-medium")}>Open</th>
                  <th className={cn(TABLE_CELL, "text-right font-medium")}>Last active</th>
                  <th className={cn(TABLE_CELL, "sr-only")}>Open drawer</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const inactive = !agentHasActivity(a);
                  const lastLabel = lastActivityLabel(a.lastActivityMinutesAgo);
                  return (
                    <tr
                      key={a.agentFreshdeskId}
                      className={cn("cursor-pointer border-b border-border/50 hover:bg-muted/20", TABLE_ROW)}
                      onClick={() => openDrill("touches_all", "Activity", a)}
                    >
                      <td className={cn(TABLE_CELL, "font-medium")}>
                        <span className={cn(inactive && "text-muted-foreground")}>{a.agentName}</span>
                      </td>
                      <td className={cn(TABLE_CELL, "text-base")}>
                        <CountBtn
                          value={a.uniqueTicketsTouched}
                          onClick={() => openDrill("unique_tickets", "Tickets", a)}
                        />
                      </td>
                      <td className={cn(TABLE_CELL, "text-base")}>
                        <CountBtn
                          value={a.publicReplies}
                          onClick={() => openDrill("replies", "Replies", a)}
                        />
                      </td>
                      <td className={cn(TABLE_CELL, "text-base")}>
                        <CountBtn
                          value={a.privateNotes}
                          onClick={() => openDrill("notes", "Notes", a)}
                        />
                      </td>
                      <td className={cn(TABLE_CELL, "text-base")}>
                        <CountBtn
                          value={a.assignedToday}
                          onClick={() => openDrill("assigned", "Assigned", a)}
                        />
                      </td>
                      <td className={cn(TABLE_CELL, "text-base")}>
                        <CountBtn
                          value={a.resolvedToday}
                          onClick={() => openDrill("resolved", "Resolved", a)}
                        />
                      </td>
                      <td className={cn(TABLE_CELL, "text-base")}>
                        <CountBtn
                          value={a.openNow}
                          onClick={() => openDrill("open_now", "Open", a)}
                        />
                      </td>
                      <td className={cn(TABLE_CELL, "text-right")}>
                        {lastLabel == null ? (
                          <Dash />
                        ) : (
                          <span
                            className={cn(
                              "whitespace-nowrap text-[15px] tabular-nums",
                              a.lastActivityStaleWhileOnline && "font-medium text-amber-600",
                            )}
                          >
                            {lastLabel}
                          </span>
                        )}
                      </td>
                      <td className={cn(TABLE_CELL, "text-center")}>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-9 w-9 shrink-0 text-muted-foreground"
                          title="Agent activity drawer"
                          aria-label={`Open activity for ${a.agentName}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            openDrill("touches_all", "Activity", a);
                          }}
                        >
                          <PanelRightOpen className="h-5 w-5" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {team ? (
                <tfoot className="sticky bottom-0 z-10 border-t border-border bg-muted/90 text-[15px] text-muted-foreground backdrop-blur-sm">
                  <tr className={TABLE_ROW}>
                    <td className={cn(TABLE_CELL, "whitespace-nowrap font-medium")}>Team average</td>
                    <td className={cn(TABLE_CELL, "text-right text-base tabular-nums")}>
                      {team.uniqueTicketsTouched > 0 ? (
                        <button
                          type="button"
                          className="hover:underline"
                          onClick={() => openDrill("unique_tickets", "Tickets")}
                        >
                          {team.uniqueTicketsTouched}
                        </button>
                      ) : (
                        <Dash />
                      )}
                    </td>
                    <td className={cn(TABLE_CELL, "text-right text-base tabular-nums")}>
                      {team.publicReplies > 0 ? team.publicReplies : <Dash />}
                    </td>
                    <td className={cn(TABLE_CELL, "text-right text-base tabular-nums")}>
                      {team.privateNotes > 0 ? team.privateNotes : <Dash />}
                    </td>
                    <td className={cn(TABLE_CELL, "text-right text-base tabular-nums")}>
                      {team.assignedToday > 0 ? team.assignedToday : <Dash />}
                    </td>
                    <td className={cn(TABLE_CELL, "text-right text-base tabular-nums")}>
                      {team.resolvedToday > 0 ? team.resolvedToday : <Dash />}
                    </td>
                    <td className={cn(TABLE_CELL, "text-right text-base tabular-nums")}>
                      <Dash />
                    </td>
                    <td className={cn(TABLE_CELL, "text-right")}>
                      <Dash />
                    </td>
                    <td className={TABLE_CELL} />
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

    </div>
  );
}