import { Fragment, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import { ErrorBlock, LoadingBlock, SectionHeader } from "@/components/bits";
import { CallbackContextPanel } from "@/components/call-analytics-callback-context";
import { CustomerPhoneButton } from "@/components/call-analytics-customer-timeline";
import {
  CallRecordingInlinePlayer,
  CallRecordingPlayButton,
} from "@/components/call-recording-inline-player";
import { HubCustomerDialIconButton } from "@/components/hub-customer-dial-button";
import { callbackDialButtonTitle } from "@/lib/callback-dial";
import { formatCallAnalyticsDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { formatCallRecordOutcomeLabel } from "@/lib/call-record-outcome";

type LogRow = {
  id: string;
  exotelId: string;
  customerPhone: string;
  direction: string;
  outcome: string;
  status: string;
  talkTimeSec: number;
  startAt: string;
  recordingUrl: string | null;
  teamCallback: boolean;
  callbackClosureType?: string | null;
  callbackResolvedAgentName?: string | null;
  callbackAt?: string | null;
  canDial: boolean;
  dialVia?: { callerId: string; label: string } | null;
};

function fmtDuration(sec: number) {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

function outcomeLabel(r: LogRow) {
  return formatCallRecordOutcomeLabel(r);
}

export function CallAnalyticsMyLogs({
  from,
  to,
  onDial,
  canDial,
  dialBlockedReason,
  dialInFlight,
  onOpenCustomerTimeline,
}: {
  from: string;
  to: string;
  onDial: (req: import("@/lib/callback-dial").CallbackDialRequest | string) => void;
  canDial: boolean;
  dialBlockedReason?: string | null;
  dialInFlight?: boolean;
  onOpenCustomerTimeline?: (phone: string) => void;
}) {
  const [filter, setFilter] = useState<"all" | "missed" | "connected" | "failed">("all");
  const [search, setSearch] = useState("");
  const [contextId, setContextId] = useState<string | null>(null);
  const [expandedRecordingId, setExpandedRecordingId] = useState<string | null>(null);

  const q = useQuery({
    queryKey: ["call-analytics-my-logs", from, to],
    queryFn: () =>
      api<{
        mapped: boolean;
        agentPhone: string | null;
        total: number;
        items: LogRow[];
      }>(`/api/call-analytics/me/call-logs?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&limit=200`),
    staleTime: STALE.operational,
  });

  const searchTrim = search.trim().toLowerCase();
  const searchDigits = searchTrim.replace(/\D/g, "");

  const filtered = useMemo(() => {
    let items = q.data?.items ?? [];
    if (filter !== "all") {
      items = items.filter((r) => {
        const st = (r.status || r.outcome).toLowerCase();
        if (filter === "missed") return r.outcome === "missed_by_agent" || st.includes("missed");
        if (filter === "connected") return st === "completed" || r.outcome === "connected" || r.talkTimeSec > 0;
        if (filter === "failed") return st === "failed" || st === "no-answer" || st === "busy" || st.includes("fail");
        return true;
      });
    }
    if (searchTrim.length < 2) return items;
    return items.filter((r) => {
      const phone = r.customerPhone.toLowerCase();
      const phoneDigits = phone.replace(/\D/g, "");
      if (searchDigits.length >= 4 && phoneDigits.includes(searchDigits)) return true;
      const st = `${r.status} ${r.outcome} ${r.direction}`.toLowerCase();
      return phone.includes(searchTrim) || st.includes(searchTrim);
    });
  }, [filter, q.data?.items, searchDigits, searchTrim]);

  if (q.isLoading) return <LoadingBlock page label="Loading your call logs…" />;
  if (q.isError) return <ErrorBlock message={(q.error as Error).message} />;

  return (
    <section className="space-y-3 rounded-lg border bg-card p-4">
      <hgroup className="flex flex-wrap items-end justify-between gap-2">
        <SectionHeader title="My call logs" className="mb-0" />
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="h-9 w-full min-w-[12rem] bg-card sm:w-[14rem]"
            placeholder="Search phone or status"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search my call logs"
          />
          <Select value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
            <SelectTrigger className="h-9 w-[11rem] bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All calls</SelectItem>
              <SelectItem value="missed">Missed</SelectItem>
              <SelectItem value="connected">Connected</SelectItem>
              <SelectItem value="failed">Failed / no answer</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </hgroup>

      {!q.data?.mapped ? (
        <p className="text-sm text-muted-foreground">
          Ask an admin to map your Exotel number. Showing legs linked to your Hub account when available (
          {q.data?.total ?? 0} in range).
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          {q.data.agentPhone} · {q.data.total} calls {from === to ? `on ${from}` : `${from} → ${to}`}
          {filter !== "all" || searchTrim.length >= 2 ? ` · showing ${filtered.length} filtered` : ""}
        </p>
      )}

      {filtered.length ? (
        <div className="overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="px-2 py-2">Time (IST)</th>
                <th className="px-2 py-2">Customer</th>
                <th className="px-2 py-2">Direction</th>
                <th className="px-2 py-2">Status</th>
                <th className="px-2 py-2">Talk</th>
                <th className="px-2 py-2">Recording</th>
                <th className="px-2 py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const missedOpen = r.outcome === "missed_by_agent" && !r.teamCallback;
                const playOpen = expandedRecordingId === r.exotelId;
                const hasRecording = Boolean(r.recordingUrl?.trim());
                return (
                  <Fragment key={r.id}>
                    <tr
                      className={cn(
                        "border-b border-border/40",
                        missedOpen && "bg-destructive/5",
                      )}
                    >
                      <td className="px-2 py-2 whitespace-nowrap tabular-nums text-xs">
                        {formatCallAnalyticsDateTime(r.startAt)}
                      </td>
                      <td className="px-2 py-2">
                        {onOpenCustomerTimeline ? (
                          <CustomerPhoneButton phone={r.customerPhone} onOpenTimeline={onOpenCustomerTimeline} />
                        ) : (
                          <span className="font-mono text-xs">{r.customerPhone}</span>
                        )}
                      </td>
                      <td className="px-2 py-2 capitalize">{r.direction}</td>
                      <td className="px-2 py-2 capitalize">{outcomeLabel(r)}</td>
                      <td className="px-2 py-2 tabular-nums">{fmtDuration(r.talkTimeSec)}</td>
                      <td className="px-2 py-2">
                        {r.exotelId ? (
                          <CallRecordingPlayButton
                            exotelId={r.exotelId}
                            hasRecording={hasRecording}
                            expanded={playOpen}
                            onToggle={() => setExpandedRecordingId(playOpen ? null : r.exotelId)}
                          />
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex flex-wrap items-center gap-0.5">
                          <HubCustomerDialIconButton
                            customerPhone={r.customerPhone}
                            dialBlockedReason={dialBlockedReason}
                            disabled={!canDial}
                          />
                          {r.canDial ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 gap-1"
                              disabled={!canDial || dialInFlight}
                              title={callbackDialButtonTitle(r.dialVia, {
                                blocked: !canDial ? dialBlockedReason ?? undefined : undefined,
                              })}
                              onClick={() =>
                                onDial({
                                  exotelId: r.exotelId,
                                  customerPhone: r.customerPhone,
                                  dialVia: r.dialVia,
                                })
                              }
                            >
                              <Phone className="size-3" /> Call
                            </Button>
                          ) : null}
                          {r.exotelId ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 text-xs"
                              onClick={() => setContextId(contextId === r.exotelId ? null : r.exotelId)}
                            >
                              Context
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                    {r.exotelId ? (
                      <CallRecordingInlinePlayer
                        exotelId={r.exotelId}
                        open={playOpen}
                        colSpan={7}
                        onToggle={() => setExpandedRecordingId(null)}
                      />
                    ) : null}
                    {r.exotelId && contextId === r.exotelId ? (
                      <tr>
                        <td colSpan={7} className="px-2 pb-2">
                          <CallbackContextPanel exotelId={r.exotelId} open />
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No calls in this range for your number.</p>
      )}
    </section>
  );
}