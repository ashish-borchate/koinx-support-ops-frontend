import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X, Settings2 } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  formatAgentDayClockRangeIst,
  formatAgentDayDateIst,
  formatAhtLabel,
  formatDurationSeconds,
  formatEstTicketLabel,
  formatPresenceDuration,
} from "@/lib/format-agent-day";
import { AgentDayEventLog, AgentDayTimeline } from "@/components/agent-day/agent-day-timeline";
import { FreshdeskTicketLink } from "@/lib/freshdesk-ticket";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

type AgentDayPayload = {
  agentName: string;
  dateIst: string;
  status: "live" | "final";
  shift: { display: string | null; start: string | null; end: string | null };
  tiles: {
    loggedInMinutes: number;
    availableMinutes: number;
    breakMinutes: number;
    awayMinutes?: number;
    ticketTimeSeconds: number;
    ahtSeconds?: number;
    estimateSeconds?: number;
    callTimeSeconds: number;
    accountedPct: number | null;
    idleGapCount: number;
    idleGapMinutes: number;
    hasPresenceData?: boolean;
  };
  ticketWork?: Array<{
    ticketFreshdeskId: number;
    displayId: number | null;
    subject: string;
    ahtSeconds: number;
    estimateSeconds: number;
    replies: number;
    notes: number;
    resolves: number;
  }>;
  presenceTimeline: Parameters<typeof AgentDayTimeline>[0]["presenceTimeline"];
  ticketTimers: Parameters<typeof AgentDayTimeline>[0]["ticketTimers"];
  estimateWorkBlocks?: Parameters<typeof AgentDayTimeline>[0]["estimateWorkBlocks"];
  callBlocks: Parameters<typeof AgentDayTimeline>[0]["callBlocks"];
  idleGaps: Parameters<typeof AgentDayTimeline>[0]["idleGaps"];
  flags: string[];
  events: Parameters<typeof AgentDayEventLog>[0]["events"];
  settings: { idleGapMinutes: number };
};

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border bg-card p-3 shadow-sm">
      <p className="truncate text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums leading-tight">{value}</p>
      {sub ? <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

export function AgentDayAgentSheet({
  agentId,
  dateIst,
  open,
  onOpenChange,
  onDateChange,
}: {
  agentId: string | null;
  dateIst: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDateChange: (dateIst: string) => void;
}) {
  const { can } = useAuth();
  const canTeam = can("agent_day.view_team");
  const [eventFilter, setEventFilter] = useState("all");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [idleDraft, setIdleDraft] = useState(20);
  const [estReply, setEstReply] = useState(4);
  const [estNote, setEstNote] = useState(2);
  const [estResolve, setEstResolve] = useState(3);
  const qc = useQueryClient();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  const dayQ = useQuery({
    queryKey: ["agent-day", agentId, dateIst],
    enabled: open && Boolean(agentId),
    queryFn: () => api<AgentDayPayload>(`/api/agent-day/${agentId}?dateIst=${encodeURIComponent(dateIst)}`),
  });

  const settingsQ = useQuery({
    queryKey: ["agent-day-settings"],
    queryFn: () =>
      api<{
        idleGapMinutes: number;
        estimateMinutesPerReply: number;
        estimateMinutesPerNote: number;
        estimateMinutesPerResolve: number;
      }>("/api/agent-day/settings"),
    enabled: open && canTeam,
  });

  const saveSettings = useMutation({
    mutationFn: (body: {
      idleGapMinutes: number;
      estimateMinutesPerReply: number;
      estimateMinutesPerNote: number;
      estimateMinutesPerResolve: number;
    }) => api("/api/agent-day/settings", { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["agent-day"] });
      setSettingsOpen(false);
    },
  });

  const payload = dayQ.data;
  const idleGapMinutes = settingsQ.data?.idleGapMinutes ?? payload?.settings.idleGapMinutes ?? 20;
  const ticketRows = payload?.ticketWork?.length ? payload.ticketWork : [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className={cn(
          "flex w-[min(100vw,60vw)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[60vw]",
          "data-[state=open]:duration-300",
        )}
        data-testid="agent-day-agent-sheet"
      >
        <StickyHeader
          agentName={payload?.agentName}
          shift={payload?.shift.display}
          dateIst={dateIst}
          status={payload?.status}
          onDateChange={onDateChange}
          onClose={() => onOpenChange(false)}
          canTeam={canTeam}
          onSettings={() => {
            setIdleDraft(idleGapMinutes);
            setEstReply(settingsQ.data?.estimateMinutesPerReply ?? 4);
            setEstNote(settingsQ.data?.estimateMinutesPerNote ?? 2);
            setEstResolve(settingsQ.data?.estimateMinutesPerResolve ?? 3);
            setSettingsOpen((v) => !v);
          }}
        />

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 print:p-4">
          {settingsOpen && canTeam ? (
            <div className="mb-4 rounded-lg border bg-card p-4">
              <p className="text-sm font-medium">Idle gap threshold (minutes)</p>
              <input
                type="number"
                min={5}
                max={120}
                className="mt-2 h-9 w-24 rounded-md border px-2"
                value={idleDraft}
                onChange={(e) => setIdleDraft(Number(e.target.value))}
              />
              <p className="mt-4 text-sm font-medium">Est. ticket work weights (minutes)</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                <input type="number" className="h-9 rounded-md border px-2" value={estReply} onChange={(e) => setEstReply(Number(e.target.value))} aria-label="Minutes per reply" />
                <input type="number" className="h-9 rounded-md border px-2" value={estNote} onChange={(e) => setEstNote(Number(e.target.value))} aria-label="Minutes per note" />
                <input type="number" className="h-9 rounded-md border px-2" value={estResolve} onChange={(e) => setEstResolve(Number(e.target.value))} aria-label="Minutes per resolve" />
              </div>
              <Button
                size="sm"
                className="mt-3"
                disabled={saveSettings.isPending}
                onClick={() =>
                  saveSettings.mutate({
                    idleGapMinutes: idleDraft,
                    estimateMinutesPerReply: estReply,
                    estimateMinutesPerNote: estNote,
                    estimateMinutesPerResolve: estResolve,
                  })
                }
              >
                Save settings
              </Button>
            </div>
          ) : null}

          {dayQ.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading day…</p>
          ) : payload ? (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                <Tile label="Logged in" value={formatPresenceDuration(payload.tiles.loggedInMinutes, payload.tiles.hasPresenceData)} />
                <Tile label="Available" value={formatPresenceDuration(payload.tiles.availableMinutes, payload.tiles.hasPresenceData)} />
                <Tile label="Away" value={formatPresenceDuration(payload.tiles.awayMinutes ?? payload.tiles.breakMinutes, payload.tiles.hasPresenceData)} />
                <Tile
                  label="Time on ticket screen (AHT)"
                  value={formatAhtLabel(payload.tiles.ahtSeconds ?? 0)}
                  sub="Freshdesk stopwatch"
                />
                <Tile
                  label="Est. ticket work"
                  value={formatEstTicketLabel(payload.tiles.estimateSeconds ?? 0)}
                  sub="est. from activity"
                />
                <Tile label="Call time" value={formatDurationSeconds(payload.tiles.callTimeSeconds)} sub="Talk + 2m wrap" />
                <Tile label="Accounted %" value={payload.tiles.accountedPct != null ? `${payload.tiles.accountedPct}%` : "—"} sub="Uses higher of AHT & est." />
                <Tile label="Idle gaps" value={String(payload.tiles.idleGapCount)} sub={payload.tiles.idleGapMinutes ? `${payload.tiles.idleGapMinutes}m` : undefined} />
              </div>

              {payload.flags.length ? (
                <ul className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
                  {payload.flags.map((f) => (
                    <li key={f}>• {f}</li>
                  ))}
                </ul>
              ) : null}

              <section className="space-y-2 rounded-xl border bg-card p-3">
                <h2 className="text-sm font-semibold">Timeline</h2>
                <AgentDayTimeline
                  dateIst={payload.dateIst}
                  status={payload.status}
                  shiftStart={payload.shift.start}
                  shiftEnd={payload.shift.end}
                  presenceTimeline={payload.presenceTimeline}
                  ticketTimers={payload.ticketTimers}
                  estimateWorkBlocks={payload.estimateWorkBlocks}
                  callBlocks={payload.callBlocks}
                  idleGaps={payload.idleGaps}
                  eventMarks={payload.events.filter((e) => ["reply", "note", "resolved", "assigned"].includes(e.type))}
                />
              </section>

              {payload.idleGaps.length ? (
                <section>
                  <h2 className="text-sm font-semibold">Idle gaps</h2>
                  <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
                    {payload.idleGaps.map((g, i) => (
                      <li key={i}>
                        {g.minutes}m · {formatAgentDayClockRangeIst(g.start, g.end)}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <section>
                <h2 className="text-sm font-semibold">Tickets</h2>
                <div className="mt-2 overflow-x-auto rounded-lg border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 text-left text-xs">
                      <tr>
                        <th className="p-2">Ticket</th>
                        <th className="p-2">Subject</th>
                        <th className="p-2">Replies</th>
                        <th className="p-2">Notes</th>
                        <th className="p-2">AHT</th>
                        <th className="p-2">Est.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ticketRows.map((t) => (
                        <tr key={t.ticketFreshdeskId} className="border-t">
                          <td className="p-2">
                            <FreshdeskTicketLink ticketRef={t.displayId ?? t.ticketFreshdeskId} />
                          </td>
                          <td className="max-w-[200px] truncate p-2">{t.subject || "—"}</td>
                          <td className="p-2 tabular-nums">{t.replies || "—"}</td>
                          <td className="p-2 tabular-nums">{t.notes || "—"}</td>
                          <td className="p-2 tabular-nums">{formatAhtLabel(t.ahtSeconds)}</td>
                          <td className="p-2 tabular-nums">{formatEstTicketLabel(t.estimateSeconds)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section>
                <h2 className="text-sm font-semibold">Calls</h2>
                <ul className="mt-1 space-y-1 text-sm">
                  {(payload.callBlocks as { id: string; direction: string; startAt: string; talkSeconds: number }[]).map((c) => (
                    <li key={c.id}>
                      {formatAgentDayClockRangeIst(c.startAt, new Date(new Date(c.startAt).getTime() + c.talkSeconds * 1000).toISOString())} · {c.direction} · {formatDurationSeconds(c.talkSeconds)}
                    </li>
                  ))}
                </ul>
              </section>

              <section>
                <h2 className="mb-2 text-sm font-semibold">Event log</h2>
                <AgentDayEventLog events={payload.events} filter={eventFilter} onFilter={setEventFilter} />
              </section>
            </div>
          ) : (
            <p className="text-sm text-destructive">Could not load this day.</p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function StickyHeader({
  agentName,
  shift,
  dateIst,
  status,
  onDateChange,
  onClose,
  canTeam,
  onSettings,
}: {
  agentName?: string;
  shift?: string | null;
  dateIst: string;
  status?: "live" | "final";
  onDateChange: (d: string) => void;
  onClose: () => void;
  canTeam: boolean;
  onSettings: () => void;
}) {
  return (
    <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b bg-background/95 px-4 py-3 backdrop-blur">
      <div className="min-w-0 flex-1">
        <p className="text-lg font-semibold leading-tight">{agentName || "Agent"}</p>
        <p className="text-xs text-muted-foreground">
          {shift || "Shift"} · {formatAgentDayDateIst(dateIst)}
          {status ? (
            <span className={cn("ml-2 rounded-full px-2 py-0.5", status === "live" ? "bg-emerald-500/15 text-emerald-700" : "bg-muted")}>
              {status === "live" ? "Live" : "Final"}
            </span>
          ) : null}
        </p>
      </div>
      <input
        type="date"
        className="h-9 rounded-md border bg-background px-2 text-sm"
        value={dateIst}
        onChange={(e) => onDateChange(e.target.value)}
      />
      {canTeam ? (
        <Button type="button" variant="outline" size="icon" className="h-9 w-9" title="Settings" onClick={onSettings}>
          <Settings2 className="h-4 w-4" />
        </Button>
      ) : null}
      <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => window.print()}>
        Export PDF
      </Button>
      <Button type="button" variant="ghost" size="icon" className="h-9 w-9" aria-label="Close" onClick={onClose}>
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
}