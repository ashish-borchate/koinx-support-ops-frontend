import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  formatAgentDayClockRangeIst,
  formatAgentDayDateIst,
  formatDurationSeconds,
  formatPresenceDuration,
  formatTicketTimeDisplay,
} from "@/lib/format-agent-day";
import { AGENT_DAY_TEAM_PATH } from "@/lib/agent-day-paths";
import { AgentDayEventLog, AgentDayTimeline } from "@/components/agent-day/agent-day-timeline";
import { FreshdeskTicketLink } from "@/lib/freshdesk-ticket";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Settings2 } from "lucide-react";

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
    ticketTimeSource?: "timer" | "estimate" | "none";
    ticketTimerSeconds?: number;
    callTimeSeconds: number;
    accountedPct: number | null;
    idleGapCount: number;
    idleGapMinutes: number;
    hasPresenceData?: boolean;
  };
  output?: {
    replies: number;
    notes: number;
    assigns: number;
    resolves: number;
    ticketsTouched: number;
  };
  presenceTimeline: Parameters<typeof AgentDayTimeline>[0]["presenceTimeline"];
  ticketTimers: Parameters<typeof AgentDayTimeline>[0]["ticketTimers"];
  callBlocks: Parameters<typeof AgentDayTimeline>[0]["callBlocks"];
  idleGaps: Parameters<typeof AgentDayTimeline>[0]["idleGaps"];
  flags: string[];
  events: Parameters<typeof AgentDayEventLog>[0]["events"];
  settings: {
    idleGapMinutes: number;
    ticketEstimate?: { minutesPerReply: number; minutesPerNote: number; minutesPerResolve: number };
  };
};

function todayIst() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {sub ? <p className="mt-1 text-xs text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

export function AgentDayDetailPage() {
  const { agentId } = useParams<{ agentId: string }>();
  const [search, setSearch] = useSearchParams();
  const dateIst = search.get("date") || todayIst();
  const { can } = useAuth();
  const canTeam = can("agent_day.view_team");
  const [eventFilter, setEventFilter] = useState("all");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [idleDraft, setIdleDraft] = useState(20);
  const [estReply, setEstReply] = useState(4);
  const [estNote, setEstNote] = useState(2);
  const [estResolve, setEstResolve] = useState(3);
  const qc = useQueryClient();

  const dayQ = useQuery({
    queryKey: ["agent-day", agentId, dateIst],
    enabled: Boolean(agentId),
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
  });

  const saveSettings = useMutation({
    mutationFn: (body: {
      idleGapMinutes: number;
      estimateMinutesPerReply: number;
      estimateMinutesPerNote: number;
      estimateMinutesPerResolve: number;
    }) => api("/api/agent-day/settings", { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["agent-day"] });
      setSettingsOpen(false);
    },
  });

  const payload = dayQ.data;
  const idleGapMinutes = settingsQ.data?.idleGapMinutes ?? payload?.settings.idleGapMinutes ?? 20;

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 p-6 print:p-4" data-testid="agent-day-detail-page">
      <div className="flex flex-wrap items-start justify-between gap-4 print:hidden">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {canTeam ? (
              <Link to={`${AGENT_DAY_TEAM_PATH}?date=${dateIst}`} className="text-sm text-primary hover:underline">
                ← Live Ops
              </Link>
            ) : null}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{payload?.agentName || "Agent Day"}</h1>
          <p className="text-sm text-muted-foreground">
            {payload?.shift.display || "Shift not scheduled"} · {formatAgentDayDateIst(dateIst)}
            <span
              className={cn(
                "ml-2 inline-flex rounded-full px-2 py-0.5 text-xs font-medium",
                payload?.status === "live" ? "bg-emerald-500/15 text-emerald-700" : "bg-slate-500/15",
              )}
            >
              {payload?.status === "live" ? "Live" : "Final"}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={dateIst}
            onChange={(e) => {
              const next = new URLSearchParams(search);
              next.set("date", e.target.value);
              setSearch(next);
            }}
          />
          {canTeam ? (
            <Button
              variant="outline"
              size="sm"
              title="Agent Day settings (idle threshold & ticket time estimates)"
              onClick={() => {
                setIdleDraft(idleGapMinutes);
                setEstReply(settingsQ.data?.estimateMinutesPerReply ?? 4);
                setEstNote(settingsQ.data?.estimateMinutesPerNote ?? 2);
                setEstResolve(settingsQ.data?.estimateMinutesPerResolve ?? 3);
                setSettingsOpen((v) => !v);
              }}
            >
              <Settings2 className="h-4 w-4" />
            </Button>
          ) : null}
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            Export PDF
          </Button>
        </div>
      </div>

      {settingsOpen && canTeam ? (
        <div className="rounded-lg border bg-card p-4 print:hidden">
          <p className="text-sm font-medium">Idle gap threshold (minutes)</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              type="number"
              min={5}
              max={120}
              className="h-9 w-24 rounded-md border px-2"
              value={idleDraft}
              onChange={(e) => setIdleDraft(Number(e.target.value))}
            />
          </div>
          <p className="mt-4 text-sm font-medium">Ticket time estimates (when Freshdesk timers are empty)</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            <label className="text-xs text-muted-foreground">
              Minutes per reply
              <input
                type="number"
                min={1}
                max={30}
                className="mt-1 h-9 w-full rounded-md border px-2"
                value={estReply}
                onChange={(e) => setEstReply(Number(e.target.value))}
              />
            </label>
            <label className="text-xs text-muted-foreground">
              Minutes per note
              <input
                type="number"
                min={1}
                max={30}
                className="mt-1 h-9 w-full rounded-md border px-2"
                value={estNote}
                onChange={(e) => setEstNote(Number(e.target.value))}
              />
            </label>
            <label className="text-xs text-muted-foreground">
              Minutes per resolve
              <input
                type="number"
                min={1}
                max={30}
                className="mt-1 h-9 w-full rounded-md border px-2"
                value={estResolve}
                onChange={(e) => setEstResolve(Number(e.target.value))}
              />
            </label>
          </div>
          <div className="mt-3">
            <Button
              size="sm"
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
        </div>
      ) : null}

      {dayQ.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading day…</p>
      ) : payload ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
            <Tile
              label="Logged in"
              value={formatPresenceDuration(payload.tiles.loggedInMinutes, payload.tiles.hasPresenceData)}
            />
            <Tile
              label="Available"
              value={formatPresenceDuration(payload.tiles.availableMinutes, payload.tiles.hasPresenceData)}
            />
            <Tile
              label="Away"
              value={formatPresenceDuration(payload.tiles.awayMinutes ?? payload.tiles.breakMinutes, payload.tiles.hasPresenceData)}
            />
            <Tile
              label="Ticket time"
              value={formatTicketTimeDisplay(payload.tiles).label}
              sub={formatTicketTimeDisplay(payload.tiles).title}
            />
            <Tile
              label="Call time"
              value={formatDurationSeconds(payload.tiles.callTimeSeconds)}
              sub="Talk + 2m wrap per call"
            />
            <Tile label="Accounted %" value={payload.tiles.accountedPct != null ? `${payload.tiles.accountedPct}%` : "—"} />
            <Tile
              label="Idle gaps"
              value={String(payload.tiles.idleGapCount)}
              sub={payload.tiles.idleGapMinutes ? `${payload.tiles.idleGapMinutes}m total` : undefined}
            />
          </div>

          {payload.flags.length ? (
            <ul className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
              {payload.flags.map((f) => (
                <li key={f}>• {f}</li>
              ))}
            </ul>
          ) : null}

          <section className="space-y-3 rounded-xl border bg-card p-4">
            <h2 className="text-sm font-semibold">Timeline</h2>
            <AgentDayTimeline
              dateIst={payload.dateIst}
              status={payload.status}
              shiftStart={payload.shift.start}
              shiftEnd={payload.shift.end}
              presenceTimeline={payload.presenceTimeline}
              ticketTimers={payload.ticketTimers}
              callBlocks={payload.callBlocks}
              idleGaps={payload.idleGaps}
              ticketTimeSource={payload.tiles.ticketTimeSource}
              eventMarks={payload.events.filter((e) =>
                ["reply", "note", "resolved", "assigned"].includes(e.type),
              )}
            />
          </section>

          {payload.idleGaps.length ? (
            <section className="space-y-2">
              <h2 className="text-sm font-semibold">Idle gaps (≥{idleGapMinutes}m available, unaccounted)</h2>
              <ul className="text-sm text-muted-foreground">
                {payload.idleGaps.map((g, i) => (
                  <li key={i}>
                    {g.minutes}m · {formatAgentDayClockRangeIst(g.start, g.end)}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="space-y-3">
            <h2 className="text-sm font-semibold">Ticket timers</h2>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-left">
                  <tr>
                    <th className="p-2">Ticket</th>
                    <th className="p-2">Subject</th>
                    <th className="p-2">Duration</th>
                  </tr>
                </thead>
                <tbody>
                  {payload.ticketTimers.map((t, idx) => (
                    <tr key={t.id ?? `${t.start}-${idx}`} className="border-t">
                      <td className="p-2">
                        <FreshdeskTicketLink ticketRef={t.ticketDisplayId ?? t.ticketFreshdeskId ?? ""} />
                      </td>
                      <td className="p-2 max-w-md truncate">{t.subject || "—"}</td>
                      <td className="p-2 tabular-nums">{formatDurationSeconds(t.seconds)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2 className="mb-3 text-sm font-semibold">Event log</h2>
            <AgentDayEventLog events={payload.events} filter={eventFilter} onFilter={setEventFilter} />
          </section>
        </>
      ) : (
        <p className="text-sm text-destructive">Could not load this day.</p>
      )}
    </div>
  );
}