import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type AgentPendingItem = {
  type: string;
  typeLabel: string;
  title: string;
  createdAt: string;
  overdue: boolean;
  href: string;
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
                  <Link
                    to={item.href}
                    className={cn(
                      "block rounded-md border px-2 py-1.5 text-xs hover:bg-muted/40",
                      item.overdue && "border-red-300/60 text-red-800",
                    )}
                  >
                    {item.title}
                  </Link>
                </li>
              ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

export function AgentDayDoneTodayBlock({ items }: { items: AgentDoneItem[] }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">No completions logged yet today.</p>;
  return (
    <ul className="space-y-1 text-xs">
      {items.map((d, i) => (
        <li key={i} className="flex justify-between gap-2 border-b border-border/30 py-1">
          <Link to={d.href} className="truncate text-primary hover:underline">
            {d.title}
          </Link>
          <span className="shrink-0 text-muted-foreground">{new Date(d.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}</span>
        </li>
      ))}
    </ul>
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
      <table className="w-full">
        <thead>
          <tr className="border-b bg-muted/30 text-muted-foreground">
            {cells.map(([l]) => (
              <th key={l} className="px-2 py-1.5 text-right font-medium">
                {l}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {cells.map(([l, v]) => (
              <td key={l} className="px-2 py-2 text-right tabular-nums font-medium">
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