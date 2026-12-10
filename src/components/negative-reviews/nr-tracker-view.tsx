import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Empty, ErrorBlock, LoadingBlock } from "@/components/bits";
import { FilterChips } from "@/components/design/filter-chips";
import { TruncatedHoverField } from "@/components/truncated-hover-field";
import { api } from "@/lib/api";
import { formatAgentShortName, formatNrDisplayDate } from "@/components/negative-reviews/format-display";
import { FreshdeskTicketLink } from "@/lib/freshdesk-ticket";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { ROOT_CAUSES } from "./constants";
import { nrDateQuery, useNrLayout } from "./nr-context";
import { NrReviewDrawer } from "./nr-review-drawer";
import type { ReviewRow } from "./types";

type SortKey =
  | "addedDate"
  | "ticketDate"
  | "ticketNumber"
  | "agent"
  | "summary"
  | "rootCause"
  | "coaching"
  | "ack"
  | "reviewDate";

export function NrTrackerView() {
  const { canMutate, readOnly } = useAuth();
  const canReviewRecords = canMutate("negative_reviews.manage") && !readOnly;
  const { dateFrom, dateTo, dateField } = useNrLayout();
  const [searchParams, setSearchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get("q") || "");
  const [page, setPage] = useState(Number(searchParams.get("page") || 1));
  const [sort, setSort] = useState<SortKey>((searchParams.get("sort") as SortKey) || "addedDate");
  const [sortDir, setSortDir] = useState<"asc" | "desc">(
    searchParams.get("sortDir") === "asc" ? "asc" : "desc",
  );
  const [drawerId, setDrawerId] = useState<string | null>(searchParams.get("id") || searchParams.get("review"));
  const [drawerMode, setDrawerMode] = useState<"view" | "review">("view");
  const [deleteTarget, setDeleteTarget] = useState<ReviewRow | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const client = useQueryClient();

  const remove = useMutation({
    mutationFn: (payload: { id: string; reason: string }) =>
      api(`/api/negative-reviews/${payload.id}`, {
        method: "DELETE",
        body: JSON.stringify({ reason: payload.reason }),
      }),
    onSuccess: () => {
      toast.success("DSAT record deleted");
      setDeleteTarget(null);
      setDeleteReason("");
      void client.invalidateQueries({ queryKey: ["nr-list"] });
      void client.invalidateQueries({ queryKey: ["nr-dashboard"] });
      void client.invalidateQueries({ queryKey: ["support-analytics", "csat"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const baseQs = useMemo(() => {
    const p = nrDateQuery(dateFrom, dateTo, dateField);
    for (const key of ["status", "rootCause", "coachingNeeded", "coachingStatus", "ack", "agentId", "reviewOverdue"]) {
      const v = searchParams.get(key);
      if (v) p.set(key, v);
    }
    if (q) p.set("q", q);
    p.set("page", String(page));
    p.set("pageSize", "50");
    p.set("sort", sort);
    p.set("sortDir", sortDir);
    return p.toString();
  }, [dateFrom, dateTo, dateField, searchParams, q, page, sort, sortDir]);

  const agents = useQuery({
    queryKey: ["nr-agents"],
    queryFn: () => api<{ agents: { id: string; name: string }[] }>("/api/negative-reviews/agents"),
  });

  const list = useQuery({
    queryKey: ["nr-list", baseQs],
    queryFn: () =>
      api<{
        items: ReviewRow[];
        total: number;
        page: number;
        pageSize: number;
        summary?: { pending: number; pendingOverdue: number; ackPending: number };
      }>(`/api/negative-reviews?${baseQs}`),
  });

  const setFilter = (key: string, value: string) => {
    const p = new URLSearchParams(searchParams);
    if (value && value !== "all") p.set(key, value);
    else p.delete(key);
    p.delete("page");
    const merged = nrDateQuery(dateFrom, dateTo, dateField);
    p.forEach((v, k) => merged.set(k, v));
    setSearchParams(merged, { replace: true });
    setPage(1);
  };

  const openRow = (row: ReviewRow, mode: "view" | "review" = "view") => {
    setDrawerId(row.id);
    setDrawerMode(mode);
  };

  function toggleSort(key: SortKey) {
    if (sort === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSort(key);
      setSortDir(key === "addedDate" ? "desc" : "asc");
    }
  }

  const summary = list.data?.summary;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 text-sm">
        <button type="button" className="rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted/50" onClick={() => setFilter("status", "pending")}>
          Pending {summary?.pending ?? "…"}
        </button>
        <button type="button" className="rounded-full border px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-500/10 dark:text-red-300" onClick={() => setFilter("reviewOverdue", "1")}>
          Overdue {summary?.pendingOverdue ?? "…"}
        </button>
        <button type="button" className="rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted/50" onClick={() => setFilter("ack", "pending")}>
          Ack pending {summary?.ackPending ?? "…"}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card/60 p-3">
        <Input
          placeholder="Search ticket, summary, agent…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="h-9 min-w-[12rem] flex-1 bg-background"
        />
        <FilterChips
          value={searchParams.get("status") || "all"}
          onChange={(v) => setFilter("status", v === "all" ? "" : v)}
          options={[
            { value: "all", label: "All status" },
            { value: "pending", label: "Pending" },
            { value: "reviewed", label: "Reviewed" },
            { value: "not_required", label: "Not required" },
          ]}
        />
        <Select value={searchParams.get("rootCause") || "all"} onValueChange={(v) => setFilter("rootCause", v)}>
          <SelectTrigger className="h-9 w-[10rem]"><SelectValue placeholder="Root cause" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All causes</SelectItem>
            <SelectItem value="needs_root_cause">Needs root cause</SelectItem>
            {ROOT_CAUSES.map((c) => (
              <SelectItem key={c} value={c}>{c}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={searchParams.get("coachingStatus") || "all"} onValueChange={(v) => setFilter("coachingStatus", v)}>
          <SelectTrigger className="h-9 w-[9rem]"><SelectValue placeholder="Coaching" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Coaching</SelectItem>
            <SelectItem value="Not Required">Not required</SelectItem>
            <SelectItem value="Pending">Pending</SelectItem>
            <SelectItem value="Done">Done</SelectItem>
          </SelectContent>
        </Select>
        <Select value={searchParams.get("ack") || "all"} onValueChange={(v) => setFilter("ack", v)}>
          <SelectTrigger className="h-9 w-[9rem]"><SelectValue placeholder="Ack" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Ack</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="yes">Yes</SelectItem>
          </SelectContent>
        </Select>
        <Select value={searchParams.get("agentId") || "all"} onValueChange={(v) => setFilter("agentId", v)}>
          <SelectTrigger className="h-9 w-[9rem]"><SelectValue placeholder="Agent" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All agents</SelectItem>
            {(agents.data?.agents ?? []).map((a) => (
              <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {list.isLoading ? <LoadingBlock /> : null}
      {list.isError ? <ErrorBlock message={list.error.message} /> : null}
      {!list.isLoading && list.data?.items.length === 0 ? (
        <Empty title="No negative reviews in this view." body="Adjust filters or date range." />
      ) : null}

      {list.data && list.data.items.length > 0 ? (
        <div className="rounded-xl border bg-card shadow-[var(--shadow-card)]">
          <table className="w-full table-fixed text-sm">
            <colgroup>
              <col className="w-[5.25rem]" />
              <col className="w-[5.25rem]" />
              <col className="w-[4.5rem]" />
              <col className="w-[4.75rem]" />
              <col />
              <col className="w-[5.5rem]" />
              <col className="w-[4.25rem]" />
              <col className="w-[8.5rem]" />
              <col className="w-[2.75rem]" />
              <col className="w-[5.25rem]" />
              <col className="w-[4.5rem]" />
            </colgroup>
            <thead className="border-b bg-muted/30 text-left text-[10px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <SortTh label="Added" active={sort === "addedDate"} dir={sortDir} onClick={() => toggleSort("addedDate")} />
                <SortTh label="Ticket date" active={sort === "ticketDate"} dir={sortDir} onClick={() => toggleSort("ticketDate")} />
                <SortTh label="Ticket #" active={sort === "ticketNumber"} dir={sortDir} onClick={() => toggleSort("ticketNumber")} />
                <SortTh label="Agent" active={sort === "agent"} dir={sortDir} onClick={() => toggleSort("agent")} />
                <th className="px-2 py-2 font-medium">Summary</th>
                <SortTh label="Root cause" active={sort === "rootCause"} dir={sortDir} onClick={() => toggleSort("rootCause")} />
                <SortTh label="Coaching" active={sort === "coaching"} dir={sortDir} onClick={() => toggleSort("coaching")} />
                <th className="px-2 py-2 font-medium">Status</th>
                <SortTh label="Ack" active={sort === "ack"} dir={sortDir} onClick={() => toggleSort("ack")} />
                <SortTh label="Reviewed on" active={sort === "reviewDate"} dir={sortDir} onClick={() => toggleSort("reviewDate")} />
                <th className="px-2 py-2 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((row) => (
                <tr key={row.id} className="border-t hover:bg-muted/30">
                  <td className="whitespace-nowrap px-2 py-2 text-xs tabular-nums text-muted-foreground">
                    {formatNrDisplayDate(row.addedDateIst ?? row.ticketDate)}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-xs tabular-nums text-muted-foreground">
                    {formatNrDisplayDate(row.ticketDate)}
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap text-xs">
                    <FreshdeskTicketLink ticketRef={row.ticketNumber} />
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap text-xs">
                    <span className="font-medium" title={row.agentName}>
                      {formatAgentShortName(row.agentName)}
                    </span>
                  </td>
                  <td className="min-w-0 px-2 py-2">
                    {row.autoFetched ? (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        Auto-fetched
                      </span>
                    ) : (
                      <TruncatedHoverField
                        variant="inline"
                        value={row.summaryPreview || row.summaryOfIssue}
                        popoverTitle="Summary"
                        className="max-w-full text-xs"
                      />
                    )}
                  </td>
                  <td className="truncate px-2 py-2 text-xs" title={row.rootCause ?? undefined}>
                    {row.supervisorReviewPending ? (
                      "—"
                    ) : row.needsRootCause ? (
                      <span className="text-amber-800 dark:text-amber-200">Needs root cause</span>
                    ) : (
                      (row.rootCause ?? "—")
                    )}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-xs">{coachingCell(row)}</td>
                  <td className="px-2 py-2 text-xs whitespace-nowrap">
                    <TrackerStatusLine row={row} />
                  </td>
                  <td className="px-2 py-2 text-xs whitespace-nowrap">
                    {row.supervisorReviewPending || row.acknowledgedByAgent == null ? "—" : row.acknowledgedByAgent ? "Yes" : "No"}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-xs text-muted-foreground">
                    {formatNrDisplayDate(row.reviewDate)}
                  </td>
                  <td className="px-2 py-2 text-right whitespace-nowrap">
                    {row.supervisorReviewPending && canReviewRecords ? (
                      <Button type="button" size="sm" className="h-8 px-2.5" onClick={() => openRow(row, "review")}>
                        Review
                      </Button>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <Button type="button" size="sm" variant="ghost" className="h-8 px-2.5" onClick={() => openRow(row, "view")}>
                          Open
                        </Button>
                        {row.actions?.delete && !readOnly ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-8 px-2.5 text-destructive hover:text-destructive"
                            onClick={() => {
                              setDeleteTarget(row);
                              setDeleteReason("");
                            }}
                          >
                            Delete
                          </Button>
                        ) : null}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {list.data && list.data.total > list.data.pageSize ? (
        <div className="flex items-center gap-2 text-sm">
          <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <span className="text-muted-foreground">
            Page {list.data.page} · {list.data.total} records
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page * list.data.pageSize >= list.data.total}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      ) : null}

      <NrReviewDrawer
        id={drawerId}
        mode={drawerMode}
        onClose={() => {
          setDrawerId(null);
          setDrawerMode("view");
        }}
        onModeChange={setDrawerMode}
      />

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete DSAT record</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Ticket {deleteTarget?.ticketNumber}. Requires a reason; record is hidden from CSAT and will not be re-imported.
          </p>
          <div className="space-y-1">
            <Label>Reason (required)</Label>
            <Textarea value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} rows={3} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={!deleteTarget || deleteReason.trim().length < 3 || remove.isPending}
              onClick={() => {
                if (!deleteTarget) return;
                remove.mutate({ id: deleteTarget.id, reason: deleteReason.trim() });
              }}
            >
              Delete record
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function exclusionTooltip(row: ReviewRow) {
  const parts: string[] = [];
  if (row.performanceExcludedReason) parts.push(row.performanceExcludedReason);
  if (row.performanceExcludedAt) {
    parts.push(new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(row.performanceExcludedAt)));
  }
  return parts.length ? parts.join(" · ") : "Excluded from performance";
}

function coachingCell(row: ReviewRow) {
  if (row.supervisorReviewPending) return "—";
  if (row.coachingStatus) {
    if (row.coachingStatus === "Not Required") return "Not req.";
    return row.coachingStatus;
  }
  if (row.coachingNeeded == null) return "—";
  return row.coachingNeeded ? "Yes" : "No";
}

function TrackerStatusLine({ row }: { row: ReviewRow }) {
  if (row.performanceExcluded) {
    return (
      <span
        className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
        title={exclusionTooltip(row)}
      >
        Excluded
      </span>
    );
  }
  const label = row.supervisorReviewPending
    ? "Pending"
    : row.coachingStatus === "Pending"
      ? "Pending"
      : row.coachingStatus ?? "Reviewed";
  const sla = row.supervisorReviewSla;
  if (!sla) {
    return <span className="text-foreground">{label}</span>;
  }
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <span className="font-medium text-foreground">{label}</span>
      <span className="text-muted-foreground">·</span>
      <span
        className={cn(
          "font-medium",
          sla.tone === "red" ? "text-red-700 dark:text-red-300" : "text-amber-800 dark:text-amber-200",
        )}
      >
        {sla.label}
      </span>
    </span>
  );
}

function SortTh({
  label,
  active,
  dir,
  onClick,
}: {
  label: string;
  active: boolean;
  dir: "asc" | "desc";
  onClick: () => void;
}) {
  return (
    <th className="px-2 py-2 font-medium">
      <button type="button" className="inline-flex items-center gap-1 hover:text-foreground" onClick={onClick}>
        {label}
        {active ? (dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />) : null}
      </button>
    </th>
  );
}
