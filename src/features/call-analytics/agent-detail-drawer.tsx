import { Fragment, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DataRefreshShell, LoadingBlock } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { CallAnalyticsDateControl } from "@/features/call-analytics/call-analytics-date-control";
import { ExotelPresenceTimeline } from "@/features/call-analytics/exotel-presence-timeline";
import { HUB_DRAWER_CLASS } from "@/lib/hub-layout";
import { formatCallAnalyticsDateTime, formatNumber } from "@/lib/format";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { cn } from "@/lib/utils";
import { CI } from "@/lib/call-intelligence-colors";
import { CALL_ANALYTICS_TABLE_TOOLTIPS, CALL_ANALYTICS_TEAM_TOOLTIPS } from "@/lib/call-analytics-tooltips";
import type { CallAnalyticsDatePreset } from "@/lib/call-analytics-date-range";
import { calendarDateIst } from "@/lib/ist-date";
import { addDays } from "@/lib/format";
import { metricLabelWithRange } from "@/lib/call-analytics-range-labels";
import { HubCustomerDialIconButton } from "@/components/hub-customer-dial-button";
import {
  CallRecordingInlinePlayer,
  CallRecordingPlayButton,
} from "@/components/call-recording-inline-player";

type AgentRow = {
  agentPhone: string;
  agentName: string;
  inboundAnswerRate: number | null;
  openCallbacks: number;
  callbacksByAgent: number;
  callsReceived: number;
  callsAnswered: number;
  outbound: number;
  outboundConnectRate: number | null;
  missed: number;
  missedClosedByTeammate?: number;
  avgTimeToCallbackSec: number | null;
  avgTalkTimeSec: number | null;
  callbacksAssignedToday?: number;
  callbacksDoneWithinSlaPct?: number | null;
  callbackSlaMisses?: number;
  callbacksReturned?: number;
  totalCalls?: number;
  shortCalls?: number;
  longestCallSec?: number | null;
};

const ANSWER_RATE_TOOLTIP =
  "Answered inbound calls divided by received (answered + missed). Shows — when none were received or every received call was missed.";

function fmtRate(v: number | null | undefined) {
  return v != null ? `${formatNumber(v, 1)}%` : "—";
}

function fmtInboundAnswerRate(agent: AgentRow) {
  if (agent.callsReceived === 0 || agent.callsAnswered === 0) return "—";
  return fmtRate(agent.inboundAnswerRate);
}

function fmtOutboundRate(agent: AgentRow) {
  if (agent.outbound === 0) return "—";
  return fmtRate(agent.outboundConnectRate);
}

function fmtDuration(sec: number | null | undefined) {
  if (sec == null) return "—";
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s ? `${m}m ${s}s` : `${m}m`;
}

function callStatusTone(status: string): keyof typeof CI | undefined {
  const s = status.toLowerCase();
  if (s.includes("completed") || s === "connected") return "answered";
  if (s.includes("missed")) return "missed";
  if (s.includes("failed") || s.includes("busy") || s.includes("no-answer")) return "openOverdue";
  return undefined;
}

function CallStatusChip({ status }: { status: string }) {
  const tone = callStatusTone(status);
  const t = tone ? CI[tone] : null;
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium capitalize",
        t ? `${t.bg} ${t.text}` : "bg-muted text-muted-foreground",
      )}
    >
      {status || "—"}
    </span>
  );
}

function MiniTile({
  label,
  value,
  tone,
  onClick,
  hint,
}: {
  label: string;
  value: string;
  tone?: keyof typeof CI;
  onClick?: () => void;
  hint?: string;
}) {
  const t = tone ? CI[tone] : null;
  const inner = (
    <div
      className={cn(
        "rounded-lg border bg-muted/20 px-2 py-2",
        t && `border-t-2 ${t.border}`,
        onClick && "hover:ring-2 hover:ring-primary/20",
      )}
      title={hint}
    >
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums">{value}</p>
    </div>
  );
  return onClick ? (
    <button type="button" className="text-left" onClick={onClick}>
      {inner}
    </button>
  ) : (
    inner
  );
}

function HeroMini({
  label,
  value,
  tone,
  onClick,
  hint,
}: {
  label: string;
  value: string;
  tone: keyof typeof CI;
  onClick?: () => void;
  hint?: string;
}) {
  const t = CI[tone];
  const inner = (
    <div
      className={cn(
        "min-w-0 rounded-xl border border-t-[3px] bg-card p-3",
        t.border,
        onClick && "cursor-pointer hover:ring-2 hover:ring-primary/25",
      )}
      title={hint}
    >
      <p className="truncate text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn("mt-1 truncate text-2xl font-semibold tabular-nums leading-none", t.text)}>{value}</p>
    </div>
  );
  return onClick ? (
    <button type="button" className="min-w-0 text-left" onClick={onClick}>
      {inner}
    </button>
  ) : (
    inner
  );
}

export function AgentDetailDrawer({
  agent,
  from,
  to,
  open,
  onOpenChange,
  openDrill,
  canDial,
  dialBlockedReason,
}: {
  agent: AgentRow | null;
  from: string;
  to: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  openDrill: (
    key: string,
    title: string,
    extra?: { agentPhone?: string; hour?: number; chartDate?: string },
  ) => void;
  canDial?: boolean;
  dialBlockedReason?: string | null;
}) {
  const phone = agent?.agentPhone ?? "";
  const [callsFrom, setCallsFrom] = useState(from);
  const [callsTo, setCallsTo] = useState(to);
  const [callsPreset, setCallsPreset] = useState<CallAnalyticsDatePreset>("custom");
  const [callStatus, setCallStatus] = useState("all");
  const [callDirection, setCallDirection] = useState("all");
  const [callSearch, setCallSearch] = useState("");
  const [expandedRecordingId, setExpandedRecordingId] = useState<string | null>(null);
  const todayIst = calendarDateIst();
  const [presenceFrom, setPresenceFrom] = useState(todayIst);
  const [presenceTo, setPresenceTo] = useState(todayIst);
  const [presencePreset, setPresencePreset] = useState<CallAnalyticsDatePreset>("today");

  const clampPresenceRange = (f: string, t: string) => {
    const today = calendarDateIst();
    let fromIst = f;
    let toIst = t;
    if (toIst > today) toIst = today;
    if (fromIst > toIst) fromIst = toIst;
    const minFrom = addDays(toIst, -6);
    if (fromIst < minFrom) fromIst = minFrom;
    return { from: fromIst, to: toIst };
  };

  useEffect(() => {
    if (open) {
      setCallsFrom(from);
      setCallsTo(to);
      setCallsPreset("custom");
      const p = clampPresenceRange(todayIst, todayIst);
      setPresenceFrom(p.from);
      setPresenceTo(p.to);
      setPresencePreset("today");
    }
  }, [open, from, to, todayIst]);

  const callsQueryParams = useMemo(() => {
    const p = new URLSearchParams({
      from: callsFrom,
      to: callsTo,
      agentPhone: phone,
      limit: "80",
    });
    if (callDirection !== "all") p.set("direction", callDirection);
    if (callStatus !== "all") p.set("status", callStatus);
    if (callSearch.trim()) p.set("search", callSearch.trim());
    return p.toString();
  }, [callDirection, callSearch, callsFrom, callsTo, callStatus, phone]);

  const logsQ = useQuery({
    queryKey: ["call-analytics-agent-day-calls", callsQueryParams],
    queryFn: () =>
      api<{
        total: number;
        items: Array<{
          startAt: string;
          direction: string;
          customerPhone: string;
          status: string;
          talkTimeSec: number;
          exotelId: string;
          recordingUrl: string | null;
        }>;
      }>(
        `/api/call-analytics/calls?${callsQueryParams}`,
      ),
    enabled: open && Boolean(phone),
    staleTime: STALE.operational,
  });

  const presenceQ = useQuery({
    queryKey: ["call-analytics-presence-history", phone, presenceFrom, presenceTo],
    queryFn: () =>
      api<{ days: Array<Parameters<typeof ExotelPresenceTimeline>[0]["days"][number]> }>(
        `/api/call-analytics/presence/history?from=${presenceFrom}&to=${presenceTo}&agentPhone=${encodeURIComponent(phone)}`,
      ),
    enabled: open && Boolean(phone),
    staleTime: STALE.operational,
  });

  const rangeSuffixLabels = useMemo(
  () => ({
      assigned: metricLabelWithRange("Assigned", from, to),
      received: metricLabelWithRange("Received", from, to),
      answered: metricLabelWithRange("Answered", from, to),
      outbound: metricLabelWithRange("Outbound", from, to),
      missed: metricLabelWithRange("Missed", from, to),
      openCallbacks: metricLabelWithRange("Open callbacks", from, to),
      callbacksDone: metricLabelWithRange("CB done", from, to),
      closedByTeammate: metricLabelWithRange("Closed by teammate", from, to),
      returned: metricLabelWithRange("Returned to queue", from, to),
      slaMisses: metricLabelWithRange("SLA misses", from, to),
    }),
    [from, to],
  );

  if (!agent) return null;
  const ap = agent.agentPhone;
  const callCount = logsQ.data?.total ?? logsQ.data?.items.length ?? 0;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className={cn(HUB_DRAWER_CLASS, "overflow-y-auto p-0")}>
        <div className="p-6">
          <SheetHeader className="mb-4 text-left">
            <SheetTitle>{agent.agentName}</SheetTitle>
          </SheetHeader>
          <div className="grid gap-3 sm:grid-cols-3">
            <HeroMini
              label="Answer rate"
              value={fmtInboundAnswerRate(agent)}
              tone="answered"
              hint={ANSWER_RATE_TOOLTIP}
              onClick={() => openDrill("agent_calls_answered", "Inbound answered", { agentPhone: ap })}
            />
            <HeroMini
              label={rangeSuffixLabels.openCallbacks}
              value={formatNumber(agent.openCallbacks, 0)}
              tone="openOverdue"
              onClick={() => openDrill("agent_open_callbacks", "Open callbacks", { agentPhone: ap })}
            />
            <HeroMini
              label={rangeSuffixLabels.callbacksDone}
              value={formatNumber(agent.callbacksByAgent, 0)}
              tone="callbackDone"
              onClick={() => openDrill("agent_callbacks_by_agent", "Callbacks done", { agentPhone: ap })}
            />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-6">
            <MiniTile label={rangeSuffixLabels.received} value={String(agent.callsReceived)} tone="answered" onClick={() => openDrill("agent_calls_received", "Received", { agentPhone: ap })} />
            <MiniTile label={rangeSuffixLabels.answered} value={String(agent.callsAnswered)} tone="answered" onClick={() => openDrill("agent_calls_answered", "Answered", { agentPhone: ap })} />
            <MiniTile label={rangeSuffixLabels.outbound} value={String(agent.outbound)} tone="ivr" onClick={() => openDrill("agent_outbound", "Outbound", { agentPhone: ap })} />
            <MiniTile label="Outbound rate" value={fmtOutboundRate(agent)} hint={CALL_ANALYTICS_TEAM_TOOLTIPS.outboundAnswerRate} />
            <MiniTile label={rangeSuffixLabels.missed} value={String(agent.missed)} tone="missed" onClick={() => openDrill("agent_missed", "Missed", { agentPhone: ap })} />
            <MiniTile
              label={rangeSuffixLabels.closedByTeammate}
              value={String(agent.missedClosedByTeammate ?? 0)}
              tone="customerResolved"
              hint={CALL_ANALYTICS_TEAM_TOOLTIPS.missedClosedByTeammate}
            />
            <MiniTile label="Avg time to CB" value={fmtDuration(agent.avgTimeToCallbackSec)} tone="callbackDone" />
            <MiniTile label="Avg talk" value={fmtDuration(agent.avgTalkTimeSec)} />
            <MiniTile
              label={rangeSuffixLabels.assigned}
              value={String(agent.callbacksAssignedToday ?? 0)}
              hint={CALL_ANALYTICS_TABLE_TOOLTIPS.assignedToday}
            />
            <MiniTile
              label="SLA %"
              value={agent.callbacksDoneWithinSlaPct != null ? `${agent.callbacksDoneWithinSlaPct}%` : "—"}
              hint={CALL_ANALYTICS_TABLE_TOOLTIPS.slaPct}
            />
            <MiniTile label={rangeSuffixLabels.slaMisses} value={String(agent.callbackSlaMisses ?? 0)} tone="missed" hint={CALL_ANALYTICS_TABLE_TOOLTIPS.slaMisses} />
            <MiniTile
              label={rangeSuffixLabels.returned}
              value={String(agent.callbacksReturned ?? 0)}
              hint={CALL_ANALYTICS_TABLE_TOOLTIPS.returned}
            />
          </div>

          <div className="mt-6 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Exotel presence</p>
              <CallAnalyticsDateControl
                from={presenceFrom}
                to={presenceTo}
                preset={presencePreset}
                onPresetChange={(p) => {
                  setPresencePreset(p);
                  if (p === "today") {
                    const c = clampPresenceRange(todayIst, todayIst);
                    setPresenceFrom(c.from);
                    setPresenceTo(c.to);
                  } else if (p === "yesterday") {
                    const y = addDays(todayIst, -1);
                    const c = clampPresenceRange(y, y);
                    setPresenceFrom(c.from);
                    setPresenceTo(c.to);
                  }
                }}
                onRangeApply={(f, t) => {
                  const c = clampPresenceRange(f, t);
                  setPresenceFrom(c.from);
                  setPresenceTo(c.to);
                  setPresencePreset("custom");
                }}
              />
            </div>
            <p className="text-[10px] text-muted-foreground">Up to 7 days · days without data are hidden</p>
            <ExotelPresenceTimeline days={presenceQ.data?.days ?? []} loading={presenceQ.isLoading} />
          </div>

          <div className="mt-6">
            <p className="mb-2 text-sm font-semibold">Calls in range</p>
            <PageCallsFilters
              callsFrom={callsFrom}
              callsTo={callsTo}
              callsPreset={callsPreset}
              onRangeApply={(f, t) => {
                setCallsFrom(f);
                setCallsTo(t);
                setCallsPreset("custom");
              }}
              onPresetChange={setCallsPreset}
              callStatus={callStatus}
              setCallStatus={setCallStatus}
              callDirection={callDirection}
              setCallDirection={setCallDirection}
              callSearch={callSearch}
              setCallSearch={setCallSearch}
              callCount={callCount}
            />
            <DataRefreshShell refreshing={logsQ.isFetching && Boolean(logsQ.data)}>
              {logsQ.isLoading ? <LoadingBlock label="Loading calls…" /> : null}
              {logsQ.data?.items.length ? (
                <div className="overflow-auto rounded-lg border">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b bg-muted/30 text-left text-muted-foreground">
                        <th className="px-2 py-2">When</th>
                        <th className="px-2 py-2">Dir</th>
                        <th className="px-2 py-2">Customer</th>
                        <th className="px-2 py-2">Status</th>
                        <th className="px-2 py-2">Talk</th>
                        <th className="px-2 py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {logsQ.data.items.map((r, i) => {
                        const playOpen = expandedRecordingId === r.exotelId;
                        const hasRecording = Boolean(r.recordingUrl?.trim());
                        return (
                          <Fragment key={`${r.exotelId || r.startAt}-${i}`}>
                            <tr className="border-b border-border/40">
                              <td className="px-2 py-1.5 tabular-nums whitespace-nowrap">
                                {formatCallAnalyticsDateTime(r.startAt)}
                              </td>
                              <td className="px-2 py-1.5 capitalize">{r.direction}</td>
                              <td className="px-2 py-1.5 font-mono">{r.customerPhone}</td>
                              <td className="px-2 py-1.5">
                                <CallStatusChip status={r.status} />
                              </td>
                              <td className="px-2 py-1.5 tabular-nums">{fmtDuration(r.talkTimeSec)}</td>
                              <td className="px-2 py-1.5 text-right">
                                <span className="inline-flex items-center justify-end gap-0.5">
                                  {r.exotelId ? (
                                    <CallRecordingPlayButton
                                      exotelId={r.exotelId}
                                      hasRecording={hasRecording}
                                      expanded={playOpen}
                                      onToggle={() =>
                                        setExpandedRecordingId(playOpen ? null : r.exotelId)
                                      }
                                    />
                                  ) : null}
                                  <HubCustomerDialIconButton
                                    customerPhone={r.customerPhone}
                                    dialBlockedReason={dialBlockedReason}
                                    disabled={!canDial}
                                  />
                                </span>
                              </td>
                            </tr>
                            {r.exotelId ? (
                              <CallRecordingInlinePlayer
                                key={`play-${r.exotelId}`}
                                exotelId={r.exotelId}
                                open={playOpen}
                                onToggle={() => setExpandedRecordingId(null)}
                              />
                            ) : null}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No calls in this range.</p>
              )}
            </DataRefreshShell>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => openDrill("agent_total_calls", "All calls", { agentPhone: ap })}
          >
            Open full drill-down
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function PageCallsFilters({
  callsFrom,
  callsTo,
  callsPreset,
  onRangeApply,
  onPresetChange,
  callStatus,
  setCallStatus,
  callDirection,
  setCallDirection,
  callSearch,
  setCallSearch,
  callCount,
}: {
  callsFrom: string;
  callsTo: string;
  callsPreset: CallAnalyticsDatePreset;
  onRangeApply: (from: string, to: string) => void;
  onPresetChange: (p: CallAnalyticsDatePreset) => void;
  callStatus: string;
  setCallStatus: (v: string) => void;
  callDirection: string;
  setCallDirection: (v: string) => void;
  callSearch: string;
  setCallSearch: (v: string) => void;
  callCount: number;
}) {
  return (
    <div className="mb-2 flex flex-wrap items-end gap-2">
      <CallAnalyticsDateControl
        preset={callsPreset}
        from={callsFrom}
        to={callsTo}
        onPresetChange={onPresetChange}
        onRangeApply={onRangeApply}
      />
      <Select value={callStatus} onValueChange={setCallStatus}>
        <SelectTrigger className="h-9 w-[9.5rem] bg-card text-xs" aria-label="Filter by status">
          <SelectValue placeholder="Status" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All statuses</SelectItem>
          <SelectItem value="completed">Completed</SelectItem>
          <SelectItem value="missed-call">Missed call</SelectItem>
          <SelectItem value="failed">Failed</SelectItem>
          <SelectItem value="busy">Busy</SelectItem>
          <SelectItem value="no-answer">No answer</SelectItem>
        </SelectContent>
      </Select>
      <Select value={callDirection} onValueChange={setCallDirection}>
        <SelectTrigger className="h-9 w-[8.5rem] bg-card text-xs" aria-label="Filter by direction">
          <SelectValue placeholder="Direction" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All directions</SelectItem>
          <SelectItem value="inbound">Inbound</SelectItem>
          <SelectItem value="outbound">Outbound</SelectItem>
        </SelectContent>
      </Select>
      <Input
        value={callSearch}
        onChange={(e) => setCallSearch(e.target.value)}
        placeholder="Number search…"
        className="h-9 min-w-[8rem] flex-1 bg-card"
        aria-label="Search customer or agent number"
      />
      <p className="text-xs text-muted-foreground tabular-nums">{callCount} calls</p>
    </div>
  );
}