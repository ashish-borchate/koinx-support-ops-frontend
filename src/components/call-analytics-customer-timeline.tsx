import { useQuery } from "@tanstack/react-query";
import { Phone } from "lucide-react";
import { LoadingBlock } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { STALE } from "@/lib/query-client";

type TimelinePayload = {
  customerPhone: string;
  summary: {
    firstSeenAt: string | null;
    totalCalls: number;
    inbound: number;
    outbound: number;
    missed: number;
    openCallbacks: number;
    lastContactAt: string | null;
  };
  calls: Array<{
    exotelId: string;
    startAt: string;
    direction: string;
    agentName: string | null;
    outcome: string;
    status: string;
    talkTimeSec: number;
    appName: string;
    recordingUrl: string | null;
    canDial: boolean;
  }>;
  callbacks: Array<{
    exotelId: string;
    outcome: string;
    startAt: string;
    statusLabel: string;
    open: boolean;
    agentName: string | null;
  }>;
  freshdesk: {
    available: boolean;
    reason?: string;
    cached?: boolean;
    contactName?: string | null;
    tickets?: Array<{ id: number; subject: string; status: string; createdAt: string; url: string }>;
  };
};

function fmtDuration(sec: number) {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

function fmtIst(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
}

function TimelineBody({
  phone,
  onReview,
  onDial,
  canDial,
  dialBlockedReason,
}: {
  phone: string;
  onReview?: (exotelId: string) => void;
  onDial?: (exotelId: string) => void;
  canDial?: boolean;
  dialBlockedReason?: string | null;
}) {
  const q = useQuery({
    queryKey: ["call-analytics-customer-timeline", phone],
    queryFn: () => api<TimelinePayload>(`/api/call-analytics/customer-timeline?phone=${encodeURIComponent(phone)}`),
    enabled: phone.replace(/\D/g, "").length >= 10,
    staleTime: STALE.operational,
  });

  if (q.isLoading) return <LoadingBlock label="Loading customer timeline…" />;
  if (q.isError) return <p className="text-sm text-destructive p-4">{(q.error as Error).message}</p>;
  if (!q.data) return null;

  const s = q.data.summary;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-4 pt-0">
      <div className="grid gap-2 text-sm sm:grid-cols-2">
        <p>
          <span className="text-muted-foreground">First seen:</span> {fmtIst(s.firstSeenAt)}
        </p>
        <p>
          <span className="text-muted-foreground">Last contact:</span> {fmtIst(s.lastContactAt)}
        </p>
        <p>
          <span className="text-muted-foreground">Total calls:</span> {formatNumber(s.totalCalls, 0)}
        </p>
        <p>
          <span className="text-muted-foreground">Inbound / outbound:</span> {s.inbound} / {s.outbound}
        </p>
        <p>
          <span className="text-muted-foreground">Missed:</span> {s.missed}
        </p>
        <p>
          <span className="text-muted-foreground">Open callbacks:</span> {s.openCallbacks}
        </p>
      </div>

      {q.data.freshdesk.available ? (
        <section className="rounded border bg-muted/20 p-3 text-sm space-y-2">
          <p className="font-medium">
            Freshdesk{q.data.freshdesk.contactName ? ` · ${q.data.freshdesk.contactName}` : " · no contact match"}
            {q.data.freshdesk.cached ? <span className="ml-2 text-xs text-muted-foreground">(cached)</span> : null}
          </p>
          {q.data.freshdesk.tickets?.length ? (
            <ul className="space-y-1 text-xs text-muted-foreground">
              {q.data.freshdesk.tickets.map((t) => (
                <li key={t.id}>
                  <a href={t.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                    #{t.id}
                  </a>{" "}
                  · {t.subject} · {t.status} · {new Date(t.createdAt).toLocaleDateString("en-IN")}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">No recent tickets for this contact.</p>
          )}
        </section>
      ) : q.data.freshdesk.reason ? (
        <p className="text-xs text-muted-foreground">{q.data.freshdesk.reason}</p>
      ) : null}

      {q.data.callbacks.length ? (
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">Callback queue</h4>
          <ul className="space-y-1 text-sm">
            {q.data.callbacks.map((c) => (
              <li key={c.exotelId} className="flex flex-wrap gap-2 border-b border-border/40 py-1">
                <span className="text-xs tabular-nums">{fmtIst(c.startAt)}</span>
                <span className="capitalize">{c.outcome.replace(/_/g, " ")}</span>
                <span className={c.open ? "text-destructive font-medium" : "text-muted-foreground"}>{c.statusLabel}</span>
                {c.agentName ? <span className="text-muted-foreground">{c.agentName}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="min-h-0 flex-1 overflow-x-auto">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">All calls</h4>
        <table className="min-w-[52rem] w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="px-2 py-1">When</th>
              <th className="px-2 py-1">Dir</th>
              <th className="px-2 py-1">Agent</th>
              <th className="px-2 py-1">Outcome</th>
              <th className="px-2 py-1">Talk</th>
              <th className="px-2 py-1">Line</th>
              <th className="px-2 py-1" />
            </tr>
          </thead>
          <tbody>
            {q.data.calls.map((c) => (
              <tr key={c.exotelId} className="border-b border-border/40">
                <td className="px-2 py-1 text-xs whitespace-nowrap tabular-nums">{fmtIst(c.startAt)}</td>
                <td className="px-2 py-1 capitalize">{c.direction}</td>
                <td className="px-2 py-1">{c.agentName ?? "—"}</td>
                <td className="px-2 py-1">{c.status || c.outcome}</td>
                <td className="px-2 py-1 tabular-nums">{fmtDuration(c.talkTimeSec)}</td>
                <td className="px-2 py-1 text-xs">{c.appName || "—"}</td>
                <td className="px-2 py-1">
                  <div className="flex flex-wrap gap-1">
                    {c.recordingUrl ? (
                      <a className="text-xs text-primary underline" href={c.recordingUrl} target="_blank" rel="noreferrer">
                        Recording
                      </a>
                    ) : null}
                    {onReview ? (
                      <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => onReview(c.exotelId)}>
                        Review
                      </Button>
                    ) : null}
                    {c.canDial && onDial ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1"
                        disabled={!canDial}
                        title={!canDial ? dialBlockedReason ?? undefined : undefined}
                        onClick={() => onDial(c.exotelId)}
                      >
                        <Phone className="size-3" /> Call
                      </Button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function CustomerTimelineSheet({
  open,
  onOpenChange,
  phone,
  onReview,
  onDial,
  canDial,
  dialBlockedReason,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  phone: string | null;
  onReview?: (exotelId: string) => void;
  onDial?: (exotelId: string) => void;
  canDial?: boolean;
  dialBlockedReason?: string | null;
}) {
  const digits = phone?.replace(/\D/g, "") ?? "";
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-[min(96vw,72rem)] max-w-[72rem] flex-col gap-0 p-0 sm:max-w-[72rem]"
      >
        <SheetHeader className="border-b p-4">
          <SheetTitle>Customer timeline{digits.length >= 10 ? ` · ${phone}` : ""}</SheetTitle>
        </SheetHeader>
        {digits.length >= 10 && phone ? (
          <TimelineBody
            phone={phone}
            onReview={onReview}
            onDial={onDial}
            canDial={canDial}
            dialBlockedReason={dialBlockedReason}
          />
        ) : (
          <p className="p-4 text-sm text-muted-foreground">Enter a valid customer phone (10+ digits).</p>
        )}
      </SheetContent>
    </Sheet>
  );
}

export function CustomerPhoneButton({
  phone,
  onOpenTimeline,
  className,
}: {
  phone: string;
  onOpenTimeline: (phone: string) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={className ?? "font-mono text-xs text-primary hover:underline"}
      onClick={() => onOpenTimeline(phone)}
    >
      {phone}
    </button>
  );
}