import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { Link } from "react-router-dom";
import { formatAgentDayClockIst } from "@/lib/format-agent-day";

type Glance = {
  dateIst: string;
  calls: { inbound: number; outbound: number; missed: number; openCallbacks: number };
  totals: { qaAcksPending: number; guideAuditsPending: number; callbacksPending: number };
  guidesBehind: { agentId: string; agentName: string; done: number; required: number }[];
  pendingLists: Record<string, { agentName: string; title: string; href?: string; overdue?: boolean }[]>;
  callsDrill: {
    inbound: { startAt?: string; customerPhone?: string; outcome?: string }[];
    outbound: { startAt?: string; customerPhone?: string; outcome?: string }[];
    missed: { startAt?: string; customerPhone?: string; outcome?: string }[];
  };
};

type Drill =
  | { title: string; kind: "list"; items: { agentName: string; title: string; href?: string }[] }
  | { title: string; kind: "calls"; rows: { startAt?: string; customerPhone?: string; outcome?: string }[] }
  | null;

function StatCell({
  label,
  value,
  onClick,
  title,
}: {
  label: string;
  value: number;
  onClick?: () => void;
  title?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={!onClick}
      onClick={onClick}
      className={cn(
        "flex min-w-[4.5rem] flex-1 flex-col items-center rounded-lg border border-border bg-card px-2 py-2 text-center",
        onClick && "hover:border-primary/40 hover:bg-muted/30",
      )}
    >
      <span className="text-lg font-semibold tabular-nums leading-none">{value}</span>
      <span className="mt-1 text-[10px] font-medium leading-tight text-muted-foreground">{label}</span>
    </button>
  );
}

function agentInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] || ""}${parts[1]![0] || ""}`.toUpperCase();
}

export function AgentDayTodayGlance() {
  const [drill, setDrill] = useState<Drill>(null);
  const q = useQuery({
    queryKey: ["agent-day-today-glance"],
    queryFn: () => api<Glance>("/api/agent-day/today-glance"),
    staleTime: STALE.operational,
  });
  const g = q.data;
  if (!g) return null;

  const receivedTodayTooltip =
    "Distinct tickets created since 12:00 am IST today (Freshdesk created_at). Customer replies on older tickets are not new tickets.";

  return (
    <div className="rounded-xl border bg-muted/20 px-4 py-3">
      <p className="mb-2 text-xs font-semibold text-foreground">Today at a glance</p>
      <div className="flex flex-wrap gap-2">
        <StatCell
          label="Calls in"
          value={g.calls.inbound}
          onClick={() =>
            setDrill({ title: "Inbound calls today", kind: "calls", rows: g.callsDrill.inbound })
          }
        />
        <StatCell
          label="Calls out"
          value={g.calls.outbound}
          onClick={() =>
            setDrill({ title: "Outbound calls today", kind: "calls", rows: g.callsDrill.outbound })
          }
        />
        <StatCell
          label="Missed"
          value={g.calls.missed}
          onClick={() => setDrill({ title: "Missed inbound today", kind: "calls", rows: g.callsDrill.missed })}
        />
        <StatCell
          label="Open callbacks"
          value={g.calls.openCallbacks}
          onClick={() => setDrill({ title: "Open callback queue", kind: "list", items: [] })}
          title="Missed calls still in the team callback queue"
        />
        <StatCell
          label="QA acks pending"
          value={g.totals.qaAcksPending}
          onClick={() =>
            setDrill({
              title: "QA acknowledgements pending",
              kind: "list",
              items: g.pendingLists.qa_ack ?? [],
            })
          }
        />
        <StatCell
          label="Guide audits pending"
          value={g.totals.guideAuditsPending}
          onClick={() =>
            setDrill({
              title: "Guide audits pending",
              kind: "list",
              items: g.pendingLists.guide_audit ?? [],
            })
          }
        />
        <StatCell
          label="Callbacks pending"
          value={g.totals.callbacksPending}
          onClick={() =>
            setDrill({
              title: "Agent callbacks pending",
              kind: "list",
              items: g.pendingLists.callback ?? [],
            })
          }
        />
      </div>
      {g.guidesBehind.length ?
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-medium text-muted-foreground">Guides not done</span>
          {g.guidesBehind.map((a) => (
            <Link
              key={a.agentId}
              to={`/live-ops/agent-day?agent=${encodeURIComponent(a.agentId)}`}
              className="inline-flex size-7 items-center justify-center rounded-full border border-border bg-card text-[10px] font-semibold text-primary"
              title={`${a.agentName} · ${a.done}/${a.required} guides today`}
            >
              {agentInitials(a.agentName)}
            </Link>
          ))}
        </div>
      : null}
      <p className="mt-2 text-[10px] text-muted-foreground" title={receivedTodayTooltip}>
        Received today (Support Analytics Live): use the Live Sync tile — counts only Freshdesk ticket creation time.
      </p>

      <Dialog open={Boolean(drill)} onOpenChange={(o) => !o && setDrill(null)}>
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{drill?.title}</DialogTitle>
          </DialogHeader>
          {drill?.kind === "list" ?
            drill.items.length ?
              <ul className="space-y-2 text-sm">
                {drill.items.map((item, i) => (
                  <li key={`${item.agentName}-${i}`} className="rounded-lg border border-border px-3 py-2">
                    <p className="font-medium">{item.title}</p>
                    <p className="text-xs text-muted-foreground">{item.agentName}</p>
                    {item.href ?
                      <Link to={item.href} className="text-xs text-primary hover:underline">
                        Open
                      </Link>
                    : null}
                  </li>
                ))}
              </ul>
            : <p className="text-sm text-muted-foreground">Nothing in this list right now.</p>
          : null}
          {drill?.kind === "calls" ?
            drill.rows.length ?
              <ul className="space-y-2 text-sm">
                {drill.rows.map((c, i) => (
                  <li key={i} className="flex justify-between gap-2 rounded-lg border border-border px-3 py-2 tabular-nums">
                    <span>{c.customerPhone || "—"}</span>
                    <span className="text-muted-foreground">
                      {c.startAt ? formatAgentDayClockIst(c.startAt) : "—"} · {c.outcome || "—"}
                    </span>
                  </li>
                ))}
              </ul>
            : <p className="text-sm text-muted-foreground">No calls in this list.</p>
          : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}