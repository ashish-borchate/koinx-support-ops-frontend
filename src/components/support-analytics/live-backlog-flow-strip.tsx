import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { LiveMetricInfoButton, type LiveMetricDefinition } from "./live-metric-info";

function FlowMetric({
  label,
  value,
  definition,
  onClick,
  risk,
}: {
  label: string;
  value: number;
  definition: LiveMetricDefinition;
  onClick: () => void;
  risk?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1 rounded-md border border-transparent px-1 py-0.5 text-sm transition-colors",
        "hover:border-border hover:bg-muted/40",
        value === 0 && "opacity-40",
        risk && value > 0 && "text-destructive",
      )}
    >
      <span className="font-medium">{label}</span>
      <span className="tabular-nums font-semibold">{formatNumber(value)}</span>
      <LiveMetricInfoButton definition={definition} />
    </button>
  );
}

export function LiveBacklogFlowStrip({
  metrics,
  definitions,
  onDrill,
}: {
  metrics: {
    backlogOpen: number;
    statusOpen: number;
    waitingOnCustomer: number;
    unassigned: number;
    overdueResolution: number;
    overdueFirstResponse: number;
    highUrgent: number;
  };
  definitions: Record<string, LiveMetricDefinition>;
  onDrill: (title: string, kind: string) => void;
}) {
  const def = (id: string, fallback: LiveMetricDefinition) => definitions[id] ?? fallback;

  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-card p-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-1 text-sm">
        <FlowMetric
          label="Total backlog"
          value={metrics.backlogOpen}
          definition={def("backlog_open", {
            label: "Total backlog",
            kind: "snapshot",
            description: "Unresolved workload in the Live store.",
          })}
          onClick={() => onDrill("Total backlog", "backlog")}
        />
        <span className="text-muted-foreground" aria-hidden>
          →
        </span>
        <FlowMetric
          label="Open"
          value={metrics.statusOpen}
          definition={def("status_open", { label: "Open", kind: "snapshot", description: "Status Open (2)." })}
          onClick={() => onDrill("Open", "open")}
        />
        <span className="text-muted-foreground">·</span>
        <FlowMetric
          label="Waiting on customer"
          value={metrics.waitingOnCustomer}
          definition={def("waiting", {
            label: "Waiting on customer",
            kind: "snapshot",
            description: "Status Waiting on Customer (6).",
          })}
          onClick={() => onDrill("Waiting on customer", "waiting")}
        />
        <span className="text-muted-foreground">·</span>
        <FlowMetric
          label="Unassigned"
          value={metrics.unassigned}
          definition={def("unassigned", {
            label: "Unassigned",
            kind: "snapshot",
            description: "Backlog with no responder.",
          })}
          onClick={() => onDrill("Unassigned backlog", "unassigned")}
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-destructive/20 bg-destructive/[0.04] px-2 py-1.5 text-sm">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-destructive">Risk</span>
        <FlowMetric
          label="Overdue (resolution SLA)"
          value={metrics.overdueResolution}
          risk
          definition={def("overdue_resolution", {
            label: "Overdue resolution SLA",
            kind: "fact",
            description: "due_by in the past.",
          })}
          onClick={() => onDrill("Overdue (resolution)", "overdue_resolution")}
        />
        <span className="text-muted-foreground">·</span>
        <FlowMetric
          label="FR SLA overdue"
          value={metrics.overdueFirstResponse}
          risk
          definition={def("overdue_first_response", {
            label: "FR SLA overdue",
            kind: "fact",
            description: "Past fr_due_by with no first response.",
          })}
          onClick={() => onDrill("FR SLA overdue (no first response)", "overdue_first_response")}
        />
        <span className="text-muted-foreground">·</span>
        <FlowMetric
          label="High / Urgent"
          value={metrics.highUrgent}
          risk
          definition={def("high_urgent", {
            label: "High / urgent",
            kind: "snapshot",
            description: "Priority High or Urgent in backlog.",
          })}
          onClick={() => onDrill("High / urgent priority", "high_urgent")}
        />
      </div>
    </div>
  );
}