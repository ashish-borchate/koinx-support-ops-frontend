import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type AgentPendingItem = {
  type?: string;
  typeLabel: string;
  title: string;
  createdAt: string;
  overdue: boolean;
  href: string;
  onOpen?: () => void;
};

export type AgentDoneItem = {
  type: string;
  title: string;
  at: string;
  href: string;
};

export type AgentWeekRow = {
  guides: string;
  compliance: string;
  feedback: number | string;
  issues: number | string;
  qa: string;
  overdue: number | string;
};

export function AgentDayPendingBlock({ items }: { items: AgentPendingItem[] }) {
  if (!items.length) {
    return <p className="text-sm text-emerald-700">Nothing pending ✓</p>;
  }
  const byType = new Map<string, AgentPendingItem[]>();
  for (const i of items) {
    const list = byType.get(i.typeLabel) || [];
    list.push(i);
    byType.set(i.typeLabel, list);
  }
  return (
    <ul className="space-y-3">
      {[...byType.entries()].map(([label, rows]) => (
        <li key={label}>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
          <ul className="space-y-1">
            {rows
              .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
              .map((item, idx) => (
                <li key={`${item.href}-${idx}`}>
                  {item.onOpen ?
                    <button
                      type="button"
                      onClick={item.onOpen}
                      className={cn(
                        "block w-full rounded-md border px-2 py-1.5 text-left text-xs hover:bg-muted/40",
                        item.overdue && "border-red-300/60 text-red-800",
                      )}
                    >
                      {item.title}
                    </button>
                  : <Link
                      to={item.href}
                      className={cn(
                        "block rounded-md border px-2 py-1.5 text-xs hover:bg-muted/40",
                        item.overdue && "border-red-300/60 text-red-800",
                      )}
                    >
                      {item.title}
                    </Link>
                  }
                </li>
              ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

export function AgentDayDoneTodayBlock({
  items,
  agentId,
  emptyMessage = "No completions logged yet today.",
}: {
  items: AgentDoneItem[];
  agentId?: string;
  emptyMessage?: string;
}) {
  const { effective } = useAuth();
  const canViewAudits =
    effective?.roleKey === "admin" || effective?.roleKey === "supervisor" || effective?.roleKey === "senior_agent";
  const [auditDlg, setAuditDlg] = useState<{ agentId: string; dateIst: string } | null>(null);
  const auditsQ = useQuery({
    queryKey: ["guide-audits-readonly", auditDlg],
    enabled: Boolean(auditDlg),
    queryFn: () =>
      api<{
        audits: { guideTitle: string; completedAt: string | null; productArea: string }[];
      }>(
        `/api/product-guides/audit-assign/agent-completed?agentId=${encodeURIComponent(auditDlg!.agentId)}&dateIst=${encodeURIComponent(auditDlg!.dateIst)}`,
      ),
  });

  if (!items.length) return <p className="text-sm text-muted-foreground">{emptyMessage}</p>;
  return (
    <>
      <ul className="space-y-1 text-xs">
        {items.map((d, i) => (
          <li key={i} className="flex justify-between gap-2 border-b border-border/30 py-1">
            {d.type === "guide_audit" && canViewAudits && agentId ?
              <button
                type="button"
                className="truncate text-left text-primary hover:underline"
                onClick={() => {
                  const m = d.href.match(/dateIst=([^&]+)/);
                  const dateIst = m?.[1] || d.at.slice(0, 10);
                  setAuditDlg({ agentId, dateIst });
                }}
              >
                {d.title}
              </button>
            : <Link to={d.href} className="truncate text-primary hover:underline">
                {d.title}
              </Link>
            }
            <span className="shrink-0 text-muted-foreground">{new Date(d.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}</span>
          </li>
        ))}
      </ul>
      <Dialog open={Boolean(auditDlg)} onOpenChange={(o) => !o && setAuditDlg(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Completed guide audits</DialogTitle>
          </DialogHeader>
          <ul className="max-h-64 space-y-2 overflow-y-auto text-sm">
            {(auditsQ.data?.audits ?? []).map((a, i) => (
              <li key={i} className="border-b border-border/40 pb-1">
                <p className="font-medium">{a.guideTitle}</p>
                <p className="text-xs text-muted-foreground">
                  {a.productArea}{" "}
                  {a.completedAt ? new Date(a.completedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : ""}
                </p>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function AgentDayWeekRowTable({ week }: { week: AgentWeekRow }) {
  const cells = [
    ["Guides", week.guides],
    ["Compliance", week.compliance],
    ["Feedback", week.feedback],
    ["Issues", week.issues],
    ["QA", week.qa],
    ["Overdue", week.overdue],
  ];
  return (
    <div className="overflow-x-auto rounded-lg border text-xs">
      <table className="w-full table-fixed">
        <thead>
          <tr className="border-b bg-muted/30 text-muted-foreground">
            {cells.map(([l]) => (
              <th key={l} className="w-[16.66%] px-2 py-1.5 text-center font-medium">
                {l}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {cells.map(([l, v]) => (
              <td key={l} className="px-2 py-2 text-center tabular-nums font-medium">
                {v}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function AgentDayEventsCollapsible({ count, children }: { count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="mt-5">
      <button
        type="button"
        className="flex w-full items-center gap-2 text-sm font-semibold"
        onClick={() => setOpen((v) => !v)}
      >
        <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
        Events
        <span className="text-xs font-normal text-muted-foreground">({count})</span>
      </button>
      {open ? <div className="mt-2">{children}</div> : null}
    </section>
  );
}