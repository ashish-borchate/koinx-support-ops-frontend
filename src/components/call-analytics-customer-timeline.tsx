import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ClipboardCheck, Pause, Phone, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { LoadingBlock } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { InlineLoader } from "@/components/ui/KoinXLoader";
import { api, ApiError, fetchApiBlob } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { STALE } from "@/lib/query-client";
import { formatCallRecordOutcomeLabel } from "@/lib/call-record-outcome";
import type { PresenceAgent } from "@/components/call-analytics-exotel-presence";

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
    hubAgentId: string | null;
    agentPhone: string | null;
    callbackClosureType?: string | null;
    callbackResolvedAgentName?: string | null;
    callbackAt?: string | null;
  }>;
  callbacks: Array<{
    exotelId: string;
    outcome: string;
    startAt: string;
    statusLabel: string;
    open: boolean;
    agentName: string | null;
  }>;
};

function fmtShortDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function liveAgentDot(agent: PresenceAgent | null | undefined) {
  if (!agent || agent.state === "offline") return null;
  return (
    <span
      className={cn(
        "inline-block size-2 shrink-0 rounded-full align-middle",
        agent.state === "available" && "bg-emerald-500",
        agent.state === "on_call" && "bg-amber-500",
      )}
      title={agent.stateLabel}
      aria-hidden
    />
  );
}

function TimelineInlineRecording({ exotelId, expanded }: { exotelId: string; expanded: boolean }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  const load = useCallback(async () => {
    if (!exotelId || loading) return;
    setLoading(true);
    setError(null);
    try {
      const blob = await fetchApiBlob(`/api/call-analytics/records/${encodeURIComponent(exotelId)}/recording`);
      const url = URL.createObjectURL(blob);
      setSrc((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : err instanceof Error ? err.message : "Could not load recording.");
    } finally {
      setLoading(false);
    }
  }, [exotelId, loading]);

  useEffect(() => {
    if (expanded && !src && !loading) void load();
    if (!expanded) audioRef.current?.pause();
  }, [expanded, load, loading, src]);

  useEffect(() => () => {
    if (src) URL.revokeObjectURL(src);
  }, [src]);

  if (!expanded) return null;

  return (
    <div className="border-t border-border/40 bg-muted/20 px-2 py-2">
      {loading ? <InlineLoader label="Loading audio…" /> : null}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      {src && !loading ? (
        <audio ref={audioRef} controls preload="metadata" src={src} className="h-9 w-full min-w-0" />
      ) : null}
    </div>
  );
}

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

function fmtWhenTwoLines(iso: string) {
  const d = new Date(iso);
  return {
    date: d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "numeric" }),
    time: d.toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    }),
  };
}

function shortDir(direction: string) {
  const d = direction.toLowerCase();
  if (d === "inbound") return "In";
  if (d === "outbound") return "Out";
  return direction.slice(0, 3);
}

function shortOutcome(
  status: string,
  outcome: string,
  extra?: { callbackClosureType?: string | null; callbackResolvedAgentName?: string | null; callbackAt?: string | null },
): string {
  if (outcome === "missed_by_agent" && extra?.callbackClosureType === "customer_reconnected") {
    return formatCallRecordOutcomeLabel({ outcome, status, ...extra });
  }
  const raw = (status || outcome || "").trim();
  if (!raw) return "—";
  const lower = raw.toLowerCase().replace(/_/g, " ");
  if (lower === "completed" || lower === "complete") return "Done";
  if (outcome === "missed_by_agent" || lower.includes("missed")) return "Missed";
  if (outcome === "connected" || lower === "connected") return "Conn.";
  if (lower.includes("failed") || lower === "no-answer" || lower === "no answer") return "No ans";
  if (lower.includes("busy")) return "Busy";
  if (lower.includes("after hours")) return "After hrs";
  if (lower.includes("ivr")) return "IVR";
  if (raw.length <= 10) return raw;
  return `${raw.slice(0, 9)}…`;
}

function TimelineBody({
  phone,
  onReview,
  onMapAgentPhone,
  canMapAgentPhones,
  onDial,
  canDial,
  dialBlockedReason,
  exotelPresenceByPhone,
}: {
  phone: string;
  onReview?: (call: { exotelId: string; hubAgentId: string | null; agentPhone: string | null }) => void;
  onMapAgentPhone?: (agentPhone: string) => void;
  canMapAgentPhones?: boolean;
  onDial?: (exotelId: string) => void;
  canDial?: boolean;
  dialBlockedReason?: string | null;
  exotelPresenceByPhone?: Map<string, PresenceAgent>;
}) {
  const [expandedRecordingId, setExpandedRecordingId] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["call-analytics-customer-timeline", phone],
    queryFn: () => api<TimelinePayload>(`/api/call-analytics/customer-timeline?phone=${encodeURIComponent(phone)}`),
    enabled: phone.replace(/\D/g, "").length >= 10,
    staleTime: STALE.operational,
  });

  if (q.isLoading) return <LoadingBlock page label="Loading customer timeline…" />;
  if (q.isError) return <p className="text-sm text-destructive p-4">{(q.error as Error).message}</p>;
  if (!q.data) return null;

  const s = q.data.summary;

  const statItems = [
    { label: "First seen", value: fmtShortDate(s.firstSeenAt) },
    { label: "Last contact", value: fmtShortDate(s.lastContactAt) },
    { label: "Total", value: formatNumber(s.totalCalls, 0) },
    { label: "In / Out", value: `${s.inbound} / ${s.outbound}` },
    { label: "Missed", value: String(s.missed) },
    { label: "Open", value: String(s.openCallbacks) },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 pt-0">
      <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-lg border bg-muted/15 px-3 py-2 text-xs">
        {statItems.map((item) => (
          <span key={item.label} className="tabular-nums">
            <span className="text-muted-foreground">{item.label}</span>{" "}
            <span className="font-medium text-foreground">{item.value}</span>
          </span>
        ))}
      </div>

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

      <div className="min-h-0">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">All calls</h4>
        <table className="w-full table-fixed border-collapse text-sm">
          <colgroup>
            <col className="w-[17%]" />
            <col className="w-[7%]" />
            <col className="w-[18%]" />
            <col className="w-[12%]" />
            <col className="w-[10%]" />
            <col className="w-[14%]" />
          </colgroup>
          <thead>
            <tr className="border-b text-left text-[10px] uppercase tracking-wide text-muted-foreground">
              <th className="px-1.5 py-1.5 font-semibold">When</th>
              <th className="px-1 py-1.5 font-semibold">Dir</th>
              <th className="px-1.5 py-1.5 font-semibold">Agent</th>
              <th className="px-1 py-1.5 font-semibold">Outcome</th>
              <th className="px-1 py-1.5 font-semibold">Talk</th>
              <th className="px-1 py-1.5 font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {q.data.calls.map((c) => {
              const when = fmtWhenTwoLines(c.startAt);
              const presence =
                c.agentPhone && exotelPresenceByPhone
                  ? exotelPresenceByPhone.get(c.agentPhone.replace(/\D/g, "").slice(-10))
                  : undefined;
              const recordingOpen = expandedRecordingId === c.exotelId;
              const showQa = Boolean(onReview && c.hubAgentId);
              return (
                <Fragment key={c.exotelId}>
                  <tr className="border-b border-border/40 align-top">
                    <td className="px-1.5 py-1.5 text-xs tabular-nums leading-snug">
                      <span className="block">{when.date}</span>
                      <span className="block text-muted-foreground">{when.time}</span>
                    </td>
                    <td className="px-1 py-1.5 text-xs">{shortDir(c.direction)}</td>
                    <td className="px-1.5 py-1.5 text-xs leading-snug break-words">
                      <span className="inline-flex items-center gap-1.5">
                        {liveAgentDot(presence)}
                        <span>{c.agentName ?? "—"}</span>
                      </span>
                      {!c.hubAgentId && c.agentPhone && canMapAgentPhones && onMapAgentPhone ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="link"
                          className="mt-0.5 h-auto justify-start p-0 text-[11px] text-amber-700 dark:text-amber-400"
                          onClick={() => onMapAgentPhone(c.agentPhone!)}
                        >
                          Map this number
                        </Button>
                      ) : null}
                    </td>
                    <td className="px-1 py-1.5 text-xs leading-snug" title={c.status || c.outcome}>
                      {shortOutcome(c.status, c.outcome, c)}
                    </td>
                    <td className="px-1.5 py-1.5 text-xs tabular-nums">{fmtDuration(c.talkTimeSec)}</td>
                    <td className="px-1 py-1.5">
                      <div className="flex items-center gap-0.5">
                        {c.recordingUrl && c.exotelId ? (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-8 shrink-0"
                            title={recordingOpen ? "Hide recording" : "Play recording"}
                            aria-label={recordingOpen ? "Hide recording" : "Play recording"}
                            onClick={() =>
                              setExpandedRecordingId((id) => (id === c.exotelId ? null : c.exotelId))
                            }
                          >
                            {recordingOpen ? <Pause className="size-4" /> : <Play className="size-4" />}
                          </Button>
                        ) : null}
                        {showQa ? (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-8 shrink-0"
                            title="QA review"
                            aria-label="QA review"
                            onClick={() =>
                              onReview!({
                                exotelId: c.exotelId,
                                hubAgentId: c.hubAgentId,
                                agentPhone: c.agentPhone,
                              })
                            }
                          >
                            <ClipboardCheck className="size-4" />
                          </Button>
                        ) : null}
                        {c.canDial && onDial ? (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-8 shrink-0"
                            disabled={!canDial}
                            title={!canDial ? dialBlockedReason ?? "Call back" : "Call back"}
                            aria-label="Call back"
                            onClick={() => onDial(c.exotelId)}
                          >
                            <Phone className="size-4" />
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                  {recordingOpen && c.exotelId ? (
                    <tr>
                      <td colSpan={6} className="p-0">
                        <TimelineInlineRecording exotelId={c.exotelId} expanded={recordingOpen} />
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Overrides default Sheet max-width (sm:max-w-sm) for a wide timeline drawer. */
const TIMELINE_SHEET_CLASS =
  "flex h-full max-w-none flex-col gap-0 border-l p-0 " +
  "!w-[90vw] sm:!max-w-[90vw] " +
  "xl:!w-[50vw] xl:!min-w-[640px] xl:!max-w-[960px]";

export function CustomerTimelineSheet({
  open,
  onOpenChange,
  phone,
  onReview,
  onMapAgentPhone,
  canMapAgentPhones,
  onDial,
  canDial,
  dialBlockedReason,
  exotelPresenceByPhone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  phone: string | null;
  onReview?: (call: { exotelId: string; hubAgentId: string | null; agentPhone: string | null }) => void;
  onMapAgentPhone?: (agentPhone: string) => void;
  canMapAgentPhones?: boolean;
  onDial?: (exotelId: string) => void;
  canDial?: boolean;
  dialBlockedReason?: string | null;
  exotelPresenceByPhone?: Map<string, PresenceAgent>;
}) {
  const digits = phone?.replace(/\D/g, "") ?? "";
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className={cn(TIMELINE_SHEET_CLASS)}>
        <SheetHeader className="shrink-0 border-b p-4 pr-12">
          <SheetTitle className="text-base leading-snug">
            Customer timeline{digits.length >= 10 ? ` · ${phone}` : ""}
          </SheetTitle>
        </SheetHeader>
        {digits.length >= 10 && phone ? (
          <TimelineBody
            phone={phone}
            onReview={onReview}
            onMapAgentPhone={onMapAgentPhone}
            canMapAgentPhones={canMapAgentPhones}
            onDial={onDial}
            canDial={canDial}
            dialBlockedReason={dialBlockedReason}
            exotelPresenceByPhone={exotelPresenceByPhone}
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