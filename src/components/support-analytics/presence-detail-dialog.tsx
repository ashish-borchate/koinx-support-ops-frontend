import type { ReactNode } from "react";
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
      <DialogContent className="flex max-h-[90vh] max-w-6xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b border-border/60 px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-start justify-between gap-3 gap-y-2 pr-8">
            <div className="min-w-0 space-y-1">
              <DialogTitle className="text-left">{agentName} — daily attendance</DialogTitle>
              <DialogDescription className="text-left">
                {summary.dateIst} IST · Shift {summary.shiftDisplay ?? "not scheduled"}
              </DialogDescription>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {summary.flags.lateLogin ? <Badge variant="destructive">Late login</Badge> : null}
              {summary.flags.breakOverLimit.map((s) => (
                <Badge key={s} variant="outline">
                  {s === "Training" ? "Management Task" : s} over limit
                </Badge>
              ))}
            </div>
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          <PresenceSummaryBand
            summary={summary}
            logoutLabel={logoutLabel}
            unverifiedMin={unverifiedMin}
            otherNonZero={otherNonZero}
            otherZero={otherZero}
          />

          <SectionTitle className="mt-5">Status timeline</SectionTitle>
          <PresenceTimeline summary={summary} />
        </div>

        <div className="flex shrink-0 flex-col gap-2 border-t border-border/60 px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="max-w-3xl text-[11px] leading-relaxed text-muted-foreground">{summary.pollAccuracyNote}</p>
          {onViewTickets ? (
            <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={onViewTickets}>
              View tickets in explorer
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SectionTitle({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground",
        className,
      )}
    >
      {children}
    </p>
  );
}

function PresenceSummaryBand({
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
  const primary: Array<{ label: string; value: string; highlight?: boolean }> = [
    { label: "Login", value: formatIstTime(summary.loginAt) },
    { label: "Total login", value: formatDurationMinutes(summary.loginDurationMinutes ?? 0) },
    { label: "Online", value: formatDurationMinutes(minutesFor(summary, "Online")) },
    { label: "Lunch", value: formatDurationMinutes(minutesFor(summary, "Lunch")) },
    { label: "Logout", value: logoutLabel },
  ];
  if (unverifiedMin > 0) {
    primary.push({
      label: "Unverified",
      value: formatDurationMinutes(unverifiedMin),
      highlight: true,
    });
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
        {primary.map((stat) => (
          <StatTile key={stat.label} label={stat.label} value={stat.value} highlight={stat.highlight} />
        ))}
        {otherNonZero.map((row) => (
          <StatTile key={row.key} label={row.label} value={formatDurationMinutes(row.minutes)} />
        ))}
      </div>

      {otherZero.length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border/50 bg-muted/20 px-3 py-2 text-[11px] text-muted-foreground">
          <span className="font-medium uppercase tracking-wide">No time recorded</span>
          {otherZero.map((row) => (
            <span key={row.key}>
              {row.label} <span className="tabular-nums text-foreground/70">0m</span>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function StatTile({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border border-border/55 bg-card/50 px-3 py-2.5",
        highlight && "border-amber-500/40 bg-amber-500/10",
      )}
    >
      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-base font-semibold tabular-nums leading-tight text-foreground">{value}</p>
    </div>
  );
}

function PresenceTimeline({ summary }: { summary: AgentPresenceDailySummary }) {
  if (summary.timeline.length === 0) {
    return (
      <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
        No status segments recorded for this day.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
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
            : formatDurationMinutes(seg.durationMinutes);

        return (
          <div
            key={`${seg.start}-${i}`}
            className={cn(
              "flex min-h-[4.5rem] flex-col justify-between rounded-lg border border-border/60 bg-card/40 px-3 py-2.5",
              unverified && "border-amber-500/35 bg-amber-500/10",
            )}
            title={meta}
          >
            <div className="flex flex-wrap items-center gap-1.5">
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
            </div>
            <p className="mt-2 text-sm font-medium tabular-nums text-foreground">{timeRange}</p>
            <p
              className={cn(
                "text-xs font-medium tabular-nums",
                unverified ? "text-amber-800 dark:text-amber-200" : "text-muted-foreground",
              )}
            >
              {durationLabel}
            </p>
            {unverified && seg.unverifiedReason ? (
              <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-amber-900/90 dark:text-amber-100/90">
                {seg.unverifiedReason}
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}