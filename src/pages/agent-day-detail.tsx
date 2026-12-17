import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDurationMinutes, formatDurationSeconds } from "@/lib/format-agent-day";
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
    ticketTimeSeconds: number;
    callTimeSeconds: number;
    accountedPct: number | null;
    idleGapCount: number;
    idleGapMinutes: number;
  };
  presenceTimeline: Parameters<typeof AgentDayTimeline>[0]["presenceTimeline"];
  ticketTimers: Parameters<typeof AgentDayTimeline>[0]["ticketTimers"];
  callBlocks: Parameters<typeof AgentDayTimeline>[0]["callBlocks"];
  idleGaps: Parameters<typeof AgentDayTimeline>[0]["idleGaps"];
  flags: string[];
  events: Parameters<typeof AgentDayEventLog>[0]["events"];
  settings: { idleGapMinutes: number };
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
  const qc = useQueryClient();

  const dayQ = useQuery({
    queryKey: ["agent-day", agentId, dateIst],
    enabled: Boolean(agentId),
    queryFn: () => api<AgentDayPayload>(`/api/agent-day/${agentId}?dateIst=${encodeURIComponent(dateIst)}`),
  });

  const settingsQ = useQuery({
    queryKey: ["agent-day-settings"],
    queryFn: () => api<{ idleGapMinutes: number }>("/api/agent-day/settings"),
  });

  const saveSettings = useMutation({
    mutationFn: (idleGapMinutes: number) =>
      api("/api/agent-day/settings", { method: "PATCH", body: JSON.stringify({ idleGapMinutes }) }),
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
              <Link to={`/team/agent-day?date=${dateIst}`} className="text-sm text-primary hover:underline">
                ← Team
              </Link>
            ) : null}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{payload?.agentName || "Agent Day"}</h1>
          <p className="text-sm text-muted-foreground">
            {payload?.shift.display || "Shift"} · {dateIst}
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
              onClick={() => {
                setIdleDraft(idleGapMinutes);
                setSettingsOpen((v) => !v);
              }}
            >
              <Settings2 className="mr-1 h-4 w-4" />
              Gear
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
          <div className="mt-2 flex items-center gap-2">
            <input
              type="number"
              min={5}
              max={120}
              className="h-9 w-24 rounded-md border px-2"
              value={idleDraft}
              onChange={(e) => setIdleDraft(Number(e.target.value))}
            />
            <Button size="sm" disabled={saveSettings.isPending} onClick={() => saveSettings.mutate(idleDraft)}>
              Save
            </Button>
          </div>
        </div>
      ) : null}

      {dayQ.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading day…</p>
      ) : payload ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
            <Tile label="Logged in" value={formatDurationMinutes(payload.tiles.loggedInMinutes)} />
            <Tile label="Available" value={formatDurationMinutes(payload.tiles.availableMinutes)} />
            <Tile label="Breaks / away" value={formatDurationMinutes(payload.tiles.breakMinutes)} />
            <Tile label="Ticket time" value={formatDurationSeconds(payload.tiles.ticketTimeSeconds)} />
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
              shiftStart={payload.shift.start}
              shiftEnd={payload.shift.end}
              presenceTimeline={payload.presenceTimeline}
              ticketTimers={payload.ticketTimers}
              callBlocks={payload.callBlocks}
              idleGaps={payload.idleGaps}
              eventMarks={payload.events.filter((e) => ["reply", "note", "resolved"].includes(e.type))}
            />
          </section>

          {payload.idleGaps.length ? (
            <section className="space-y-2">
              <h2 className="text-sm font-semibold">Idle gaps (≥{idleGapMinutes}m available, unaccounted)</h2>
              <ul className="text-sm text-muted-foreground">
                {payload.idleGaps.map((g, i) => (
                  <li key={i}>
                    {g.minutes}m · {g.start.slice(11, 16)} – {g.end.slice(11, 16)} UTC offset shown in log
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