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
import type { AgentPresenceDailySummary } from "@/components/support-analytics/presence-daily-types";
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{agentName} — daily attendance</DialogTitle>
          <DialogDescription>
            {summary.dateIst} IST · Shift {summary.shiftDisplay ?? "not scheduled"}
          </DialogDescription>
        </DialogHeader>

        <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Login</dt>
            <dd className="font-medium tabular-nums">{formatIstTime(summary.loginAt)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Logout</dt>
            <dd className="font-medium">{logoutLabel}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Total login duration</dt>
            <dd className="font-medium tabular-nums">{formatDurationMinutes(summary.loginDurationMinutes ?? 0)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Online</dt>
            <dd className="font-medium tabular-nums">{formatDurationMinutes(summary.totalsMinutes.Online ?? 0)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Lunch</dt>
            <dd className="font-medium tabular-nums">{formatDurationMinutes(summary.totalsMinutes.Lunch ?? 0)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Break</dt>
            <dd className="font-medium tabular-nums">{formatDurationMinutes(summary.totalsMinutes.Break ?? 0)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Unverified (excluded)</dt>
            <dd className="font-medium tabular-nums">
              {formatDurationMinutes(summary.totalUnverifiedMinutes ?? 0)}
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap gap-2">
          {summary.flags.lateLogin ? <Badge variant="destructive">Late login</Badge> : null}
          {summary.flags.breakOverLimit.map((s) => (
            <Badge key={s} variant="outline">
              {s} over limit
            </Badge>
          ))}
        </div>

        <SegmentsTable summary={summary} />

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

function SegmentsTable({ summary }: { summary: AgentPresenceDailySummary }) {
  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full text-left text-xs">
        <thead className="bg-muted/50 text-muted-foreground">
          <tr>
            <th className="px-2 py-1.5 font-medium">Time</th>
            <th className="px-2 py-1.5 font-medium">Status</th>
            <th className="px-2 py-1.5 font-medium">Duration</th>
            <th className="px-2 py-1.5 font-medium">Confidence</th>
            <th className="px-2 py-1.5 font-medium">Source</th>
          </tr>
        </thead>
        <tbody>
          {summary.timeline.length === 0 ? (
            <tr>
              <td colSpan={5} className="px-2 py-3 text-muted-foreground">
                No status segments recorded for this day.
              </td>
            </tr>
          ) : (
            summary.timeline.map((seg, i) => {
              const unverified = seg.segmentConfidence === "unverified" || seg.durationExcludedFromCompliance;
              const display = seg.displayStatus ?? seg.status;
              const isCurrent = !seg.end;
              return (
                <tr key={`${seg.start}-${i}`} className={cn("border-t align-top", unverified && "bg-amber-500/8")}>
                  <td className="px-2 py-1.5 tabular-nums">
                    {formatIstTime(seg.start)}
                    {seg.end ? (
                      <span className="block text-[10px] text-muted-foreground">→ {formatIstTime(seg.end)}</span>
                    ) : null}
                  </td>
                  <td className="px-2 py-1.5">
                    <span className={cn("inline-flex rounded border px-1 py-0.5", PRESENCE_TONE_SURFACE[presenceBadgeTone(display)])}>
                      {display}
                    </span>
                    {unverified && seg.unverifiedReason ? (
                      <p className="mt-1 max-w-xs text-[10px] leading-snug text-muted-foreground">{seg.unverifiedReason}</p>
                    ) : null}
                  </td>
                  <td className="px-2 py-1.5 tabular-nums">
                    {unverified ? "Excluded" : isCurrent ? "—" : formatDurationMinutes(seg.durationMinutes)}
                    {isCurrent && !unverified ? (
                      <span className="block text-[10px] text-primary">Current</span>
                    ) : null}
                  </td>
                  <td className="px-2 py-1.5 text-muted-foreground">{unverified ? "Unverified" : "Confirmed"}</td>
                  <td className="px-2 py-1.5 text-[10px] text-muted-foreground">
                    <span>{formatTimestampSource(seg.startedAtSource)}</span>
                    {seg.observedAt ? (
                      <span className="mt-0.5 block">Observed {formatIstTime(seg.observedAt)}</span>
                    ) : null}
                    {seg.freshdeskTimestampAt ? (
                      <span className="mt-0.5 block">FD {formatIstTime(seg.freshdeskTimestampAt)}</span>
                    ) : null}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}