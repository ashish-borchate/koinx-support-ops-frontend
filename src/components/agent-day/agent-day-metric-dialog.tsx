import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { FreshdeskTicketLink } from "@/lib/freshdesk-ticket";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatAgentDayClockIst, formatDurationSeconds } from "@/lib/format-agent-day";
import { formatCallOutcomeLabel } from "@/lib/format-call-outcome";
import type { ActivityDrillMetric } from "@/components/support-analytics/agent-activity-drill-drawer";

export type AgentDayMetricDialogState =
  | { kind: "activity"; metric: ActivityDrillMetric; title: string; freshdeskAgentId: number; agentName: string; dateFrom: string; dateTo: string }
  | { kind: "calls"; hubAgentId: string; agentName: string; dateFrom: string; dateTo: string }
  | { kind: "pending"; hubAgentId: string; agentName: string; items: { typeLabel: string; title: string; href?: string; overdue: boolean }[] }
  | null;

export function AgentDayMetricDialog({
  state,
  onClose,
}: {
  state: AgentDayMetricDialogState;
  onClose: () => void;
}) {
  const open = Boolean(state);
  const activityQ = useQuery({
    queryKey: ["agent-day-drill", state?.kind === "activity" ? state.metric : null, state],
    enabled: open && state?.kind === "activity",
    queryFn: () => {
      const s = state as Extract<AgentDayMetricDialogState, { kind: "activity" }>;
      const p = new URLSearchParams({
        metric: s.metric,
        dateFrom: s.dateFrom,
        dateTo: s.dateTo,
        freshdeskAgentId: String(s.freshdeskAgentId),
      });
      return api<{
        events: Array<{
          occurredAt: string;
          ticketFreshdeskId: number;
          displayId: number | null;
          subject: string;
          eventLabel: string;
          statusLabel: string;
        }>;
      }>(`/api/support-analytics/agent-activity/drill?${p.toString()}`);
    },
  });

  const callsQ = useQuery({
    queryKey: ["agent-day-calls-drill", state],
    enabled: open && state?.kind === "calls",
    queryFn: () => {
      const s = state as Extract<AgentDayMetricDialogState, { kind: "calls" }>;
      const p = new URLSearchParams({ dateFrom: s.dateFrom, dateTo: s.dateTo });
      return api<{
        calls: Array<{
          startAt: string;
          direction: string;
          outcome: string;
          customerPhone: string;
          talkSeconds: number;
          recordingUrl: string | null;
          agentName?: string;
        }>;
      }>(`/api/agent-day/${s.hubAgentId}/calls-drill?${p.toString()}`);
    },
  });

  const title =
    state?.kind === "activity" ? state.title
    : state?.kind === "calls" ? `Calls — ${state.agentName}`
    : state?.kind === "pending" ? `Pending — ${state.agentName}`
    : "";

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {state?.kind === "activity" ?
          activityQ.isLoading ?
            <p className="text-sm text-muted-foreground">Loading…</p>
          : <ul className="space-y-2 text-sm">
              {(activityQ.data?.events ?? []).map((e, i) => (
                <li key={i} className="rounded-md border px-2 py-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 flex-1 truncate font-medium">{e.eventLabel}</span>
                    <span className="inline-flex shrink-0 items-center gap-2 text-xs">
                      <span className="rounded-full bg-sky-100 px-2 py-0.5 font-medium text-sky-800 dark:bg-sky-950 dark:text-sky-100">
                        {e.statusLabel || "—"}
                      </span>
                      <span className="text-muted-foreground">{formatAgentDayClockIst(e.occurredAt)}</span>
                    </span>
                  </div>
                  <p className="truncate text-muted-foreground">
                    {e.displayId ? (
                      <FreshdeskTicketLink ticketRef={e.displayId ?? e.ticketFreshdeskId}>
                        #{e.displayId ?? e.ticketFreshdeskId}
                      </FreshdeskTicketLink>
                    ) : null}{" "}
                    {e.subject || "—"}
                  </p>
                </li>
              ))}
            </ul>
        : null}
        {state?.kind === "calls" ?
          callsQ.isLoading ?
            <p className="text-sm text-muted-foreground">Loading…</p>
          : <ul className="space-y-2 text-sm">
              {(callsQ.data?.calls ?? []).map((c, i) => (
                <li key={i} className="rounded-md border px-2 py-1.5">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-medium capitalize">
                      {c.direction} · {formatCallOutcomeLabel(c.outcome)}
                      {c.talkSeconds > 0 ? ` · ${formatDurationSeconds(c.talkSeconds)}` : ""}
                    </span>
                    <span className="text-xs text-muted-foreground">{formatAgentDayClockIst(c.startAt)}</span>
                  </div>
                  <p className="text-muted-foreground">
                    {c.agentName ? `${c.agentName} · ` : ""}
                    {c.customerPhone}
                    {c.recordingUrl ?
                      <>
                        {" "}
                        ·{" "}
                        <a className="text-primary hover:underline" href={c.recordingUrl} target="_blank" rel="noreferrer">
                          Recording
                        </a>
                      </>
                    : null}
                  </p>
                </li>
              ))}
            </ul>
        : null}
        {state?.kind === "pending" ?
          <ul className="space-y-1 text-sm">
            {state.items.map((item, i) => (
              <li key={i} className={item.overdue ? "text-red-700" : undefined}>
                <span className="text-muted-foreground">{item.typeLabel}: </span>
                {item.title}
              </li>
            ))}
          </ul>
        : null}
      </DialogContent>
    </Dialog>
  );
}