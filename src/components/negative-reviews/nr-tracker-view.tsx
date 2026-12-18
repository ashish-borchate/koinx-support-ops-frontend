import { useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, CloudDownload, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Empty, ErrorBlock, LoadingBlock } from "@/components/bits";
import { api } from "@/lib/api";
import { formatAgentShortName, formatNrDisplayDate } from "@/components/negative-reviews/format-display";
import { FreshdeskTicketLink } from "@/lib/freshdesk-ticket";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { DsatFollowUpModal, type CsatFollowUpView } from "@/components/support-analytics/dsat-follow-up-modal";
import {
  AUTO_FETCH_SUMMARY_PLACEHOLDER,
  ROOT_CAUSE_CHIP_STYLE,
  ROOT_CAUSE_TRACKER_LABEL,
  ROOT_CAUSES,
} from "./constants";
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

const COL = {
  ticketDate: 110,
  ticket: 88,
  agent: 120,
  rootCause: 160,
  coaching: 72,
  status: 140,
  followUp: 140,
  ack: 72,
  reviewed: 110,
  action: 40,
} as const;

export function NrTrackerView() {
  const { canMutate, readOnly, effective } = useAuth();
  const canReviewRecords = canMutate("negative_reviews.manage") && !readOnly;
  const canManageFollowUp =
    !readOnly && (effective?.roleKey === "admin" || canMutate("negative_reviews.manage"));
  const [followUpRow, setFollowUpRow] = useState<ReviewRow | null>(null);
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
    for (const key of [
      "status",
      "rootCause",
      "coachingNeeded",
      "coachingStatus",
      "ack",
      "agentId",
      "reviewOverdue",
      "ids",
    ]) {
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
        summary?: { pending: number; pendingOverdue: number; followUpPending: number; ackPending: number };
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
  const statusValue = searchParams.get("status") || "all";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 text-sm">
        <CounterPill variant="amber" onClick={() => setFilter("status", "pending")}>
          Pending review {summary?.pending ?? "…"}
        </CounterPill>
        <CounterPill variant="red" onClick={() => setFilter("reviewOverdue", "1")}>
          Overdue {summary?.pendingOverdue ?? "…"}
        </CounterPill>
        <CounterPill variant="amber" onClick={() => setFilter("status", "follow_up_pending")}>
          Follow-up pending {summary?.followUpPending ?? "…"}
        </CounterPill>
        <CounterPill variant="neutral" onClick={() => setFilter("ack", "pending")}>
          Ack pending {summary?.ackPending ?? "…"}
        </CounterPill>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card/60 p-3">
        <Input
          placeholder="Search ticket, summary, agent…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="h-9 min-w-[11rem] flex-1 bg-background sm:max-w-xs"
        />
        <Select value={statusValue} onValueChange={(v) => setFilter("status", v)}>
          <SelectTrigger className="h-9 w-[7.75rem] shrink-0">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All status</SelectItem>
            <SelectItem value="pending">Pending review</SelectItem>
            <SelectItem value="reviewed">Reviewed</SelectItem>
            <SelectItem value="follow_up_done">Follow-up done</SelectItem>
            <SelectItem value="follow_up_pending">Follow-up pending</SelectItem>
            <SelectItem value="excluded">Excluded</SelectItem>
          </SelectContent>
        </Select>
        <Select value={searchParams.get("rootCause") || "all"} onValueChange={(v) => setFilter("rootCause", v)}>
          <SelectTrigger className="h-9 w-[8.25rem] shrink-0">
            <SelectValue placeholder="Root cause" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All causes</SelectItem>
            <SelectItem value="needs_root_cause">Needs root cause</SelectItem>
            {ROOT_CAUSES.map((c) => (
              <SelectItem key={c} value={c}>
                {ROOT_CAUSE_TRACKER_LABEL[c]?.short ?? c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={searchParams.get("coachingStatus") || "all"} onValueChange={(v) => setFilter("coachingStatus", v)}>
          <SelectTrigger className="h-9 w-[7.5rem] shrink-0">
            <SelectValue placeholder="Coaching" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Coaching</SelectItem>
            <SelectItem value="Not Required">Not required</SelectItem>
            <SelectItem value="Pending">Pending</SelectItem>
            <SelectItem value="Done">Done</SelectItem>
          </SelectContent>
        </Select>
        <Select value={searchParams.get("ack") || "all"} onValueChange={(v) => setFilter("ack", v)}>
          <SelectTrigger className="h-9 w-[6.5rem] shrink-0">
            <SelectValue placeholder="Ack" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Ack</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="yes">Yes</SelectItem>
          </SelectContent>
        </Select>
        <Select value={searchParams.get("agentId") || "all"} onValueChange={(v) => setFilter("agentId", v)}>
          <SelectTrigger className="h-9 w-[7.5rem] shrink-0">
            <SelectValue placeholder="Agent" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All agents</SelectItem>
            {(agents.data?.agents ?? []).map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.name}
              </SelectItem>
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
        <div className="max-h-[min(70vh,48rem)] overflow-auto rounded-xl border bg-card shadow-[var(--shadow-card)]">
          <table className="w-full table-fixed text-sm">
            <colgroup>
              <col style={{ width: COL.ticketDate }} />
              <col style={{ width: COL.ticket }} />
              <col style={{ width: COL.agent }} />
              <col />
              <col style={{ width: COL.rootCause }} />
              <col style={{ width: COL.coaching }} />
              <col style={{ width: COL.status }} />
              <col style={{ width: COL.followUp }} />
              <col style={{ width: COL.ack }} />
              <col style={{ width: COL.reviewed }} />
              <col style={{ width: COL.action }} />
            </colgroup>
            <thead className="sticky top-0 z-[1] border-b bg-muted/50 text-left text-xs font-medium text-muted-foreground backdrop-blur-sm">
              <tr>
                <SortTh label="Ticket date" active={sort === "ticketDate"} dir={sortDir} onClick={() => toggleSort("ticketDate")} />
                <SortTh label="Ticket #" active={sort === "ticketNumber"} dir={sortDir} nowrap onClick={() => toggleSort("ticketNumber")} />
                <SortTh label="Agent" active={sort === "agent"} dir={sortDir} onClick={() => toggleSort("agent")} />
                <th className="min-w-[260px] px-2 py-2.5 font-medium">Summary</th>
                <SortTh label="Root cause" active={sort === "rootCause"} dir={sortDir} onClick={() => toggleSort("rootCause")} />
                <SortTh label="Coaching" active={sort === "coaching"} dir={sortDir} onClick={() => toggleSort("coaching")} />
                <th className="px-2 py-2.5 font-medium">Status</th>
                <th className="px-2 py-2.5 font-medium">Follow-up</th>
                <SortTh label="Ack" active={sort === "ack"} dir={sortDir} onClick={() => toggleSort("ack")} />
                <SortTh label="Reviewed on" active={sort === "reviewDate"} dir={sortDir} onClick={() => toggleSort("reviewDate")} />
                <th className="px-1 py-2.5 pr-2 text-right font-medium" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((row) => (
                <tr
                  key={row.id}
                  className="h-16 cursor-pointer border-t hover:bg-muted/30"
                  onClick={() => openRow(row, "view")}
                >
                  <td className="truncate px-2 py-2 align-middle text-xs tabular-nums text-muted-foreground">
                    {formatNrDisplayDate(row.ticketDate)}
                  </td>
                  <td className="px-1 py-2 align-middle text-xs whitespace-nowrap">
                    <span className="inline-flex items-center gap-0.5">
                      {row.autoFetched ? (
                        <span title="Auto-fetched from Freshdesk">
                          <CloudDownload className="size-3 shrink-0 text-muted-foreground" aria-hidden />
                        </span>
                      ) : null}
                      <FreshdeskTicketLink ticketRef={row.ticketNumber} className="text-xs" />
                    </span>
                  </td>
                  <td className="truncate px-2 py-2 align-middle text-xs">
                    <span className="font-medium" title={row.agentName}>
                      {formatAgentShortName(row.agentName)}
                    </span>
                  </td>
                  <td className="min-w-0 px-2 py-2 align-middle">
                    <SummaryCell row={row} />
                  </td>
                  <td className="px-2 py-2 align-middle">
                    <RootCauseCell row={row} />
                  </td>
                  <td className="px-2 py-2 align-middle">
                    <CoachingCell row={row} />
                  </td>
                  <td className="px-2 py-2 align-middle">
                    <StatusCell row={row} />
                  </td>
                  <td className="px-2 py-2 align-middle" onClick={(e) => e.stopPropagation()}>
                    <FollowUpCell row={row} canManageFollowUp={canManageFollowUp} onOpen={() => setFollowUpRow(row)} />
                  </td>
                  <td className="px-2 py-2 align-middle">
                    <AckCell row={row} />
                  </td>
                  <td className="truncate px-2 py-2 align-middle text-xs text-muted-foreground">
                    {formatNrDisplayDate(row.reviewDate)}
                  </td>
                  <td className="px-1 py-2 pr-2 align-middle" onClick={(e) => e.stopPropagation()}>
                    <RowActions
                      row={row}
                      canReview={canReviewRecords}
                      showDelete={Boolean(row.actions?.delete && !readOnly)}
                      onReview={() => openRow(row, "review")}
                      onDelete={() => {
                        setDeleteTarget(row);
                        setDeleteReason("");
                      }}
                    />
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
        canManageFollowUp={canManageFollowUp}
        onClose={() => {
          setDrawerId(null);
          setDrawerMode("view");
        }}
        onModeChange={setDrawerMode}
      />

      {followUpRow?.csatResponseId ? (
        <DsatFollowUpModal
          open={Boolean(followUpRow)}
          onOpenChange={(o) => !o && setFollowUpRow(null)}
          ratingId={followUpRow.csatResponseId}
          followUp={
            (followUpRow.followUp as CsatFollowUpView | undefined) ?? {
              done: false,
              summary: null,
              outcome: null,
              doneByName: null,
              doneAt: null,
              onTime: null,
              doneLabel: null,
              timingLabel: null,
            }
          }
          canEdit={Boolean(canManageFollowUp && followUpRow.canManageFollowUp)}
          analysisQueryKey={["nr-list"]}
        />
      ) : null}

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete rating</DialogTitle>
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
              Delete rating
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RowActions({
  row,
  canReview,
  showDelete,
  onReview,
  onDelete,
}: {
  row: ReviewRow;
  canReview: boolean;
  showDelete: boolean;
  onReview: () => void;
  onDelete: () => void;
}) {
  const pending = Boolean(row.supervisorReviewPending);
  if (!showDelete && !(pending && canReview)) return null;
  return (
    <div className="flex items-center justify-end">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon-sm" className="shrink-0" aria-label="More actions" title="More actions">
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          {pending && canReview ? <DropdownMenuItem onClick={onReview}>Review</DropdownMenuItem> : null}
          {showDelete ? (
            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={onDelete}>
              Delete rating
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function hasEditableSummary(row: ReviewRow) {
  const text = (row.summaryOfIssue || row.summaryPreview || "").trim();
  if (!text) return false;
  if (text === AUTO_FETCH_SUMMARY_PLACEHOLDER) return false;
  if (row.autoFetched && isAutoFetchPlaceholderSummary(text)) return false;
  return true;
}

function isAutoFetchPlaceholderSummary(text: string) {
  return /^auto[- ]fetched/i.test(text) || text.toLowerCase().includes("review it");
}

function SummaryCell({ row }: { row: ReviewRow }) {
  const full = hasEditableSummary(row)
    ? row.summaryOfIssue || row.summaryPreview
    : row.customerFeedbackPreview || "";
  if (!full) return <span className="text-xs text-muted-foreground">No summary yet</span>;
  const display = hasEditableSummary(row) ? row.summaryPreview || row.summaryOfIssue : row.customerFeedbackPreview;
  return (
    <p className="line-clamp-2 text-xs leading-snug text-foreground" title={full}>
      {display}
    </p>
  );
}

function RootCauseCell({ row }: { row: ReviewRow }) {
  if (row.supervisorReviewPending) return <DashCell />;
  if (row.needsRootCause) {
    return (
      <TrackerPill variant="amber" title="Needs root cause">
        Needs cause
      </TrackerPill>
    );
  }
  if (row.performanceExcluded) {
    const reason = row.performanceExcludedReason?.trim();
    const label = reason ? `Excluded · ${reason}` : "Excluded";
    return (
      <TrackerPill variant="muted" title={reason || exclusionTooltip(row)} className="max-w-full truncate">
        {label}
      </TrackerPill>
    );
  }
  if (!row.rootCause) return <DashCell />;
  const mapped = ROOT_CAUSE_TRACKER_LABEL[row.rootCause];
  const short = mapped?.short ?? row.rootCause;
  const full = mapped?.full ?? row.rootCause;
  const chip = ROOT_CAUSE_CHIP_STYLE[row.rootCause];
  return (
    <Badge
      variant="outline"
      className="max-w-full truncate px-1.5 py-0 text-[10px] font-medium"
      style={chip ? { backgroundColor: chip.bg, color: chip.text, borderColor: chip.border } : undefined}
      title={full}
    >
      {short}
    </Badge>
  );
}

function AckCell({ row }: { row: ReviewRow }) {
  if (row.supervisorReviewPending || row.coachingNeeded !== true) return <DashCell />;
  if (row.acknowledgedByAgent) {
    return <TrackerPill variant="green">Yes</TrackerPill>;
  }
  return <TrackerPill variant="amber">Pending</TrackerPill>;
}

function followUpDoneTooltip(fu: NonNullable<ReviewRow["followUp"]>) {
  const parts: string[] = [];
  if (fu.doneLabel) parts.push(fu.doneLabel.replace(/^Done · /, ""));
  if (fu.timingLabel) parts.push(fu.timingLabel);
  return parts.length ? parts.join(" · ") : "Follow-up completed";
}

function FollowUpCell({ row, canManageFollowUp, onOpen }: { row: ReviewRow; canManageFollowUp: boolean; onOpen: () => void }) {
  if (row.followUpTracked === false && !row.followUp?.done) {
    if (!row.csatResponseId) return <DashCell />;
    return (
      <button type="button" onClick={onOpen} className="max-w-full">
        <TrackerPill variant="muted">Not tracked</TrackerPill>
      </button>
    );
  }
  if (!row.followUp) {
    if (row.csatResponseId && row.followUpTracked) {
      return (
        <button type="button" onClick={onOpen} className="max-w-full">
          <TrackerPill variant={canManageFollowUp ? "amber" : "muted"}>Due in —</TrackerPill>
        </button>
      );
    }
    return <DashCell />;
  }
  const fu = row.followUp;
  if (fu.done) {
    const late = fu.timingLabel === "late";
    if (late) {
      return (
        <button type="button" onClick={onOpen} title={followUpDoneTooltip(fu)} className="max-w-full">
          <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/5 px-2 py-0.5 text-[10px] font-medium text-emerald-800 dark:text-emerald-200">
            <span aria-hidden>✓</span> Done <span className="text-amber-700 dark:text-amber-300">late</span>
          </span>
        </button>
      );
    }
    return (
      <button type="button" onClick={onOpen} title={followUpDoneTooltip(fu)} className="max-w-full">
        <TrackerPill variant="green">
          <span className="mr-0.5" aria-hidden>
            ✓
          </span>
          Done
        </TrackerPill>
      </button>
    );
  }
  const tone = fu.slaTone === "red" ? "red" : fu.slaTone === "amber" ? "amber" : "neutral";
  const label = fu.slaLabel?.replace(/^Due in /, "Due in ") ?? "Pending";
  return (
    <button type="button" onClick={onOpen} className="max-w-full">
      <TrackerPill variant={tone}>
        <span className="font-bold leading-none" aria-hidden>
          ●
        </span>{" "}
        {label}
      </TrackerPill>
    </button>
  );
}

function DashCell() {
  return <span className="block text-center text-xs text-muted-foreground">—</span>;
}

function CoachingCell({ row }: { row: ReviewRow }) {
  if (row.supervisorReviewPending) return <DashCell />;
  if (row.coachingNeeded !== true) return <DashCell />;
  if (row.coachingStatus === "Done" || row.linkedCoaching?.status === "Completed") {
    return (
      <Badge className="border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0 text-[10px] font-medium text-emerald-800 dark:text-emerald-200">
        Done
      </Badge>
    );
  }
  return (
    <Badge className="border-amber-500/40 bg-amber-500/10 px-1.5 py-0 text-[10px] font-medium text-amber-900 dark:text-amber-100">
      Needed
    </Badge>
  );
}

function exclusionTooltip(row: ReviewRow) {
  const parts: string[] = [];
  if (row.performanceExcludedReason) parts.push(row.performanceExcludedReason);
  if (row.performanceExcludedAt) {
    parts.push(
      new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(
        new Date(row.performanceExcludedAt),
      ),
    );
  }
  return parts.length ? parts.join(" · ") : "Excluded from performance";
}

function StatusCell({ row }: { row: ReviewRow }) {
  const status = row.reviewStatus ?? (row.supervisorReviewPending ? "pending_review" : "reviewed");
  const label = row.reviewStatusLabel ?? (status === "pending_review" ? "Pending review" : status === "follow_up_done" ? "Follow-up done" : "Reviewed");
  const sla = row.supervisorReviewSla;
  const reviewOverdue = status === "pending_review" && sla?.tone === "red";

  if (reviewOverdue) {
    return <TrackerPill variant="red">Overdue</TrackerPill>;
  }
  if (status === "pending_review") {
    return <TrackerPill variant="amber">{label}</TrackerPill>;
  }
  if (status === "follow_up_done") {
    return <TrackerPill variant="green">{label}</TrackerPill>;
  }
  return <TrackerPill variant="blue">{label}</TrackerPill>;
}

type PillVariant = "neutral" | "amber" | "red" | "green" | "blue" | "muted";

const PILL_VARIANT_CLASS: Record<PillVariant, string> = {
  neutral: "border-border/70 bg-muted/40 text-foreground",
  amber: "border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-100",
  red: "border-red-500/40 bg-red-500/10 text-red-800 dark:text-red-200",
  green: "border-emerald-500/35 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100",
  blue: "border-blue-500/35 bg-blue-500/10 text-blue-900 dark:text-blue-100",
  muted: "border-border/60 bg-muted/30 text-muted-foreground",
};

function TrackerPill({
  children,
  variant,
  title,
  className,
}: {
  children: ReactNode;
  variant: PillVariant;
  title?: string;
  className?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex max-w-full items-center gap-1 truncate rounded-full border px-2 py-0.5 text-[10px] font-medium leading-none whitespace-nowrap",
        PILL_VARIANT_CLASS[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}

function CounterPill({
  children,
  variant,
  onClick,
}: {
  children: ReactNode;
  variant: PillVariant;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors hover:opacity-90",
        PILL_VARIANT_CLASS[variant],
      )}
    >
      <span className="size-1.5 shrink-0 rounded-full bg-current opacity-80" aria-hidden />
      {children}
    </button>
  );
}

function SortTh({
  label,
  active,
  dir,
  nowrap,
  onClick,
}: {
  label: string;
  active: boolean;
  dir: "asc" | "desc";
  nowrap?: boolean;
  onClick: () => void;
}) {
  return (
    <th className={cn("px-2 py-2.5 font-medium", nowrap && "whitespace-nowrap")}>
      <button type="button" className="inline-flex items-center gap-1 hover:text-foreground" onClick={onClick}>
        {label}
        {active ? (dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />) : null}
      </button>
    </th>
  );
}