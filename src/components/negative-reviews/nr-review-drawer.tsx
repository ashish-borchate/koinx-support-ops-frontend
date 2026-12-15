import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ActivityTimeline, Empty, ErrorBlock, LoadingBlock } from "@/components/bits";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { FreshdeskTicketLink } from "@/lib/freshdesk-ticket";
import { DsatFollowUpModal, type CsatFollowUpView } from "@/components/support-analytics/dsat-follow-up-modal";
import { cn } from "@/lib/utils";
import { formatNrDisplayDate } from "@/components/negative-reviews/format-display";
import {
  AUTO_FETCH_SUMMARY_PLACEHOLDER,
  ROOT_CAUSE_EXCLUDE_PERFORMANCE,
  ROOT_CAUSES,
  SOFT_CATEGORIES,
} from "./constants";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ReviewRow } from "./types";

type Props = {
  id: string | null;
  mode: "view" | "review";
  canManageFollowUp?: boolean;
  onClose: () => void;
  onModeChange: (mode: "view" | "review") => void;
};

export function NrReviewDrawer({ id, mode, canManageFollowUp = false, onClose, onModeChange }: Props) {
  const { canMutate, readOnly } = useAuth();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const [followUpOpen, setFollowUpOpen] = useState(false);
  const client = useQueryClient();
  const detail = useQuery({
    queryKey: ["nr-detail", id],
    enabled: Boolean(id),
    queryFn: () =>
      api<{
        item: ReviewRow;
        activity: { id: string; summary: string; actorName: string; createdAt: string; action?: string }[];
        csat: {
          responseId: string;
          feedbackText: string;
          primaryScore: number | null;
          classification?: string | null;
          canManageFollowUp?: boolean;
          followUp: (CsatFollowUpView & {
            slaLabel?: string | null;
            slaTone?: "muted" | "amber" | "red" | null;
            outcome?: string | null;
          }) | null;
        } | null;
      }>(`/api/negative-reviews/${id}`),
  });

  const item = detail.data?.item;
  const reviewing = mode === "review" && Boolean(item?.supervisorReviewPending);

  const coachingDone = useMutation({
    mutationFn: () => api(`/api/negative-reviews/${id}/coaching-done`, { method: "POST" }),
    onSuccess: () => {
      toast.success("Coaching marked done");
      void client.invalidateQueries({ queryKey: ["nr-detail", id] });
      void client.invalidateQueries({ queryKey: ["nr-list"] });
      void client.invalidateQueries({ queryKey: ["nr-dashboard"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (reason: string) =>
      api(`/api/negative-reviews/${id}`, { method: "DELETE", body: JSON.stringify({ reason }) }),
    onSuccess: () => {
      toast.success("DSAT record deleted");
      setDeleteOpen(false);
      onClose();
      void client.invalidateQueries({ queryKey: ["nr-list"] });
      void client.invalidateQueries({ queryKey: ["nr-dashboard"] });
      void client.invalidateQueries({ queryKey: ["support-analytics", "csat"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const acknowledge = useMutation({
    mutationFn: () => api(`/api/negative-reviews/${id}/acknowledge`, { method: "POST" }),
    onSuccess: () => {
      toast.success("Coaching acknowledged");
      void client.invalidateQueries({ queryKey: ["nr-detail", id] });
      void client.invalidateQueries({ queryKey: ["nr-list"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Sheet open={Boolean(id)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        className="flex w-[min(100vw,720px)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[720px]"
      >
        {detail.isLoading ? (
          <DrawerPane className="p-8">
            <LoadingBlock />
          </DrawerPane>
        ) : detail.isError ? (
          <DrawerPane className="p-8">
            <ErrorBlock message={detail.error.message} />
          </DrawerPane>
        ) : !item ? (
          <DrawerPane className="p-8">
            <Empty title="Record not found" body="This review may have been removed." />
          </DrawerPane>
        ) : reviewing ? (
          <ReviewFormPane item={item} csat={detail.data?.csat} onDone={() => onModeChange("view")} onCancel={onClose} />
        ) : (
          <>
            <DrawerViewHeader item={item} csat={detail.data?.csat} />
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto px-5 py-4 md:grid-cols-[minmax(0,1fr)_11rem]">
              <div className="min-w-0 space-y-4">
                <DetailGrid
                  pairs={[
                    { label: "Ticket date", value: formatNrDisplayDate(item.ticketDate) },
                    { label: "Added", value: formatNrDisplayDate(item.addedDateIst) },
                    { label: "Reviewed on", value: formatNrDisplayDate(item.reviewDate) || "—" },
                    { label: "Agent", value: item.agentName },
                  ]}
                />
                {detail.data?.csat?.feedbackText ? (
                  <section className="space-y-2">
                    <h3 className="text-sm font-semibold">Customer feedback</h3>
                    <blockquote className="border-l-2 border-muted-foreground/30 pl-3 text-sm leading-relaxed text-foreground">
                      <p className="whitespace-pre-wrap">{detail.data.csat.feedbackText}</p>
                    </blockquote>
                  </section>
                ) : null}
                {!item.supervisorReviewPending ? (
                  <section className="space-y-2">
                    <h3 className="text-sm font-semibold">Review summary</h3>
                    {item.summaryOfIssue && item.summaryOfIssue !== AUTO_FETCH_SUMMARY_PLACEHOLDER ? (
                      <p className="whitespace-pre-wrap text-sm leading-relaxed">{item.summaryOfIssue}</p>
                    ) : (
                      <p className="text-sm text-muted-foreground">No review summary recorded.</p>
                    )}
                    <DetailGrid
                      pairs={[
                        { label: "Root cause", value: item.rootCause ?? "—" },
                        ...(item.performanceExcluded && item.performanceExcludedReason
                          ? [{ label: "Exclude reason", value: item.performanceExcludedReason }]
                          : []),
                        {
                          label: "Soft skills",
                          value:
                            item.softSkillsMissing == null
                              ? "—"
                              : item.softSkillsMissing
                                ? `Yes (${item.softSkillsCategories.join(", ") || "—"})`
                                : "No",
                        },
                        {
                          label: "Coaching",
                          value:
                            item.coachingNeeded == null
                              ? "—"
                              : item.coachingNeeded
                                ? item.coachingStatus ?? "Needed"
                                : "Not required",
                        },
                      ]}
                    />
                    {item.coachingNotes ? (
                      <p className="rounded-md border bg-muted/20 p-2 text-xs leading-relaxed whitespace-pre-wrap">
                        {item.coachingNotes}
                      </p>
                    ) : null}
                  </section>
                ) : null}
                {detail.data?.csat?.followUp ? (
                  <section className="space-y-2">
                    <h3 className="text-sm font-semibold">Follow-up</h3>
                    {detail.data.csat.followUp.done ? (
                      <>
                        <p className="text-xs text-muted-foreground">
                          {detail.data.csat.followUp.doneLabel}
                          {detail.data.csat.followUp.timingLabel
                            ? ` · ${detail.data.csat.followUp.timingLabel}`
                            : ""}
                        </p>
                        {detail.data.csat.followUp.outcome ? (
                          <p className="text-xs capitalize text-muted-foreground">
                            Outcome: {String(detail.data.csat.followUp.outcome).replace(/_/g, " ")}
                          </p>
                        ) : null}
                        <p className="whitespace-pre-wrap text-sm leading-relaxed">{detail.data.csat.followUp.summary}</p>
                      </>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm text-muted-foreground">
                          Pending
                          {detail.data.csat.followUp.slaLabel ? ` · ${detail.data.csat.followUp.slaLabel}` : ""}
                        </p>
                        {canManageFollowUp && detail.data.csat.canManageFollowUp ? (
                          <Button type="button" size="sm" variant="secondary" onClick={() => setFollowUpOpen(true)}>
                            Mark follow-up done
                          </Button>
                        ) : null}
                      </div>
                    )}
                  </section>
                ) : null}
              </div>
              <section className="min-w-0 md:border-l md:pl-4">
                <h3 className="text-sm font-semibold">History</h3>
                <div className="mt-2 max-h-[min(50vh,28rem)] overflow-y-auto">
                  <ActivityTimeline entries={detail.data?.activity ?? []} />
                </div>
              </section>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 border-t bg-muted/30 px-5 py-3">
              {item.supervisorReviewPending && canMutate("negative_reviews.manage") && !readOnly ? (
                <Button type="button" onClick={() => onModeChange("review")}>
                  Review
                </Button>
              ) : null}
              {item.actions?.markCoachingDone && !readOnly ? (
                <Button type="button" variant="secondary" onClick={() => coachingDone.mutate()} disabled={coachingDone.isPending}>
                  Mark coaching done
                </Button>
              ) : null}
              {item.actions?.acknowledge && !readOnly ? (
                <Button type="button" onClick={() => acknowledge.mutate()} disabled={acknowledge.isPending}>
                  Acknowledge
                </Button>
              ) : null}
              {item.linkedCoaching ? (
                <Button type="button" variant="ghost" asChild>
                  <Link to={item.linkedCoaching.href}>Coaching record</Link>
                </Button>
              ) : null}
              {item.actions?.delete && !readOnly ? (
                <Button type="button" variant="destructive" onClick={() => setDeleteOpen(true)}>
                  Delete
                </Button>
              ) : null}
              <Button type="button" variant="outline" onClick={onClose}>
                Close
              </Button>
            </div>
            <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Delete DSAT record</DialogTitle>
                </DialogHeader>
                <p className="text-sm text-muted-foreground">
                  Soft-deletes this rating from the tracker and all CSAT performance counts. Auto-fetch will not re-import
                  it. This cannot be undone from the UI.
                </p>
                <div className="space-y-1">
                  <Label>Reason (required)</Label>
                  <Textarea value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} rows={3} />
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setDeleteOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={deleteReason.trim().length < 3 || remove.isPending}
                    onClick={() => remove.mutate(deleteReason.trim())}
                  >
                    Delete record
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            {detail.data?.csat?.responseId && detail.data.csat.followUp ? (
              <DsatFollowUpModal
                open={followUpOpen}
                onOpenChange={setFollowUpOpen}
                ratingId={detail.data.csat.responseId}
                followUp={detail.data.csat.followUp}
                canEdit={Boolean(canManageFollowUp && detail.data.csat.canManageFollowUp)}
                analysisQueryKey={["nr-detail", id]}
              />
            ) : null}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function DrawerViewHeader({
  item,
  csat,
}: {
  item: ReviewRow;
  csat?: {
    primaryScore: number | null;
    classification?: string | null;
  } | null;
}) {
  const status = item.reviewStatus ?? (item.supervisorReviewPending ? "pending_review" : "reviewed");
  const statusLabel =
    item.reviewStatusLabel ??
    (status === "pending_review" ? "Pending review" : status === "follow_up_done" ? "Follow-up done" : "Reviewed");
  const overdue = status === "pending_review" && item.supervisorReviewSla?.tone === "red";
  const ratingLabel = (() => {
    const c = csat?.classification;
    const score = csat?.primaryScore;
    if (c === "neutral") return score != null ? `Neutral (${score})` : "Neutral";
    if (c === "negative") return score != null ? `Negative (${score})` : "Negative";
    return score != null ? `Rating ${score}` : null;
  })();

  return (
    <SheetHeader className="shrink-0 space-y-2 border-b px-5 py-4 text-left">
      <SheetTitle className="text-base font-semibold leading-snug">
        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>
            Ticket <FreshdeskTicketLink ticketRef={item.ticketNumber} />
          </span>
          <span className="text-muted-foreground font-normal" aria-hidden>
            ·
          </span>
          <span className="text-sm font-medium text-foreground">{item.agentName}</span>
          {ratingLabel ? (
            <>
              <span className="text-muted-foreground font-normal" aria-hidden>
                ·
              </span>
              <Badge variant="outline" className="text-[10px] font-medium">
                {ratingLabel}
              </Badge>
            </>
          ) : null}
          <span className="text-muted-foreground font-normal" aria-hidden>
            ·
          </span>
          <Badge
            className={cn(
              "text-[10px] font-medium",
              overdue && "border-red-500/40 bg-red-500/10 text-red-800 dark:text-red-200",
              status === "follow_up_done" && "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200",
              status === "pending_review" &&
                !overdue &&
                "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-100",
            )}
            variant={status === "reviewed" ? "secondary" : "default"}
          >
            {overdue ? "Overdue" : statusLabel}
          </Badge>
          {item.performanceExcluded ? (
            <Badge variant="outline" className="text-[10px] font-medium text-muted-foreground" title={item.performanceExcludedReason ?? undefined}>
              Excluded
            </Badge>
          ) : null}
        </span>
      </SheetTitle>
      {status === "pending_review" && item.supervisorReviewSla && !overdue ? (
        <p className="text-xs text-muted-foreground">{item.supervisorReviewSla.label}</p>
      ) : null}
    </SheetHeader>
  );
}

function DetailGrid({ pairs }: { pairs: { label: string; value: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-lg border border-border/60 bg-muted/10 px-3 py-2 text-xs">
      {pairs.map((p) => (
        <div key={p.label} className="contents">
          <dt className="text-muted-foreground">{p.label}</dt>
          <dd className="text-right font-medium text-foreground">{p.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function DrawerPane({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={className}>{children}</div>;
}

function ReviewFormPane({
  item,
  csat,
  onDone,
  onCancel,
}: {
  item: ReviewRow;
  csat?: { feedbackText: string } | null;
  onDone: () => void;
  onCancel: () => void;
}) {
  const client = useQueryClient();
  const agents = useQuery({
    queryKey: ["nr-agents"],
    queryFn: () => api<{ agents: { id: string; name: string }[] }>("/api/negative-reviews/agents"),
  });
  const [ticketDate, setTicketDate] = useState(item.ticketDate);
  const ticketNumber = item.ticketNumber;
  const [agentId, setAgentId] = useState(item.agentId);
  const [summary, setSummary] = useState("");
  const [rootCause, setRootCause] = useState("");
  const [performanceExcludeReason, setPerformanceExcludeReason] = useState("");
  const [softMissing, setSoftMissing] = useState<boolean | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [coachingNeeded, setCoachingNeeded] = useState<boolean | null>(null);
  const [coachingNotes, setCoachingNotes] = useState("");
  const [reviewDate, setReviewDate] = useState("");

  const save = useMutation({
    mutationFn: () =>
      api(`/api/negative-reviews/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          ticketDate,
          ticketNumber,
          agentId,
          summaryOfIssue: summary,
          rootCause,
          performanceExcludedReason:
            rootCause === ROOT_CAUSE_EXCLUDE_PERFORMANCE ? performanceExcludeReason.trim() : undefined,
          softSkillsMissing: softMissing,
          softSkillsCategories: softMissing ? categories : [],
          coachingNeeded,
          coachingNotes: coachingNeeded ? coachingNotes : "",
          reviewDate,
        }),
      }),
    onSuccess: () => {
      toast.success("DSAT review completed");
      void client.invalidateQueries({ queryKey: ["nr-list"] });
      void client.invalidateQueries({ queryKey: ["nr-dashboard"] });
      void client.invalidateQueries({ queryKey: ["nr-detail", item.id] });
      void client.invalidateQueries({ queryKey: ["support-analytics", "csat"] });
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const complete =
    summary.trim() &&
    summary.trim() !== AUTO_FETCH_SUMMARY_PLACEHOLDER &&
    rootCause &&
    (rootCause !== ROOT_CAUSE_EXCLUDE_PERFORMANCE || performanceExcludeReason.trim()) &&
    softMissing !== null &&
    coachingNeeded !== null &&
    reviewDate &&
    (!softMissing || categories.length > 0) &&
    (!coachingNeeded || coachingNotes.trim());

  return (
    <>
      <SheetHeader className="shrink-0 border-b px-5 py-4 text-left">
        <SheetTitle>Complete DSAT review</SheetTitle>
        <p className="text-sm text-muted-foreground">
          <FreshdeskTicketLink ticketRef={ticketNumber} /> · {item.agentName}
        </p>
      </SheetHeader>
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm">
        {csat?.feedbackText ? (
          <div className="rounded-lg border bg-muted/20 p-3">
            <p className="text-xs font-medium text-muted-foreground">Customer feedback</p>
            <p className="mt-1 whitespace-pre-wrap">{csat.feedbackText}</p>
          </div>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Ticket date">
            <Input type="date" value={ticketDate} onChange={(e) => setTicketDate(e.target.value)} />
          </Field>
          <Field label="Review date">
            <Input type="date" value={reviewDate} onChange={(e) => setReviewDate(e.target.value)} />
          </Field>
        </div>
        <Field label="Agent">
          <Select value={agentId} onValueChange={setAgentId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {agents.data?.agents.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Summary of issue">
          <Textarea rows={4} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Your DSAT review notes" />
        </Field>
        <Field label="Root cause">
          <Select value={rootCause || undefined} onValueChange={setRootCause}>
            <SelectTrigger>
              <SelectValue placeholder="Select" />
            </SelectTrigger>
            <SelectContent>
              {ROOT_CAUSES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {rootCause === ROOT_CAUSE_EXCLUDE_PERFORMANCE ? (
          <Field label="Exclude reason">
            <Textarea
              rows={2}
              value={performanceExcludeReason}
              onChange={(e) => setPerformanceExcludeReason(e.target.value)}
              placeholder="e.g. customer expectation, wrong agent, bot/spam ticket"
            />
          </Field>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Soft skills missing?">
            <Select value={softMissing === null ? undefined : softMissing ? "yes" : "no"} onValueChange={(v) => setSoftMissing(v === "yes")}>
              <SelectTrigger>
                <SelectValue placeholder="Select" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="no">No</SelectItem>
                <SelectItem value="yes">Yes</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Coaching needed?">
            <Select
              value={coachingNeeded === null ? undefined : coachingNeeded ? "yes" : "no"}
              onValueChange={(v) => setCoachingNeeded(v === "yes")}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="no">No</SelectItem>
                <SelectItem value="yes">Yes</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>
        {softMissing ? (
          <DrawerPane className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2">
            {SOFT_CATEGORIES.map((cat) => (
              <label key={cat} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={categories.includes(cat)}
                  onChange={() =>
                    setCategories((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]))
                  }
                />
                {cat}
              </label>
            ))}
          </DrawerPane>
        ) : null}
        {coachingNeeded ? (
          <Field label="Coaching notes">
            <Textarea rows={3} value={coachingNotes} onChange={(e) => setCoachingNotes(e.target.value)} />
          </Field>
        ) : null}
      </div>
      <div className="flex justify-end gap-2 border-t px-5 py-3">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" disabled={!complete || save.isPending} onClick={() => save.mutate()}>
          Save review
        </Button>
      </div>
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}