import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { StatTile, type StatTileTone } from "@/components/design/stat-tile";
import { LiveMetricInfoButton, type LiveMetricDefinition } from "./live-metric-info";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

type BacklogMetrics = {
  backlogOpen: number;
  statusOpen: number;
  waitingOnCustomer: number;
  backlogOther: number;
  backlogOtherStatuses: { id: number; label: string; count: number }[];
  unassignedOpen: number;
  overdueFirstResponse: number;
  frBreachingSoon: number;
};

function StackedBacklogBar({ open, waiting, other }: { open: number; waiting: number; other: number }) {
  const total = open + waiting + other;
  if (total <= 0) return <div className="h-1.5 w-full rounded-full bg-muted/50" />;
  const oPct = (open / total) * 100;
  const wPct = (waiting / total) * 100;
  const rPct = (other / total) * 100;
  return (
    <div
      className="flex h-1.5 w-full overflow-hidden rounded-full bg-muted/40"
      title={`Open ${open} · Waiting ${waiting} · Other ${other}`}
    >
      {oPct > 0 ? <span className="bg-sky-500" style={{ width: `${oPct}%` }} /> : null}
      {wPct > 0 ? <span className="bg-amber-500" style={{ width: `${wPct}%` }} /> : null}
      {rPct > 0 ? <span className="bg-muted-foreground/35" style={{ width: `${rPct}%` }} /> : null}
    </div>
  );
}

function labelWithInfo(label: string, definition: LiveMetricDefinition) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {label}
      <LiveMetricInfoButton definition={definition} />
    </span>
  );
}

export function LiveBacklogHeroTiles({
  metrics,
  definitions,
  onDrill,
}: {
  metrics: BacklogMetrics;
  definitions: Record<string, LiveMetricDefinition>;
  onDrill: (title: string, kind: string) => void;
}) {
  const def = (id: string, fallback: LiveMetricDefinition) => definitions[id] ?? fallback;

  const otherTooltip =
    metrics.backlogOtherStatuses.length > 0
      ? metrics.backlogOtherStatuses.map((s) => `${s.label} ${s.count}`).join(" · ")
      : "Pending, Assigned to AI, and other backlog statuses";

  const frOverdue = metrics.overdueFirstResponse;
  const frTone: StatTileTone = frOverdue > 0 ? "critical" : "muted";
  const frValue =
    frOverdue === 0 ? (
      <span className="text-2xl font-semibold tabular-nums tracking-tight text-muted-foreground">
        0 <span className="text-sm font-normal">· all on time</span>
      </span>
    ) : (
      formatNumber(frOverdue)
    );

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatTile
          label={labelWithInfo(
            "Total backlog",
            def("backlog_open", {
              label: "Total backlog",
              kind: "snapshot",
              description: "Unresolved workload in the Live store (Open + Waiting + Other statuses).",
            }),
          )}
          value={formatNumber(metrics.backlogOpen)}
          onClick={() => onDrill("Total backlog", "backlog")}
          className="min-h-[7rem]"
          footer={
            <StackedBacklogBar
              open={metrics.statusOpen}
              waiting={metrics.waitingOnCustomer}
              other={metrics.backlogOther}
            />
          }
        />

        <StatTile
          label={labelWithInfo(
            "Open",
            def("status_open", { label: "Open", kind: "snapshot", description: "Status Open (2)." }),
          )}
          value={formatNumber(metrics.statusOpen)}
          onClick={() => onDrill("Open", "open")}
          className="min-h-[7rem] border-t-sky-500"
          footer={
            <span
              className={cn(
                "inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium tabular-nums",
                metrics.unassignedOpen > 0
                  ? "bg-destructive/10 text-destructive"
                  : "bg-muted text-muted-foreground",
              )}
            >
              {formatNumber(metrics.unassignedOpen)} unassigned
            </span>
          }
        />

        <StatTile
          label={labelWithInfo(
            "Waiting on customer",
            def("waiting", {
              label: "Waiting on customer",
              kind: "snapshot",
              description: "Status Waiting on Customer (6).",
            }),
          )}
          tone="warning"
          value={formatNumber(metrics.waitingOnCustomer)}
          onClick={() => onDrill("Waiting on customer", "waiting")}
          className="min-h-[7rem]"
        />

        <StatTile
          label={labelWithInfo(
            "FRT overdue",
            def("overdue_first_response", {
              label: "FR SLA overdue",
              kind: "fact",
              description: "Past fr_due_by with no first response.",
            }),
          )}
          tone={frTone}
          value={frValue}
          onClick={() => onDrill("FRT overdue (no first response)", "overdue_first_response")}
          target={
            metrics.frBreachingSoon > 0 ? (
              <button
                type="button"
                className="text-[11px] text-amber-800 hover:underline dark:text-amber-200"
                onClick={(e) => {
                  e.stopPropagation();
                  onDrill("FRT breaching soon", "fr_breaching_soon");
                }}
              >
                {formatNumber(metrics.frBreachingSoon)} breaching in next 30 min
              </button>
            ) : (
              <span className="text-[11px] text-muted-foreground">0 breaching in next 30 min</span>
            )
          }
          className="min-h-[7rem]"
        />
      </div>

      {metrics.backlogOther > 0 ? (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={cn("h-7 border-dashed px-2.5 text-xs tabular-nums")}
                onClick={() => onDrill("Other backlog statuses", "backlog_other")}
              >
                Other {formatNumber(metrics.backlogOther)}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="max-w-sm text-xs">{otherTooltip}</PopoverContent>
          </Popover>
          <span>Shows in the total backlog bar as the grey segment</span>
        </div>
      ) : null}
    </div>
  );
}