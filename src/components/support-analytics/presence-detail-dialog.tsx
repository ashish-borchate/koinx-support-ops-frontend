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

  const shiftMs =
    summary.shiftStart && summary.shiftEnd
      ? new Date(summary.shiftEnd).getTime() - new Date(summary.shiftStart).getTime()
      : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{agentName} — shift presence</DialogTitle>
          <DialogDescription>
            {summary.dateIst} IST · {summary.shiftDisplay ?? "No shift scheduled"}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2 text-xs">
          <span className="text-muted-foreground">
            Logged in: <strong className="text-foreground">{formatIstTime(summary.loginAt)}</strong>
          </span>
          <span className="text-muted-foreground">
            Logged out:{" "}
            <strong className="text-foreground">
              {summary.stillOnline ? "Still online" : formatIstTime(summary.logoutAt)}
            </strong>
          </span>
          {summary.flags.lateLogin ? <Badge variant="destructive">Late login</Badge> : null}
          {summary.flags.breakOverLimit.map((s) => (
            <Badge key={s} variant="outline">
              {s} over limit
            </Badge>
          ))}
        </div>

        {shiftMs > 0 && summary.timeline.length > 0 ? (
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Timeline</p>
            <div className="flex h-8 w-full overflow-hidden rounded-md border bg-muted/30">
              {summary.timeline.map((seg, i) => {
                const start = new Date(seg.start).getTime();
                const end = seg.end ? new Date(seg.end).getTime() : Date.now();
                const width = ((end - start) / shiftMs) * 100;
                const tone = presenceBadgeTone(seg.status);
                return (
                  <div
                    key={`${seg.start}-${i}`}
                    title={`${seg.status} · ${formatDurationMinutes(seg.durationMinutes)}`}
                    className={cn("h-full min-w-[2px] border-r border-background/40", PRESENCE_TONE_SURFACE[tone])}
                    style={{ width: `${Math.max(0.5, width)}%` }}
                  />
                );
              })}
            </div>
          </div>
        ) : null}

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
            <th className="px-2 py-1.5 font-medium">Status</th>
            <th className="px-2 py-1.5 font-medium">Start</th>
            <th className="px-2 py-1.5 font-medium">End</th>
            <th className="px-2 py-1.5 font-medium">Confidence</th>
            <th className="px-2 py-1.5 font-medium text-right">Duration</th>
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
            summary.timeline.map((seg) => {
              const unverified = seg.segmentConfidence === "unverified" || seg.durationExcludedFromCompliance;
              return (
              <tr key={seg.start} className={cn("border-t", unverified && "bg-amber-500/5")}>
                <td className="px-2 py-1.5">{seg.status}</td>
                <td className="px-2 py-1.5 tabular-nums">{formatIstTime(seg.start)}</td>
                <td className="px-2 py-1.5 tabular-nums">{seg.end ? formatIstTime(seg.end) : "—"}</td>
                <td className="px-2 py-1.5 text-muted-foreground">{unverified ? "Excluded" : "Confirmed"}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">
                  {unverified ? "—" : formatDurationMinutes(seg.durationMinutes)}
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