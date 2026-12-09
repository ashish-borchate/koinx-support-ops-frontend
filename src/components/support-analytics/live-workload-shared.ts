import type { TicketExplorerFilterTab } from "@/components/support-analytics/ticket-explorer-modal";

export type LiveWorkloadCounts = {
  backlog: number;
  statusOpen: number;
  waitingOnCustomer: number;
  pending: number;
  assignedToAi: number;
  /** Kept in API for compatibility; UI shows FRT only. */
  overdueResolution: number;
  overdueFirstResponse: number;
  frBreachingSoon?: number;
  highUrgentPriority: number;
};

export type LiveWorkloadMetricKey = "backlog" | "open" | "waiting" | "frt_overdue";

export function groupFreshdeskIdParam(groupFreshdeskId: number | null): string {
  return groupFreshdeskId == null ? "0" : String(groupFreshdeskId);
}

export function agentFreshdeskIdParam(agentFreshdeskId: number | null): string {
  return agentFreshdeskId == null ? "0" : String(agentFreshdeskId);
}

export const LIVE_WORKLOAD_EXPLORER_NOTES =
  "Status tab counts match the group you opened from; badges are hidden after you change the group filter. The ticket list below reflects your current filters. FRT overdue overlaps Open and Waiting — tickets are not double-counted in backlog totals.";

export function buildWorkloadFilterTabs(
  counts: LiveWorkloadCounts,
  baseQuery: Record<string, string>,
): TicketExplorerFilterTab[] {
  return [
    {
      key: "backlog",
      label: "Backlog",
      count: counts.backlog,
      queryParams: { kind: "backlog", ...baseQuery },
    },
    {
      key: "open",
      label: "Open",
      count: counts.statusOpen,
      queryParams: { kind: "open", ...baseQuery },
    },
    {
      key: "waiting",
      label: "Waiting on customer",
      count: counts.waitingOnCustomer,
      queryParams: { kind: "waiting", ...baseQuery },
    },
    {
      key: "frt_overdue",
      label: "FRT overdue",
      count: counts.overdueFirstResponse ?? 0,
      queryParams: { kind: "overdue_first_response", ...baseQuery },
    },
  ];
}

export function workloadMetricTabKey(metric: LiveWorkloadMetricKey): string {
  switch (metric) {
    case "backlog":
      return "backlog";
    case "open":
      return "open";
    case "waiting":
      return "waiting";
    case "frt_overdue":
      return "frt_overdue";
  }
}
