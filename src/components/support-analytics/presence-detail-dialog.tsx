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
import { presenceBadgeClassName, presenceModalStatusLabel } from "@/components/support-analytics/agent-presence-display";

const OTHER_STATUS_KEYS = ["Break", "Meeting", "Training", "Unavailable"] as const;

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
  if (unverified && seg.unverifiedReason) parts.push(seg.unverifiedReason);
  return parts.join(" · ");
}

function minutesFor(summary: AgentPresenceDailySummary, key: string): number {
  return summary.totalsMinutes[key] ?? 0;
}

function modalDurationLabel(key: string): string {
  if (key === "Training") return "Management Task";
  return key;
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

  const unverifiedMin = summary.totalUnverifiedMinutes ?? 0;
  const otherNonZero = OTHER_STATUS_KEYS.filter((key) => minutesFor(summary, key) > 0).map((key) => ({
    key,
    label: modalDurationLabel(key),
    minutes: minutesFor(summary, key),
  }));
  const otherZero = OTHER_STATUS_KEYS.filter((key) => minutesFor(summary, key) === 0).map((key) => ({
    key,
    label: modalDurationLabel(key),
  }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] max-w-4xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b border-border/60 px-6 py-4">
          <DialogTitle>{agentName} — daily attendance</DialogTitle>
          <DialogDescription>
            {summary.dateIst} IST · Shift {summary.shiftDisplay ?? "not scheduled"}
          </DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 gap-0 lg:grid-cols-[minmax(0,14rem)_1fr]">
          <aside className="shrink-0 border-b border-border/50 px-4 py-3 lg:border-b-0 lg:border-r lg:py-4">
            <PresenceSummarySidebar
              summary={summary}
              logoutLabel={logoutLabel}
              unverifiedMin={unverifiedMin}
              otherNonZero={otherNonZero}
              otherZero={otherZero}
            />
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

function PresenceSummarySidebar({
  summary,
  logoutLabel,
  unverifiedMin,
  otherNonZero,
  otherZero,
}: {
  summary: AgentPresenceDailySummary;
  logoutLabel: string;
  unverifiedMin: number;
  otherNonZero: Array<{ key: string; label: string; minutes: number }>;
  otherZero: Array<{ key: string; label: string }>;
}) {
  return (
    <div className="space-y-3">
      <div className="space-y-2.5 rounded-lg border border-border/60 bg-muted/25 px-3 py-2.5">
        <div>
          <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Login</p>
          <p className="mt-0.5 text-lg font-semibold tabular-nums leading-tight text-foreground">
            {formatIstTime(summary.loginAt)}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Total login duration</p>
          <p className="mt-0.5 text-lg font-semibold tabular-nums leading-tight text-foreground">
            {formatDurationMinutes(summary.loginDurationMinutes ?? 0)}
          </p>
        </div>
      </div>

      <dl className="space-y-1.5">
        <SummaryRow label="Online" value={formatDurationMinutes(minutesFor(summary, "Online"))} tier="secondary" />
        <SummaryRow label="Lunch" value={formatDurationMinutes(minutesFor(summary, "Lunch"))} tier="secondary" />
        {unverifiedMin > 0 ? (
          <SummaryRow
            label="Unverified (excluded)"
            value={formatDurationMinutes(unverifiedMin)}
            tier="secondary"
            highlight
          />
        ) : null}
        <SummaryRow label="Logout" value={logoutLabel} tier="muted" />
        {otherNonZero.map((row) => (
          <SummaryRow
            key={row.key}
            label={row.label}
            value={formatDurationMinutes(row.minutes)}
            tier="secondary"
          />
        ))}
      </dl>

      {otherZero.length > 0 ? (
        <details className="group rounded-md border border-border/40 bg-muted/15 px-2 py-1.5">
          <summary className="cursor-pointer list-none text-[10px] font-medium uppercase tracking-wide text-muted-foreground marker:content-none [&::-webkit-details-marker]:hidden">
            <span className="group-open:text-foreground/80">Other statuses</span>
            <span className="ml-1 font-normal normal-case text-muted-foreground/90">(no time recorded)</span>
          </summary>
          <ul className="mt-1.5 space-y-0.5 border-t border-border/40 pt-1.5">
            {otherZero.map((row) => (
              <li
                key={row.key}
                className="flex justify-between gap-2 text-[10px] text-muted-foreground/85"
              >
                <span>{row.label}</span>
                <span className="tabular-nums">0m</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <div className="flex flex-wrap gap-1.5 pt-0.5">
        {summary.flags.lateLogin ? <Badge variant="destructive">Late login</Badge> : null}
        {summary.flags.breakOverLimit.map((s) => (
          <Badge key={s} variant="outline">
            {s === "Training" ? "Management Task" : s} over limit
          </Badge>
        ))}
      </div>
    </div>
  );
}

function SummaryRow({
  label,
  value,
  tier,
  highlight,
}: {
  label: string;
  value: string;
  tier: "secondary" | "muted";
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-2 rounded-md px-1 py-0.5",
        highlight && "bg-amber-500/10",
      )}
    >
      <dt
        className={cn(
          "uppercase tracking-wide",
          tier === "secondary" ? "text-[10px] text-muted-foreground" : "text-[10px] text-muted-foreground/80",
        )}
      >
        {label}
      </dt>
      <dd
        className={cn(
          "tabular-nums",
          tier === "secondary" ? "text-sm font-semibold text-foreground" : "text-xs font-medium text-muted-foreground",
        )}
      >
        {value}
      </dd>
    </div>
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
          const statusLabel = presenceModalStatusLabel(seg.displayStatus ?? seg.status);
          const isCurrent = !seg.end;
          const meta = segmentMeta(seg);
          const timeRange = seg.end
            ? `${formatIstTime(seg.start)} – ${formatIstTime(seg.end)}`
            : `${formatIstTime(seg.start)} – now`;

          const durationLabel = unverified
            ? "Excluded"
            : isCurrent
              ? "In progress"
              : `(${formatDurationMinutes(seg.durationMinutes)})`;

          return (
            <li
              key={`${seg.start}-${i}`}
              className={cn(
                "border-b border-border/40 px-3 py-2.5 last:border-b-0",
                unverified && "bg-amber-500/12",
              )}
              title={meta}
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span
                  className={cn(
                    presenceBadgeClassName(statusLabel, false),
                    unverified && "ring-1 ring-amber-600/35 dark:ring-amber-400/35",
                  )}
                >
                  {statusLabel}
                </span>
                {unverified ? (
                  <Badge
                    variant="outline"
                    className="h-5 border-amber-600/40 bg-amber-500/15 px-1.5 text-[10px] font-medium text-amber-950 dark:text-amber-100"
                  >
                    Unverified
                  </Badge>
                ) : null}
                <span className="text-sm font-medium tabular-nums text-foreground">{timeRange}</span>
                <span
                  className={cn(
                    "text-xs font-medium tabular-nums",
                    unverified
                      ? "text-amber-800 dark:text-amber-200"
                      : isCurrent
                        ? "text-muted-foreground"
                        : "text-muted-foreground",
                  )}
                >
                  {durationLabel}
                </span>
              </div>
              {unverified && seg.unverifiedReason ? (
                <p className="mt-1 pl-0.5 text-[10px] leading-snug text-amber-900/90 dark:text-amber-100/90">
                  {seg.unverifiedReason}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}