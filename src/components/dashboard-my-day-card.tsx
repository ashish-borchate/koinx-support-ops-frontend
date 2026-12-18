import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { formatEstTicketLabel } from "@/lib/format-agent-day";
import { AgentDayDoneTodayBlock, AgentDayPendingBlock } from "@/components/agent-day/agent-day-pending-sections";
import type { AgentDoneItem, AgentPendingItem } from "@/components/agent-day/agent-day-pending-sections";
import { AGENT_TICKET_TIME_TOOLTIP } from "@/lib/agent-day-ticket-time-copy";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AttentionList, type AttentionRow } from "@/components/design/attention-list";

type MyDayPayload = {
  pending: { items: AgentPendingItem[]; count: number };
  doneToday: AgentDoneItem[];
  attentionItems?: AttentionRow[];
  today: {
    tickets: number;
    replies: number;
    notes: number;
    estimateSeconds: number;
    inboundCalls: number;
    outboundCalls: number;
    callTimeSeconds: number;
  } | null;
};

export function DashboardMyDayCard() {
  const [attentionOpen, setAttentionOpen] = useState(false);
  const q = useQuery({
    queryKey: ["agent-pending", "me"],
    queryFn: () => api<MyDayPayload>("/api/agent-pending/me"),
    staleTime: STALE.operational,
  });
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Loading your day…</p>;
  if (q.isError) {
    return (
      <div className="rounded-xl border bg-card p-4 text-sm">
        <p className="text-destructive">
          Could not load My day{q.error instanceof Error && q.error.message ? `: ${q.error.message}` : ""}.
        </p>
        <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => void q.refetch()}>
          Retry
        </Button>
      </div>
    );
  }
  if (!q.data) return null;
  const t = q.data.today;
  const attentionItems = q.data.attentionItems ?? [];
  const pendingItems = q.data.pending.items.map((item) =>
    item.type === "attention" ?
      {
        ...item,
        onOpen: () => setAttentionOpen(true),
      }
    : item,
  );
  return (
    <section className="rounded-xl border bg-card p-4 shadow-[var(--shadow-card)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">My day</h2>
        <Link to="/live-ops/agent-day/me" className="text-sm text-primary hover:underline">
          Open Agent Day
        </Link>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="mb-2 text-sm font-semibold">Pending ({q.data.pending.count})</h3>
          <AgentDayPendingBlock items={pendingItems} />
        </div>
        <div>
          <h3 className="mb-2 text-sm font-semibold">Done today</h3>
          <AgentDayDoneTodayBlock items={q.data.doneToday} />
        </div>
      </div>
      {t ? (
        <p className="mt-4 text-sm text-muted-foreground" title={AGENT_TICKET_TIME_TOOLTIP}>
          Today: {t.tickets} tickets · {t.replies} replies · {t.notes} notes ·{" "}
          {t.inboundCalls}/{t.outboundCalls} calls · Ticket time{" "}
          {t.estimateSeconds > 0 ? formatEstTicketLabel(t.estimateSeconds) : "—"}
        </p>
      ) : null}

      <Dialog open={attentionOpen} onOpenChange={setAttentionOpen}>
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Mentions &amp; discussions</DialogTitle>
          </DialogHeader>
          {attentionItems.length ?
            <AttentionList items={attentionItems} embedded />
          : <p className="text-sm text-muted-foreground">You&apos;re all caught up.</p>}
        </DialogContent>
      </Dialog>
    </section>
  );
}