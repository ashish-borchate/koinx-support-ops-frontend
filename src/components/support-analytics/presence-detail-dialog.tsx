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

  const heroStats = [
    { label: "Login", value: formatIstTime(summary.loginAt) },
    { label: "Total login duration", value: formatDurationMinutes(summary.loginDurationMinutes ?? 0) },
    { label: "Online", value: formatDurationMinutes(summary.totalsMinutes.Online ?? 0) },
    { label: "Lunch", value: formatDurationMinutes(summary.totalsMinutes.Lunch ?? 0) },
    {
      label: "Unverified (excluded)",
      value: formatDurationMinutes(summary.totalUnverifiedMinutes ?? 0),
      highlight: (summary.totalUnverifiedMinutes ?? 0) > 0,
    },
  ];

  const secondaryStats = [
    { label: "Logout", value: logoutLabel },
    { label: "Break", value: formatDurationMinutes(summary.totalsMinutes.Break ?? 0) },
    { label: "Meeting", value: formatDurationMinutes(summary.totalsMinutes.Meeting ?? 0) },
    { label: "Training", value: formatDurationMinutes(summary.totalsMinutes.Training ?? 0) },
    { label: "Unavailable", value: formatDurationMinutes(summary.totalsMinutes.Unavailable ?? 0) },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{agentName} — daily attendance</DialogTitle>
          <DialogDescription>
            {summary.dateIst} IST · Shift {summary.shiftDisplay ?? "not scheduled"}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {heroStats.map((stat) => (
            <div
              key={stat.label}
              className={cn(
                "rounded-lg border border-border/60 bg-muted/25 px-3 py-2.5",
                stat.highlight && "border-amber-500/45 bg-amber-500/10",
              )}
            >
              <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{stat.label}</p>
              <p className="mt-1 text-xl font-semibold tabular-nums leading-tight text-foreground">{stat.value}</p>
            </div>
          ))}
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-md border border-border/50 bg-muted/15 px-3 py-2 text-xs sm:grid-cols-3 lg:grid-cols-5">
          {secondaryStats.map((row) => (
            <div key={row.label}>
              <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">{row.label}</dt>
              <dd className="font-medium tabular-nums text-foreground">{row.value}</dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-wrap gap-2">
          {summary.flags.lateLogin ? <Badge variant="destructive">Late login</Badge> : null}
          {summary.flags.breakOverLimit.map((s) => (
            <Badge key={s} variant="outline">
              {s} over limit
            </Badge>
          ))}
        </div>

        <PresenceTimeline summary={summary} />

        <p className="text-[11px] leading-relaxed text-muted-foreground">{summary.pollAccuracyNote}</p>

        {onViewTickets ? (
          <Button type="button" variant="outline" size="sm" onClick={onViewTickets}>
            View tickets in explorer
          </Button>
        ) : null}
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
    <div className="rounded-md border border-border/70 bg-card/40 p-3">
      <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Status timeline</p>
      <ol className="relative space-y-0">
        {summary.timeline.map((seg, i) => {
          const unverified = seg.segmentConfidence === "unverified" || seg.durationExcludedFromCompliance;
          const display = seg.displayStatus ?? seg.status;
          const isCurrent = !seg.end;
          const isLast = i === summary.timeline.length - 1;
          const meta = segmentMeta(seg);

          return (
            <li
              key={`${seg.start}-${i}`}
              className={cn(
                "relative grid grid-cols-[4.5rem_1rem_1fr] gap-x-2 gap-y-0.5 py-2 sm:grid-cols-[5.5rem_1rem_1fr]",
                !isLast && "border-b border-border/40",
                unverified && "rounded-md bg-amber-500/12 px-2 -mx-2 border border-amber-500/25",
              )}
            >
              <div className="pt-0.5 text-right">
                <p className="text-xs font-medium tabular-nums text-foreground">{formatIstTime(seg.start)}</p>
                {seg.end ? (
                  <p className="text-[10px] tabular-nums text-muted-foreground">→ {formatIstTime(seg.end)}</p>
                ) : (
                  <p className="text-[10px] text-primary">Now</p>
                )}
              </div>

              <div className="relative flex justify-center">
                {!isLast ? (
                  <span
                    className="absolute top-3 bottom-0 w-px bg-border"
                    aria-hidden
                  />
                ) : null}
                <span
                  className={cn(
                    "relative z-[1] mt-1.5 size-2.5 rounded-full ring-2 ring-background",
                    unverified ? "bg-amber-500" : "bg-primary/80",
                  )}
                  aria-hidden
                />
              </div>

              <div className="min-w-0 pb-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex rounded-md border px-2 py-0.5 text-xs font-medium",
                      PRESENCE_TONE_SURFACE[presenceBadgeTone(display)],
                    )}
                  >
                    {display}
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-foreground">
                    {unverified ? (
                      <span className="text-amber-800 dark:text-amber-200">Excluded</span>
                    ) : isCurrent ? (
                      <span className="text-muted-foreground">In progress</span>
                    ) : (
                      formatDurationMinutes(seg.durationMinutes)
                    )}
                  </span>
                </div>
                {unverified && seg.unverifiedReason ? (
                  <p className="mt-1 text-[11px] leading-snug text-amber-900/90 dark:text-amber-100/90">
                    {seg.unverifiedReason}
                  </p>
                ) : null}
                <p className="mt-1 text-[10px] leading-snug text-muted-foreground" title={meta}>
                  {meta}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}