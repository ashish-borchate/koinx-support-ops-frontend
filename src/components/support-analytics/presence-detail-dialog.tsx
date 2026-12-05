import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { Info } from "lucide-react";
import type { AgentPresenceDailySummary, PresenceTimelineSegment } from "@/components/support-analytics/presence-daily-types";
import {
  AttendanceTimelineBar,
  StatusBreakdownChips,
  formatDurationHm,
  formatIstClock,
  isSegmentUnverified,
  segmentStatusLabel,
  statusVisual,
} from "@/components/support-analytics/presence-attendance-shared";

function minutesFor(summary: AgentPresenceDailySummary, key: string): number {
  return summary.totalsMinutes[key] ?? 0;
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

  const stillIn = summary.stillLoggedIn ?? summary.stillOnline;
  const logoutValue = stillIn ? "Still online" : formatIstClock(summary.logoutAt);
  const shiftSubtitle =
    summary.shiftDisplay && summary.shiftDisplay !== "No shift scheduled"
      ? `Shift ${summary.shiftDisplay}`
      : "No shift scheduled";

  const stats = [
    { label: "Login", value: formatIstClock(summary.loginAt) },
    { label: "Logout", value: logoutValue },
    { label: "Total logged in", value: formatDurationHm(summary.loginDurationMinutes ?? 0) },
    { label: "Online", value: formatDurationHm(minutesFor(summary, "Online")) },
    { label: "Lunch", value: formatDurationHm(minutesFor(summary, "Lunch")) },
    { label: "Break", value: formatDurationHm(minutesFor(summary, "Break")) },
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-none sm:w-[min(960px,92vw)] sm:min-w-[720px] max-sm:h-full max-sm:max-h-[100dvh]"
        aria-describedby="presence-detail-desc"
      >
        <SheetHeader className="shrink-0 space-y-0 border-b border-border/60 px-5 py-4 pr-14">
          <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <SheetTitle className="text-left text-lg font-semibold">{agentName}</SheetTitle>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="shrink-0 text-muted-foreground"
                        aria-label="Attendance data notes"
                      >
                        <Info className="size-4" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="max-w-sm text-xs leading-relaxed">
                      {summary.pollAccuracyNote}
                    </PopoverContent>
                  </Popover>
                </div>
                <SheetDescription id="presence-detail-desc" className="mt-0.5 text-left">
                  {summary.dateIst} IST · {shiftSubtitle}
                </SheetDescription>
              </div>
            </div>
            {summary.flags.breakOverLimit.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {summary.flags.breakOverLimit.map((s) => (
                  <Badge key={s} variant="outline" className="whitespace-nowrap">
                    {s === "Training" ? "Management Task" : s} over limit
                  </Badge>
                ))}
              </div>
            ) : null}
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          <AttendanceStatsStrip stats={stats} lateLogin={summary.flags.lateLogin} />

          <p className="mb-2 mt-6 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Status breakdown
          </p>
          <StatusBreakdownChips summary={summary} />

          <p className="mb-2 mt-6 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Timeline</p>
          <AttendanceTimelineBar summary={summary} heightClass="h-4" className="mb-4" />

          <SegmentTable timeline={summary.timeline} />
        </div>

        {onViewTickets ? (
          <SheetFooter className="shrink-0 border-t border-border/60 px-5 py-3 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" size="sm" onClick={onViewTickets}>
              View tickets
            </Button>
          </SheetFooter>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function AttendanceStatsStrip({
  stats,
  lateLogin,
}: {
  stats: Array<{ label: string; value: string }>;
  lateLogin?: boolean;
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {stats.map((stat) => (
        <div
          key={stat.label}
          className="min-w-0 rounded-lg border border-border/55 bg-card/50 px-3 py-2.5 text-center sm:text-left"
        >
          <div className="flex flex-wrap items-center justify-center gap-1 sm:justify-start">
            <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{stat.label}</p>
            {stat.label === "Online" && lateLogin ? (
              <Badge variant="destructive" className="h-4 px-1.5 py-0 text-[9px] font-medium">
                Late login
              </Badge>
            ) : null}
          </div>
          <p className="mt-0.5 text-base font-semibold tabular-nums whitespace-nowrap text-foreground sm:text-lg">
            {stat.value}
          </p>
        </div>
      ))}
    </div>
  );
}

function SegmentTable({ timeline }: { timeline: PresenceTimelineSegment[] }) {
  if (timeline.length === 0) {
    return (
      <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
        No status segments recorded for this day.
      </p>
    );
  }

  return (
    <div className="max-h-[min(40vh,320px)] overflow-auto rounded-lg border border-border/60">
      <table className="w-full min-w-[480px] text-sm">
        <thead className="sticky top-0 z-10 border-b border-border/60 bg-muted/80 backdrop-blur-sm text-left text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-3 py-2">Status</th>
            <th className="px-3 py-2">Start</th>
            <th className="px-3 py-2">End</th>
            <th className="px-3 py-2 text-right">Duration</th>
          </tr>
        </thead>
        <tbody>
          {timeline.map((seg, i) => {
            const label = segmentStatusLabel(seg);
            const unverified = isSegmentUnverified(seg);
            const vis = statusVisual(label, unverified);
            const duration = unverified
              ? "Excluded"
              : !seg.end
                ? "In progress"
                : formatDurationHm(seg.durationMinutes);
            return (
              <tr
                key={`${seg.start}-${i}`}
                className={cn("border-t border-border/40", i % 2 === 1 && "bg-muted/15")}
              >
                <td className="px-3 py-2">
                  <span className="inline-flex items-center gap-2">
                    <span className={cn("size-2 rounded-full", vis.dot)} aria-hidden />
                    <span className="font-medium">{label}</span>
                    {unverified ? (
                      <span className="text-[10px] text-muted-foreground">(unverified)</span>
                    ) : null}
                  </span>
                </td>
                <td className="px-3 py-2 tabular-nums whitespace-nowrap">{formatIstClock(seg.start)}</td>
                <td className="px-3 py-2 tabular-nums whitespace-nowrap">
                  {seg.end ? formatIstClock(seg.end) : "—"}
                </td>
                <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{duration}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}