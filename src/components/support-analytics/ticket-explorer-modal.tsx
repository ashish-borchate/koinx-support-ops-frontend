import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Search } from "lucide-react";
import { freshdeskTicketUrl } from "@/lib/freshdesk-ticket";
import { sortLiveGroupRows } from "@/components/support-analytics/live-group-display";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Empty, ErrorBlock, LoadingBlock } from "@/components/bits";
import { api } from "@/lib/api";
import { formatCalendarDate, formatNumber, formatWhen } from "@/lib/format";
import { STALE } from "@/lib/query-client";

export type SupportAnalyticsTicketRow = {
  freshdeskId: number;
  displayId?: number | null;
  subject: string | null;
  url: string | null;
  statusLabel: string;
  priorityLabel: string;
  assignedAgentName?: string;
  groupName?: string | null;
  createdAt: string;
  updatedAt?: string;
  dueBy?: string | null;
  firstRespondedAt?: string | null;
  resolvedAt?: string | null;
  isDeletedInFreshdesk?: boolean;
  deletedInFreshdeskAt?: string | null;
  isOutbound?: boolean;
  frtExcluded?: boolean;
};

export type TicketExplorerFilterTab = {
  key: string;
  label: string;
  count: number;
  queryParams: Record<string, string>;
  hint?: string;
};

export type SupportAnalyticsTicketExplorerRequest = {
  source: "live" | "historical";
  title: string;
  subtitle?: string;
  queryParams: Record<string, string>;
  exportFileName?: string;
  filterTabs?: TicketExplorerFilterTab[];
  initialTabKey?: string;
  /** Live explorer: pre-select group filter (`0` = unassigned, `all` = every group). */
  initialGroupFreshdeskId?: string;
};

type TicketSortField = "created" | "due" | "updated";
type SortDirection = "asc" | "desc";
type TicketSortKey = `${TicketSortField}:${SortDirection}`;

const PAGE_SIZE = 25;

function ticketLabel(t: SupportAnalyticsTicketRow) {
  return t.displayId != null ? String(t.displayId) : String(t.freshdeskId);
}

/** Ellipsis truncate for table subject cells (full text stays in title). */
function truncateSubject(subject: string | null | undefined, maxChars: number) {
  const text = subject?.trim() || "—";
  if (text === "—" || text.length <= maxChars) return text;
  return `${text.slice(0, maxChars - 1)}…`;
}

function ExplorerTableColgroup({ historical }: { historical: boolean }) {
  if (historical) {
    return (
      <colgroup>
        <col className="w-[4.5rem]" />
        <col className="w-[23%]" />
        <col className="w-[8.75rem]" />
        <col className="w-[9.25rem]" />
        <col className="w-[7.25rem]" />
        <col className="w-[7.25rem]" />
      </colgroup>
    );
  }
  return (
    <colgroup>
      <col className="w-[4.5rem]" />
      <col className="w-[22%]" />
      <col className="w-[7.5rem]" />
      <col className="w-[7.75rem]" />
      <col className="w-[9.5rem]" />
      <col className="w-[7.25rem]" />
    </colgroup>
  );
}

function sortTimestamp(iso?: string | null): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? null : t;
}

function compareTicketRows(
  a: SupportAnalyticsTicketRow,
  b: SupportAnalyticsTicketRow,
  field: TicketSortField,
  direction: SortDirection,
): number {
  const pick = (row: SupportAnalyticsTicketRow) => {
    if (field === "created") return sortTimestamp(row.createdAt);
    if (field === "due") return sortTimestamp(row.dueBy);
    return sortTimestamp(row.updatedAt);
  };
  const av = pick(a);
  const bv = pick(b);
  const dirMul = direction === "asc" ? 1 : -1;

  if (av === null && bv === null) return a.freshdeskId - b.freshdeskId;
  if (av === null) return 1;
  if (bv === null) return -1;
  if (av !== bv) return (av - bv) * dirMul;
  return a.freshdeskId - b.freshdeskId;
}

function matchesSearch(t: SupportAnalyticsTicketRow, needle: string) {
  const q = needle.trim().toLowerCase();
  if (!q) return true;
  const hay = [
    ticketLabel(t),
    t.subject ?? "",
    t.assignedAgentName ?? "",
    t.groupName ?? "",
    t.statusLabel,
    t.priorityLabel,
  ]
    .join(" ")
    .toLowerCase();
  return hay.includes(q);
}

function TicketNoCell({ ticket }: { ticket: SupportAnalyticsTicketRow }) {
  const label = ticketLabel(ticket);
  const href = ticket.url || freshdeskTicketUrl(label);
  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="font-medium tabular-nums text-primary hover:underline"
        onClick={(e) => e.stopPropagation()}
      >
        {label}
      </a>
    );
  }
  return <span className="font-medium tabular-nums">{label}</span>;
}

function toCsv(rows: SupportAnalyticsTicketRow[], includeResolved: boolean) {
  const header = [
    "Ticket No",
    "Subject",
    "Assignee",
    ...(includeResolved ? [] : ["Group"]),
    "Status",
    "Created (IST)",
    ...(includeResolved ? ["Resolved (IST)"] : []),
    "Due by (IST)",
    "Last modified (IST)",
    "Freshdesk URL",
  ];
  const lines = rows.map((t) =>
    [
      ticketLabel(t),
      (t.subject ?? "").replace(/"/g, '""'),
      (t.assignedAgentName ?? "").replace(/"/g, '""'),
      ...(includeResolved ? [] : [(t.groupName ?? "").replace(/"/g, '""')]),
      t.statusLabel,
      t.createdAt ? formatWhen(t.createdAt) : "",
      ...(includeResolved ? [t.resolvedAt ? formatWhen(t.resolvedAt) : ""] : []),
      t.dueBy ? formatWhen(t.dueBy) : "",
      t.updatedAt ? formatWhen(t.updatedAt) : "",
      t.url ?? "",
    ]
      .map((c) => `"${c}"`)
      .join(","),
  );
  return [header.join(","), ...lines].join("\n");
}

const SORT_OPTIONS: { value: TicketSortKey; label: string }[] = [
  { value: "created:desc", label: "Date created · Newest" },
  { value: "created:asc", label: "Date created · Oldest" },
  { value: "due:desc", label: "Due by time · Newest" },
  { value: "due:asc", label: "Due by time · Oldest" },
  { value: "updated:desc", label: "Last modified · Newest" },
  { value: "updated:asc", label: "Last modified · Oldest" },
];

function parseSortKey(key: TicketSortKey): { field: TicketSortField; direction: SortDirection } {
  const [field, direction] = key.split(":") as [TicketSortField, SortDirection];
  return { field, direction };
}

function tabGroupScope(params: Record<string, string>): string {
  return params.groupFreshdeskId ?? "all";
}

/** Tab badge counts are computed for the drill context's group filter; hide when the user changes group. */
function liveWorkloadTabCountsReliable(tab: TicketExplorerFilterTab, groupFilter: string): boolean {
  return tabGroupScope(tab.queryParams) === groupFilter;
}

export function SupportAnalyticsTicketExplorerModal({
  request,
  onClose,
}: {
  request: SupportAnalyticsTicketExplorerRequest | null;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [activeTabKey, setActiveTabKey] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<TicketSortKey>("created:desc");
  const [groupFilter, setGroupFilter] = useState<string>("all");

  useEffect(() => {
    if (!request) {
      setActiveTabKey(null);
      setGroupFilter("all");
      return;
    }
    const tabs = request.filterTabs;
    if (tabs?.length) {
      const pick = request.initialTabKey && tabs.some((t) => t.key === request.initialTabKey)
        ? request.initialTabKey
        : tabs[0]!.key;
      setActiveTabKey(pick);
    } else {
      setActiveTabKey(null);
    }
    setSearch("");
    setPage(0);
    setSortKey("created:desc");
    const seed =
      request.initialGroupFreshdeskId ??
      request.queryParams.groupFreshdeskId ??
      request.filterTabs?.[0]?.queryParams.groupFreshdeskId;
    setGroupFilter(seed ?? "all");
  }, [request]);

  const activeQueryParams = useMemo(() => {
    if (!request) return null;
    if (request.filterTabs?.length && activeTabKey) {
      const tab = request.filterTabs.find((t) => t.key === activeTabKey);
      if (tab) return tab.queryParams;
    }
    return request.queryParams;
  }, [request, activeTabKey]);

  const fetchQueryParams = useMemo(() => {
    if (!activeQueryParams) return null;
    const merged = { ...activeQueryParams };
    if (request?.source === "live") {
      if (groupFilter === "all") {
        delete merged.groupFreshdeskId;
      } else {
        merged.groupFreshdeskId = groupFilter;
      }
    }
    return merged;
  }, [activeQueryParams, groupFilter, request?.source]);

  type LiveGroupCatalog = {
    groups: { groupFreshdeskId: number | null; groupName: string; archived?: boolean }[];
    archivedGroups?: { groupFreshdeskId: number | null; groupName: string; archived?: boolean }[];
  };

  const groupsCatalog = useQuery({
    queryKey: ["support-analytics", "live-groups"],
    enabled: request?.source === "live",
    queryFn: () => api<LiveGroupCatalog>("/api/support-analytics/live/groups"),
    staleTime: STALE.operational,
  });

  const activeTab = request?.filterTabs?.find((t) => t.key === activeTabKey) ?? null;
  const showResolvedColumn = request?.source === "historical";

  const endpoint =
    request?.source === "historical"
      ? "/api/support-analytics/historical/tickets"
      : "/api/support-analytics/tickets";

  const ticketsQuery = useQuery({
    queryKey: ["support-analytics", "ticket-explorer", request?.source, fetchQueryParams],
    enabled: request != null && fetchQueryParams != null,
    queryFn: () => {
      const params = new URLSearchParams({
        ...fetchQueryParams!,
        limit: fetchQueryParams!.limit ?? "500",
      });
      return api<{ tickets: SupportAnalyticsTicketRow[] }>(`${endpoint}?${params}`);
    },
  });

  const { field: sortField, direction: sortDirection } = parseSortKey(sortKey);

  const sortedGroupOptions = useMemo(
    () => sortLiveGroupRows((groupsCatalog.data?.groups ?? []).filter((g) => !g.archived)),
    [groupsCatalog.data?.groups],
  );

  const filtered = useMemo(() => {
    const rows = ticketsQuery.data?.tickets ?? [];
    const searched = rows.filter((t) => matchesSearch(t, search));
    return [...searched].sort((a, b) => compareTicketRows(a, b, sortField, sortDirection));
  }, [ticketsQuery.data?.tickets, search, sortField, sortDirection]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  function handleOpenChange(open: boolean) {
    if (!open) {
      setSearch("");
      setPage(0);
      onClose();
    }
  }

  function exportCsv() {
    const blob = new Blob([toCsv(filtered, showResolvedColumn)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const tabSlug = activeTabKey ? `-${activeTabKey}` : "";
    a.download = request?.exportFileName?.replace(/\.csv$/, `${tabSlug}.csv`) ?? `support-analytics-tickets${tabSlug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Dialog open={request != null} onOpenChange={handleOpenChange}>
      <DialogContent
        overlayClassName="bg-black/45"
        className="flex max-h-[min(88vh,52rem)] w-[min(98vw,72rem)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
        aria-describedby={request ? "ticket-explorer-desc" : undefined}
      >
        {request ? (
          <>
            <DialogHeader className="shrink-0 border-b border-border bg-background px-4 py-3 pr-12 text-left">
              <DialogTitle>{request.title}</DialogTitle>
              <DialogDescription id="ticket-explorer-desc">
                {request.subtitle ? <span className="block">{request.subtitle}</span> : null}
                {activeTab?.hint ? (
                  <span className="mt-1 block text-xs">{activeTab.hint}</span>
                ) : null}
                <span className={`block tabular-nums text-foreground ${request.subtitle || activeTab?.hint ? "mt-1" : ""}`}>
                  {activeTab ? `${activeTab.label}: ` : ""}
                  {ticketsQuery.isLoading
                    ? "Loading…"
                    : `${formatNumber(filtered.length)} ticket${filtered.length === 1 ? "" : "s"} shown`}
                </span>
              </DialogDescription>
            </DialogHeader>

            {request.filterTabs?.length ? (
              <div className="flex shrink-0 items-center gap-2 border-b border-border bg-background px-4 py-2">
                <div
                  className="flex min-w-0 flex-1 flex-nowrap gap-1 overflow-x-auto"
                  role="tablist"
                  aria-label="Workload filters"
                >
                  {request.filterTabs.map((tab) => {
                    const showCount =
                      request.source !== "live" || liveWorkloadTabCountsReliable(tab, groupFilter);
                    return (
                      <Button
                        key={tab.key}
                        type="button"
                        size="sm"
                        variant={tab.key === activeTabKey ? "default" : "outline"}
                        className="h-8 shrink-0 whitespace-nowrap text-xs"
                        role="tab"
                        aria-selected={tab.key === activeTabKey}
                        title={
                          showCount ? undefined : "Count applies to the group filter from when you opened this view"
                        }
                        onClick={() => {
                          setActiveTabKey(tab.key);
                          setPage(0);
                          setSearch("");
                        }}
                      >
                        {showCount ? `${tab.label} (${formatNumber(tab.count)})` : tab.label}
                      </Button>
                    );
                  })}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="ml-auto h-8 shrink-0 whitespace-nowrap"
                  disabled={!filtered.length}
                  onClick={exportCsv}
                >
                  <Download className="mr-2 h-3.5 w-3.5" />
                  Export CSV
                </Button>
              </div>
            ) : null}

            <div className="flex shrink-0 flex-nowrap items-center gap-2 overflow-x-auto border-b border-border bg-background px-4 py-2">
              {request.source === "live" ? (
                <Select
                  value={groupFilter}
                  onValueChange={(value) => {
                    setGroupFilter(value);
                    setPage(0);
                  }}
                >
                  <SelectTrigger className="h-9 w-[12.5rem] shrink-0" aria-label="Filter by Freshdesk group">
                    <SelectValue placeholder="All groups" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All groups</SelectItem>
                    <SelectItem value="0">Unassigned group</SelectItem>
                    {sortedGroupOptions.map((g) => (
                        <SelectItem key={String(g.groupFreshdeskId)} value={String(g.groupFreshdeskId)}>
                          {g.groupName}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              ) : null}
              <div className="relative min-w-[10rem] flex-1">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(0);
                  }}
                  placeholder="Search tickets…"
                  className="h-9 pl-8"
                  aria-label="Search tickets"
                />
              </div>
              <Select
                value={sortKey}
                onValueChange={(value) => {
                  setSortKey(value as TicketSortKey);
                  setPage(0);
                }}
              >
                <SelectTrigger className="h-9 w-[11.5rem] shrink-0" aria-label="Sort tickets">
                  <SelectValue placeholder="Sort" />
                </SelectTrigger>
                <SelectContent>
                  {SORT_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!request.filterTabs?.length ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="ml-auto shrink-0 whitespace-nowrap"
                  disabled={!filtered.length}
                  onClick={exportCsv}
                >
                  <Download className="mr-2 h-3.5 w-3.5" />
                  Export CSV
                </Button>
              ) : null}
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
              {ticketsQuery.isLoading ? <LoadingBlock label="Loading tickets…" /> : null}
              {ticketsQuery.isError ? <ErrorBlock message="Could not load tickets." /> : null}
              {!ticketsQuery.isLoading && !ticketsQuery.isError && filtered.length === 0 ? (
                <div className="px-4 py-2">
                  <Empty title="No tickets" body="Nothing matches this filter." />
                </div>
              ) : null}
              {pageRows.length > 0 ? (
                <>
                  <div className="shrink-0 border-b border-border bg-background px-4">
                    <table className="w-full table-fixed text-sm">
                      <ExplorerTableColgroup historical={showResolvedColumn} />
                      <thead>
                        <tr className="text-left text-xs text-muted-foreground">
                          <th className="px-2 py-2 font-medium">Ticket No</th>
                          <th className="px-2 py-2 font-medium">Subject</th>
                          <th className="px-2 py-2 font-medium">Assignee</th>
                          {!showResolvedColumn ? <th className="px-2 py-2 font-medium">Group</th> : null}
                          <th className="px-2 py-2 font-medium">Status</th>
                          <th className="px-2 py-2 font-medium">Created</th>
                          {showResolvedColumn ? <th className="px-2 py-2 font-medium">Resolved</th> : null}
                        </tr>
                      </thead>
                    </table>
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto px-4">
                    <table className="w-full table-fixed text-sm">
                      <ExplorerTableColgroup historical={showResolvedColumn} />
                      <tbody>
                        {pageRows.map((t) => (
                          <tr key={t.freshdeskId} className="border-b border-border/60">
                            <td className="px-2 py-2">
                              <TicketNoCell ticket={t} />
                            </td>
                            <td className="max-w-0 truncate px-2 py-2" title={t.subject ?? undefined}>
                              {truncateSubject(t.subject, showResolvedColumn ? 46 : 42)}
                            </td>
                            <td
                              className="truncate whitespace-nowrap px-2 py-2"
                              title={t.assignedAgentName ?? undefined}
                            >
                              {t.assignedAgentName || "—"}
                            </td>
                            {!showResolvedColumn ? (
                              <td className="truncate whitespace-nowrap px-2 py-2" title={t.groupName ?? undefined}>
                                {t.groupName || "Unassigned"}
                              </td>
                            ) : null}
                            <td className="px-2 py-2 text-xs" title={t.statusLabel}>
                              <div className="whitespace-nowrap">{t.statusLabel}</div>
                              <div className="mt-0.5 flex flex-col gap-0.5">
                                {t.isOutbound || t.frtExcluded ? (
                                  <span
                                    className="inline-block w-fit rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium leading-snug text-muted-foreground"
                                    title="Agent-initiated or outbound — excluded from first-response SLA metrics"
                                  >
                                    Outbound · not in FRT
                                  </span>
                                ) : null}
                                {t.isDeletedInFreshdesk ? (
                                  <span
                                    className="inline-block w-fit rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium leading-snug text-muted-foreground"
                                    title={
                                      t.deletedInFreshdeskAt
                                        ? `Removed in Freshdesk (detected ${formatWhen(t.deletedInFreshdeskAt)})`
                                        : "Removed in Freshdesk"
                                    }
                                  >
                                    Deleted in Freshdesk
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-2 py-2 text-xs">{formatWhen(t.createdAt)}</td>
                            {showResolvedColumn ? (
                              <td className="whitespace-nowrap px-2 py-2 text-xs">
                                {t.resolvedAt ? formatWhen(t.resolvedAt) : "—"}
                              </td>
                            ) : null}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : null}
            </div>

            {filtered.length > PAGE_SIZE ? (
              <div className="flex shrink-0 items-center justify-between border-t border-border bg-background px-4 py-2 text-xs">
                <span className="text-muted-foreground">
                  Page {safePage + 1} of {pageCount}
                </span>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safePage <= 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safePage >= pageCount - 1}
                    onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                  >
                    Next
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function historicalDayExplorer(
  dateIst: string,
  kind: "created" | "resolved",
  rangeFrom: string,
  rangeTo: string,
): SupportAnalyticsTicketExplorerRequest {
  return {
    source: "historical",
    title: kind === "created" ? "Tickets created" : "Tickets resolved",
    subtitle: `${formatCalendarDate(dateIst)} (IST) · ${kind === "created" ? "Created" : "Resolved"}`,
    exportFileName: `historical-${kind}-${dateIst}.csv`,
    queryParams: {
      kind,
      dateIst,
      from: rangeFrom,
      to: rangeTo,
      limit: "500",
    },
  };
}
