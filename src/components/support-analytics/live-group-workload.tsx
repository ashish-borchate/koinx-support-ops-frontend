import { Fragment, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { LoadingBlock, ErrorBlock } from "@/components/bits";
import { formatNumber } from "@/lib/format";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { SupportAnalyticsTicketExplorerRequest } from "@/components/support-analytics/ticket-explorer-modal";
import { sortLiveGroupRows } from "@/components/support-analytics/live-group-display";
import {
  buildWorkloadFilterTabs,
  groupFreshdeskIdParam,
  type LiveWorkloadCounts,
  type LiveWorkloadMetricKey,
  workloadMetricTabKey,
} from "@/components/support-analytics/live-workload-shared";

type LiveGroupRow = LiveWorkloadCounts & {
  groupFreshdeskId: number | null;
  groupName: string;
};

type LiveGroupWorkload = {
  lastSuccessfulTicketSyncAt: string | null;
  note: string;
  totals: LiveWorkloadCounts & { unassignedGroupBacklog: number };
  unassignedGroupBacklog: number;
  groups: LiveGroupRow[];
};

function openGroupExplorer(
  onExplore: (req: SupportAnalyticsTicketExplorerRequest) => void,
  group: LiveGroupRow,
  metric: LiveWorkloadMetricKey,
) {
  const groupParam = groupFreshdeskIdParam(group.groupFreshdeskId);
  const base = { groupFreshdeskId: groupParam, limit: "500" };
  const tabs = buildWorkloadFilterTabs(group, base);
  const initialTabKey = workloadMetricTabKey(metric);
  const tab = tabs.find((t) => t.key === initialTabKey) ?? tabs[0];

  onExplore({
    source: "live",
    title: group.groupName,
    exportFileName: `live-group-${groupParam}.csv`,
    filterTabs: tabs,
    initialTabKey: tab?.key ?? "open",
    queryParams: tab?.queryParams ?? { kind: "open", ...base },
    initialGroupFreshdeskId: groupParam,
  });
}

function groupIsEmpty(g: LiveWorkloadCounts) {
  return g.statusOpen + g.waitingOnCustomer + g.overdueResolution === 0;
}

function StackedWorkloadBar({ g }: { g: LiveWorkloadCounts }) {
  const open = g.statusOpen;
  const wait = g.waitingOnCustomer;
  const od = g.overdueResolution;
  const total = open + wait + od;
  if (total <= 0) return <div className="h-2 w-full min-w-[4rem] rounded-full bg-muted/50" />;
  const oPct = (open / total) * 100;
  const wPct = (wait / total) * 100;
  const dPct = (od / total) * 100;
  return (
    <div className="flex h-2 w-full min-w-[4rem] overflow-hidden rounded-full bg-muted/40" title={`Open ${open} · Waiting ${wait} · Overdue ${od}`}>
      {oPct > 0 ? <span className="bg-sky-500" style={{ width: `${oPct}%` }} /> : null}
      {wPct > 0 ? <span className="bg-amber-500" style={{ width: `${wPct}%` }} /> : null}
      {dPct > 0 ? <span className="bg-destructive" style={{ width: `${dPct}%` }} /> : null}
    </div>
  );
}

function GroupLegend() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" className="size-7 text-muted-foreground" aria-label="Group status legend">
          <Info className="size-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="max-w-xs space-y-2 text-xs">
        <p className="font-medium">Group activity dot</p>
        <p>
          <span className="mr-1.5 inline-block size-2 rounded-full bg-emerald-500 align-middle" />
          Green — open or waiting tickets in this group
        </p>
        <p>
          <span className="mr-1.5 inline-block size-2 rounded-full bg-destructive align-middle" />
          Red — overdue resolution SLA with backlog
        </p>
        <p className="text-muted-foreground">Bar segments: sky = Open, amber = Waiting, red = Overdue.</p>
      </PopoverContent>
    </Popover>
  );
}

function groupActivityDot(counts: LiveWorkloadCounts): "green" | "red" | null {
  if (counts.statusOpen > 0 || counts.waitingOnCustomer > 0) return "green";
  if (counts.overdueResolution > 0 && counts.backlog > 0) return "red";
  return null;
}

export function SupportAnalyticsLiveGroupWorkload({
  onExplore,
}: {
  onExplore: (req: SupportAnalyticsTicketExplorerRequest) => void;
}) {
  const [emptyOpen, setEmptyOpen] = useState(false);
  const workload = useQuery({
    queryKey: ["support-analytics", "live-groups"],
    queryFn: () => api<LiveGroupWorkload>("/api/support-analytics/live/groups"),
    staleTime: STALE.operational,
  });

  const data = workload.data;
  const { active, empty } = useMemo(() => {
    const sorted = data ? sortLiveGroupRows(data.groups) : [];
    const a: LiveGroupRow[] = [];
    const e: LiveGroupRow[] = [];
    for (const g of sorted) {
      (groupIsEmpty(g) ? e : a).push(g);
    }
    a.sort((x, y) => y.overdueResolution - x.overdueResolution || y.statusOpen - x.statusOpen);
    return { active: a, empty: e };
  }, [data]);

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-semibold tracking-tight">Group workload</h3>
        <GroupLegend />
        {data?.note ? (
          <Popover>
            <PopoverTrigger asChild>
              <Button type="button" variant="ghost" size="icon-sm" className="size-7 text-muted-foreground" aria-label="Coverage note">
                <Info className="size-3.5" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="max-w-md text-xs leading-relaxed">
              <p className="mb-1 font-medium">Coverage note</p>
              {data.note}
            </PopoverContent>
          </Popover>
        ) : null}
      </div>

      {workload.isLoading ? <LoadingBlock label="Loading group workload…" /> : null}
      {workload.isError ? <ErrorBlock message="Could not load live group workload." /> : null}

      {data ? (
        <>
          {active.length === 0 && empty.length === 0 ? (
            <p className="text-sm text-muted-foreground">No Freshdesk groups in the Live store yet.</p>
          ) : (
            <div className="space-y-2 rounded-xl border bg-card p-2">
              {active.map((g) => (
                <GroupRow key={String(g.groupFreshdeskId)} group={g} onExplore={onExplore} />
              ))}
              {empty.length ? (
                <Fragment>
                  <button
                    type="button"
                    className="w-full rounded-lg px-2 py-1.5 text-left text-xs font-medium text-muted-foreground hover:bg-muted/40"
                    onClick={() => setEmptyOpen((o) => !o)}
                  >
                    {emptyOpen ? "Hide" : "Show"} empty groups ({empty.length})
                  </button>
                  {emptyOpen
                    ? empty.map((g) => <GroupRow key={String(g.groupFreshdeskId)} group={g} onExplore={onExplore} dimmed />)
                    : null}
                </Fragment>
              ) : null}
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}

function GroupRow({
  group: g,
  onExplore,
  dimmed,
}: {
  group: LiveGroupRow;
  onExplore: (req: SupportAnalyticsTicketExplorerRequest) => void;
  dimmed?: boolean;
}) {
  const dot = groupActivityDot(g);
  return (
    <div className={cn("grid gap-2 rounded-lg px-2 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(6rem,10rem)_auto]", dimmed && "opacity-50")}>
      <div className="flex min-w-0 items-center gap-2">
        {dot ? (
          <span
            className={cn("size-2 shrink-0 rounded-full", dot === "green" ? "bg-emerald-500" : "bg-destructive")}
            aria-hidden
          />
        ) : (
          <span className="size-2 shrink-0" aria-hidden />
        )}
        <button
          type="button"
          className="min-w-0 truncate text-left text-sm font-medium hover:underline"
          onClick={() => openGroupExplorer(onExplore, g, "open")}
        >
          {g.groupName}
        </button>
      </div>
      <StackedWorkloadBar g={g} />
      <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums sm:justify-end">
        <MetricN label="O" value={g.statusOpen} onClick={() => openGroupExplorer(onExplore, g, "open")} />
        <MetricN label="W" value={g.waitingOnCustomer} onClick={() => openGroupExplorer(onExplore, g, "waiting")} />
        <MetricN
          label="Od"
          value={g.overdueResolution}
          risk
          onClick={() => openGroupExplorer(onExplore, g, "overdue")}
        />
      </div>
    </div>
  );
}

function MetricN({
  label,
  value,
  onClick,
  risk,
}: {
  label: string;
  value: number;
  onClick: () => void;
  risk?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={value === 0}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-0.5 rounded px-1 hover:underline disabled:cursor-default disabled:no-underline",
        value === 0 && "opacity-40",
        risk && value > 0 && "font-medium text-destructive",
      )}
    >
      <span className="text-[10px] text-muted-foreground">{label}</span>
      {formatNumber(value)}
    </button>
  );
}