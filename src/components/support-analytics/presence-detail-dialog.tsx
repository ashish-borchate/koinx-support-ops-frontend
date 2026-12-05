import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { AgentPresenceDailySummary, PresenceTimelineSegment } from "@/components/support-analytics/presence-daily-types";
import { presenceBadgeTone, PRESENCE_TONE_SURFACE } from "@/components/support-analytics/agent-presence-display";

function formatIstTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(d);
}

function formatDurationMinutes(m: number): string {
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
}

function formatTimestampSource(source: string | null | undefined): string {
  if (!source || source === "hub_poll") return "Hub observation";
  if (source === "freshdesk_status_updated_at") return "Freshdesk status time";
  if (source === "freshdesk_channel_availability") return "Freshdesk channel time";
  return source;
}

function segmentMeta(seg: PresenceTimelineSegment): string {
  const parts: string[] = [];
  const unverified = seg.segmentConfidence === "unverified" || seg.durationExcludedFromCompliance;
  parts.push(unverified ? "Unverified" : "Confirmed");
  parts.push(formatTimestampSource(seg.startedAtSource));
  if (seg.observedAt) parts.push(`Observed ${formatIstTime(seg.observedAt)}`);
  if (seg.freshdeskTimestampAt) parts.push(`FD ${formatIstTime(seg.freshdeskTimestampAt)}`);
  return parts.join(" · ");
}

export function PresenceDetailDialog({
  open,
  onOpenChange,
  agentName,
  summary,
  onViewTickets,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  agentName: string;
  summary: AgentPresenceDailySummary | null;
  onViewTickets?: () => void;
}) {
  if (!summary) return null;

  const logoutLabel = (summary.stillLoggedIn ?? summary.stillOnline)
    ? "Not logged out"
    : formatIstTime(summary.logoutAt);

  const statRows: Array<{ label: string; value: string; emphasize?: boolean; highlight?: boolean }> = [
    { label: "Login", value: formatIstTime(summary.loginAt), emphasize: true },
    { label: "Total login duration", value: formatDurationMinutes(summary.loginDurationMinutes ?? 0), emphasize: true },
    { label: "Online", value: formatDurationMinutes(summary.totalsMinutes.Online ?? 0), emphasize: true },
    { label: "Lunch", value: formatDurationMinutes(summary.totalsMinutes.Lunch ?? 0), emphasize: true },
    {
      label: "Unverified (excluded)",
      value: formatDurationMinutes(summary.totalUnverifiedMinutes ?? 0),
      emphasize: true,
      highlight: (summary.totalUnverifiedMinutes ?? 0) > 0,
    },
    { label: "Logout", value: logoutLabel },
    { label: "Break", value: formatDurationMinutes(summary.totalsMinutes.Break ?? 0) },
    { label: "Meeting", value: formatDurationMinutes(summary.totalsMinutes.Meeting ?? 0) },
    { label: "Training", value: formatDurationMinutes(summary.totalsMinutes.Training ?? 0) },
    { label: "Unavailable", value: formatDurationMinutes(summary.totalsMinutes.Unavailable ?? 0) },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] max-w-4xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b border-border/60 px-6 py-4">
          <DialogTitle>{agentName} — daily attendance</DialogTitle>
          <DialogDescription>
            {summary.dateIst} IST · Shift {summary.shiftDisplay ?? "not scheduled"}
          </DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 gap-0 lg:grid-cols-[minmax(0,13.5rem)_1fr]">
          <aside className="shrink-0 space-y-2 border-b border-border/50 px-4 py-3 lg:border-b-0 lg:border-r lg:py-4">
            <dl className="space-y-1.5">
              {statRows.map((row) => (
                <div
                  key={row.label}
                  className={cn(
                    "flex items-baseline justify-between gap-2 rounded-md px-1 py-0.5",
                    row.highlight && "bg-amber-500/10",
                  )}
                >
                  <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">{row.label}</dt>
                  <dd
                    className={cn(
                      "tabular-nums text-foreground",
                      row.emphasize ? "text-base font-semibold leading-tight" : "text-xs font-medium",
                    )}
                  >
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {summary.flags.lateLogin ? <Badge variant="destructive">Late login</Badge> : null}
              {summary.flags.breakOverLimit.map((s) => (
                <Badge key={s} variant="outline">
                  {s} over limit
                </Badge>
              ))}
            </div>
          </aside>

          <div className="flex min-h-0 min-w-0 flex-col px-4 py-3 lg:py-4">
            <PresenceTimeline summary={summary} />
          </div>
        </div>

        <div className="shrink-0 space-y-2 border-t border-border/60 px-6 py-3">
          <p className="text-[11px] leading-relaxed text-muted-foreground">{summary.pollAccuracyNote}</p>
          {onViewTickets ? (
            <Button type="button" variant="outline" size="sm" onClick={onViewTickets}>
              View tickets in explorer
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PresenceTimeline({ summary }: { summary: AgentPresenceDailySummary }) {
  if (summary.timeline.length === 0) {
    return (
      <p className="rounded-md border border-dashed px-3 py-4 text-sm text-muted-foreground">
        No status segments recorded for this day.
      </p>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-md border border-border/70 bg-card/30">
      <p className="shrink-0 border-b border-border/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Status timeline
      </p>
      <ol className="min-h-0 flex-1 overflow-y-auto">
        {summary.timeline.map((seg, i) => {
          const unverified = seg.segmentConfidence === "unverified" || seg.durationExcludedFromCompliance;
          const display = seg.displayStatus ?? seg.status;
          const isCurrent = !seg.end;
          const meta = segmentMeta(seg);
          const timeRange = seg.end
            ? `${formatIstTime(seg.start)} – ${formatIstTime(seg.end)}`
            : `${formatIstTime(seg.start)} – now`;

          return (
            <li
              key={`${seg.start}-${i}`}
              className={cn(
                "grid grid-cols-1 gap-1 border-b border-border/40 px-3 py-2 last:border-b-0 sm:grid-cols-[11rem_minmax(0,6.5rem)_4.5rem_minmax(0,1fr)] sm:items-center sm:gap-2",
                unverified && "bg-amber-500/12",
              )}
              title={meta}
            >
              <p className="text-xs font-medium tabular-nums text-foreground sm:text-[11px]">{timeRange}</p>
              <span
                className={cn(
                  "inline-flex w-fit rounded-md border px-2 py-0.5 text-xs font-medium",
                  PRESENCE_TONE_SURFACE[presenceBadgeTone(display)],
                )}
              >
                {display}
              </span>
              <span className="text-sm font-semibold tabular-nums text-foreground sm:text-xs">
                {unverified ? (
                  <span className="text-amber-800 dark:text-amber-200">Excluded</span>
                ) : isCurrent ? (
                  <span className="text-muted-foreground">In progress</span>
                ) : (
                  formatDurationMinutes(seg.durationMinutes)
                )}
              </span>
              <div className="min-w-0 text-[10px] leading-snug text-muted-foreground">
                <p className="truncate">{meta}</p>
                {unverified && seg.unverifiedReason ? (
                  <p className="mt-0.5 text-amber-900/90 dark:text-amber-100/90">{seg.unverifiedReason}</p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}