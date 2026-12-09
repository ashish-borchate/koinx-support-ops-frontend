import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { ErrorBlock, LoadingBlock } from "@/components/bits";
import { CoachingDiscussionComposer } from "@/components/coaching-discussion-composer";
import { CoachingDiscussionMessage } from "@/components/coaching-discussion-message";
import { TruncatedHoverField } from "@/components/truncated-hover-field";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { HUB_DRAWER_CLASS } from "@/lib/hub-layout";
import { cn } from "@/lib/utils";
import { formatCoachingDate, formatCoachingDateTime, sourceKind } from "./format";
import type { CoachingRecord } from "./types";

function StatusBadge({ status }: { status: string }) {
  const disputed = status === "Acknowledgement Disputed";
  const pendingAck = status === "Pending Acknowledgement";
  const triage = status === "Needs Triage";
  return (
    <span
      className={cn(
        "inline-flex rounded-md border px-2 py-0.5 text-xs font-medium",
        disputed && "border-destructive/40 bg-destructive/10 text-destructive",
        pendingAck && "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200",
        triage && "border-violet-500/40 bg-violet-500/10 text-violet-900 dark:text-violet-100",
        !disputed && !pendingAck && !triage && status === "Completed" && "border-border/60 bg-muted/40 text-muted-foreground",
        !disputed && !pendingAck && !triage && status !== "Completed" && "border-border/60 bg-muted/30 text-foreground",
      )}
    >
      {status}
    </span>
  );
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,6.5rem)_1fr] gap-x-3 text-sm sm:grid-cols-[minmax(0,7.5rem)_1fr]">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 font-medium break-words">{value}</span>
    </div>
  );
}

function SourceChip({ record }: { record: CoachingRecord }) {
  const kind = sourceKind(record.sourceType);
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-muted/30 px-2 py-0.5 text-[11px] font-medium">
      {kind}
      {record.sourceHref ? (
        <Link
          to={record.sourceHref}
          className="text-primary underline-offset-2 hover:underline"
          onClick={(e) => e.stopPropagation()}
        >
          {record.sourceLabel || "View"}
        </Link>
      ) : (
        <span className="text-muted-foreground">{record.sourceLabel || kind}</span>
      )}
    </span>
  );
}

type Props = {
  recordId: string | null;
  fallback: CoachingRecord | null;
  open: boolean;
  onClose: () => void;
};

export function CoachingDetailDrawer({ recordId, fallback, open, onClose }: Props) {
  const { canMutate, readOnly } = useAuth();
  const client = useQueryClient();
  const detail = useQuery({
    queryKey: ["coaching", recordId],
    queryFn: () => api<{ record: CoachingRecord }>(`/api/coaching/${recordId!}`),
    enabled: Boolean(recordId) && open,
  });
  const item = detail.data?.record || fallback;
  const [notes, setNotes] = useState("");
  const [plan, setPlan] = useState("");
  const [sessionDate, setSessionDate] = useState("");
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeComment, setDisputeComment] = useState("");
  const [dismissOpen, setDismissOpen] = useState(false);
  const [dismissReason, setDismissReason] = useState("");

  useEffect(() => {
    if (!item) return;
    setNotes(item.coachingNotes || "");
    setPlan(item.improvementPlan || "");
    setSessionDate(item.sessionDate || "");
  }, [item?.id, item?.coachingNotes, item?.improvementPlan, item?.sessionDate]);

  const invalidate = () => {
    void client.invalidateQueries({ queryKey: ["coaching"] });
    void client.invalidateQueries({ queryKey: ["dashboard"] });
    void client.invalidateQueries({ queryKey: ["hub-notifications"] });
  };

  const patch = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api(`/api/coaching/${item!.id}`, { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: () => {
      toast.success("Coaching updated");
      invalidate();
      void detail.refetch();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const complete = useMutation({
    mutationFn: () =>
      api(`/api/coaching/${item!.id}/complete`, {
        method: "POST",
        body: JSON.stringify({ sessionDate, coachingNotes: notes, improvementPlan: plan }),
      }),
    onSuccess: () => {
      toast.success("Session logged — awaiting agent acknowledgement");
      invalidate();
      void detail.refetch();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const openTriage = useMutation({
    mutationFn: () => api(`/api/coaching/${item!.id}/open`, { method: "POST" }),
    onSuccess: () => {
      toast.success("Coaching opened");
      invalidate();
      void detail.refetch();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const dismissTriage = useMutation({
    mutationFn: (reason: string) =>
      api(`/api/coaching/${item!.id}/dismiss`, { method: "POST", body: JSON.stringify({ reason }) }),
    onSuccess: () => {
      toast.success("Marked not needed");
      setDismissOpen(false);
      setDismissReason("");
      invalidate();
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const confirm = useMutation({
    mutationFn: () => api(`/api/coaching/${item!.id}/confirm`, { method: "POST" }),
    onSuccess: () => {
      toast.success("Coaching acknowledged");
      invalidate();
      void detail.refetch();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const dispute = useMutation({
    mutationFn: (comment: string) =>
      api(`/api/coaching/${item!.id}/dispute`, { method: "POST", body: JSON.stringify({ comment }) }),
    onSuccess: () => {
      toast.success("Issue reported");
      setDisputeOpen(false);
      setDisputeComment("");
      invalidate();
      void detail.refetch();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const requestAck = useMutation({
    mutationFn: (body: { message: string; mentions: { userId: string }[] }) =>
      api(`/api/coaching/${item!.id}/request-acknowledgement`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      toast.success("Acknowledgement requested again");
      invalidate();
      void detail.refetch();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  useEffect(() => {
    if (!open || !item) return;
    if (window.location.hash !== "#coaching-discussion") return;
    requestAnimationFrame(() => {
      document.getElementById("coaching-discussion")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, [open, item?.id, detail.dataUpdatedAt]);

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        side="right"
        className={cn(HUB_DRAWER_CLASS, "flex w-[min(100vw,60vw)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[60vw]")}
      >
        {detail.isLoading && !item ? (
          <div className="p-8">
            <LoadingBlock />
          </div>
        ) : detail.isError ? (
          <div className="p-8">
            <ErrorBlock message={detail.error.message} />
          </div>
        ) : !item ? (
          <div className="p-8 text-sm text-muted-foreground">Coaching record not found.</div>
        ) : (
          <DrawerBody
            item={item}
            notes={notes}
            plan={plan}
            sessionDate={sessionDate}
            setNotes={setNotes}
            setPlan={setPlan}
            setSessionDate={setSessionDate}
            patch={patch}
            complete={complete}
            openTriage={openTriage}
            confirm={confirm}
            disputeOpen={disputeOpen}
            setDisputeOpen={setDisputeOpen}
            disputeComment={disputeComment}
            setDisputeComment={setDisputeComment}
            dispute={dispute}
            requestAck={requestAck}
            dismissOpen={dismissOpen}
            setDismissOpen={setDismissOpen}
            dismissReason={dismissReason}
            setDismissReason={setDismissReason}
            dismissTriage={dismissTriage}
            invalidate={invalidate}
            detailRefetch={() => void detail.refetch()}
            onClose={onClose}
            canMutate={canMutate}
            readOnly={readOnly}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function DrawerBody({
  item,
  notes,
  plan,
  sessionDate,
  setNotes,
  setPlan,
  setSessionDate,
  patch,
  complete,
  openTriage,
  confirm,
  disputeOpen,
  setDisputeOpen,
  disputeComment,
  setDisputeComment,
  dispute,
  requestAck,
  dismissOpen,
  setDismissOpen,
  dismissReason,
  setDismissReason,
  dismissTriage,
  invalidate,
  detailRefetch,
  onClose,
  canMutate,
  readOnly,
}: {
  item: CoachingRecord;
  notes: string;
  plan: string;
  sessionDate: string;
  setNotes: (v: string) => void;
  setPlan: (v: string) => void;
  setSessionDate: (v: string) => void;
  patch: ReturnType<typeof useMutation<unknown, Error, Record<string, unknown>>>;
  complete: ReturnType<typeof useMutation<unknown, Error, void>>;
  openTriage: ReturnType<typeof useMutation<unknown, Error, void>>;
  confirm: ReturnType<typeof useMutation<unknown, Error, void>>;
  disputeOpen: boolean;
  setDisputeOpen: (v: boolean) => void;
  disputeComment: string;
  setDisputeComment: (v: string) => void;
  dispute: ReturnType<typeof useMutation<unknown, Error, string>>;
  requestAck: ReturnType<typeof useMutation<unknown, Error, { message: string; mentions: { userId: string }[] }>>;
  dismissOpen: boolean;
  setDismissOpen: (v: boolean) => void;
  dismissReason: string;
  setDismissReason: (v: string) => void;
  dismissTriage: ReturnType<typeof useMutation<unknown, Error, string>>;
  invalidate: () => void;
  detailRefetch: () => void;
  onClose: () => void;
  canMutate: (p: string) => boolean;
  readOnly: boolean;
}) {
  const actions = item.actions;
  const manage = canMutate("coaching.manage");
  const coachCanEditSession =
    manage &&
    ["Pending", "In Progress", "Pending Acknowledgement", "Acknowledgement Disputed"].includes(item.status);
  const showSessionForm = Boolean(actions?.canComplete || coachCanEditSession);
  const sessionLocked = !actions?.canComplete && !coachCanEditSession;
  const canCompleteSubmit =
    actions?.canComplete && sessionDate.trim() && notes.trim().length >= 2 && plan.trim().length >= 2;
  const coachLabel = item.coachName || item.ownerName || "Unassigned";
  const submittedLabel = item.submittedByName || coachLabel;
  const showDiscussion = Boolean(item.discussion?.length || actions?.canDiscuss);

  return (
    <>
      <SheetHeader className="shrink-0 border-b border-border/50 px-5 py-4 pr-12 text-left">
        <div className="flex flex-wrap items-center gap-2">
          <SheetTitle className="text-base">{item.agentName}</SheetTitle>
          <StatusBadge status={item.status} />
          <span className="rounded-full border border-border/60 px-2 py-0.5 text-[11px] font-medium">{item.category}</span>
          <SourceChip record={item} />
        </div>
        <TruncatedHoverField
          variant="inline"
          value={item.reason}
          popoverTitle="Reason"
          className="text-left text-sm text-muted-foreground"
          valueClassName="font-normal text-muted-foreground"
        />
      </SheetHeader>

      <div
        className={cn(
          "grid min-h-0 flex-1 overflow-hidden",
          showDiscussion && "md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:divide-x md:divide-border/50",
        )}
      >
        <div className="min-h-0 space-y-4 overflow-y-auto px-5 py-4">
          <div className="grid gap-2 rounded-lg border border-border/50 bg-muted/15 px-3 py-2.5 sm:grid-cols-2">
            <MetaRow label="Coach" value={coachLabel} />
            <MetaRow label="Submitted by" value={submittedLabel} />
            <MetaRow label="Due" value={formatCoachingDate(item.dueAt)} />
            <MetaRow label="Session date" value={item.sessionDate ? formatCoachingDate(item.sessionDate) : "—"} />
            <MetaRow
              label="Acknowledged"
              value={item.acknowledgedAt ? formatCoachingDateTime(String(item.acknowledgedAt)) : "—"}
            />
          </div>

          {item.context ? (
            <div>
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Context</p>
              <TruncatedHoverField
                variant="inline"
                value={item.context}
                popoverTitle="Context"
                className="mt-1.5 text-sm text-muted-foreground"
                valueClassName="font-normal text-muted-foreground"
              />
            </div>
          ) : null}

          <div className="space-y-2">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Notes</p>
            {showSessionForm && !sessionLocked ? (
              <SessionForm
                sessionDate={sessionDate}
                setSessionDate={setSessionDate}
                notes={notes}
                setNotes={setNotes}
                plan={plan}
                setPlan={setPlan}
                actions={actions}
                coachCanEditSession={coachCanEditSession}
                patch={patch}
              />
            ) : (
              <ReadOnlySession item={item} />
            )}
          </div>

          {actions?.canConfirm || actions?.canDispute ? (
            <div className="rounded-lg border border-border/50 bg-muted/20 px-3 py-3">
              <p className="text-sm font-medium">Acknowledge this coaching session?</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Confirm the session happened as recorded. This is not approval of the underlying QA or DSAT score.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" disabled={confirm.isPending} onClick={() => confirm.mutate()}>
                  Acknowledge
                </Button>
                <Button size="sm" variant="outline" disabled={dispute.isPending} onClick={() => setDisputeOpen(true)}>
                  Report issue
                </Button>
              </div>
            </div>
          ) : null}

          {actions?.canRequestAck && !readOnly ? (
            <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-3">
              <p className="text-sm font-medium">Acknowledgement disputed</p>
              <CoachingDiscussionComposer
                key={`request-ack-${item.id}`}
                coachingId={item.id}
                layout="stack"
                submitVariant="default"
                submitLabel="Request acknowledgement again"
                placeholder="Add a response… Type @ to mention someone"
                pending={requestAck.isPending}
                onSubmit={async (body) => {
                  await requestAck.mutateAsync(body);
                }}
                onPosted={() => {
                  invalidate();
                  detailRefetch();
                }}
              />
            </div>
          ) : null}
        </div>

        {showDiscussion ? (
          <div id="coaching-discussion" className="flex min-h-[14rem] flex-col border-t border-border/50 px-5 py-4 md:min-h-0 md:border-t-0">
            <p className="shrink-0 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Timeline
            </p>
            <div className="mt-2 min-h-0 flex-1 space-y-2 overflow-y-auto rounded-lg border border-border/50 bg-muted/10 p-2">
              {(item.discussion || []).length === 0 ? (
                <p className="px-1 text-xs text-muted-foreground">No messages yet.</p>
              ) : (
                (item.discussion || []).map((msg) => (
                  <CoachingDiscussionMessage key={msg.id} msg={msg} formatDateTime={formatCoachingDateTime} />
                ))
              )}
            </div>
            {actions?.canDiscuss && !readOnly ? (
              <div className="mt-2 shrink-0">
                <CoachingDiscussionComposer
                  coachingId={item.id}
                  disabled={readOnly}
                  layout="stack"
                  onPosted={() => {
                    invalidate();
                    detailRefetch();
                  }}
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border/50 bg-muted/30 px-5 py-3">
        {actions?.canDismissTriage ? (
          <Button size="sm" variant="outline" onClick={() => setDismissOpen(true)}>
            Mark not needed
          </Button>
        ) : null}
        {actions?.canOpenTriage ? (
          <Button size="sm" disabled={openTriage.isPending} onClick={() => openTriage.mutate()}>
            Open coaching
          </Button>
        ) : null}
        {actions?.canComplete ? (
          <Button size="sm" disabled={!canCompleteSubmit || complete.isPending} onClick={() => complete.mutate()}>
            Log session
          </Button>
        ) : null}
        <Button size="sm" variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>

      <Dialog open={disputeOpen} onOpenChange={setDisputeOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Report a coaching confirmation issue</DialogTitle>
            <DialogDescription>Explain what was incorrect or why you cannot acknowledge this session.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>Your comment</Label>
            <Textarea
              value={disputeComment}
              onChange={(e) => setDisputeComment(e.target.value)}
              className="min-h-24"
              placeholder="Required"
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDisputeOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={disputeComment.trim().length < 2 || dispute.isPending}
              onClick={() => dispute.mutate(disputeComment.trim())}
            >
              Submit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dismissOpen} onOpenChange={setDismissOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Mark coaching not needed</DialogTitle>
            <DialogDescription>Explain why no coaching session is required for this suggestion.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>Reason</Label>
            <Textarea
              value={dismissReason}
              onChange={(e) => setDismissReason(e.target.value)}
              className="min-h-24"
              placeholder="Required"
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDismissOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={dismissReason.trim().length < 2 || dismissTriage.isPending}
              onClick={() => dismissTriage.mutate(dismissReason.trim())}
            >
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function SessionForm({
  sessionDate,
  setSessionDate,
  notes,
  setNotes,
  plan,
  setPlan,
  actions,
  coachCanEditSession,
  patch,
}: {
  sessionDate: string;
  setSessionDate: (v: string) => void;
  notes: string;
  setNotes: (v: string) => void;
  plan: string;
  setPlan: (v: string) => void;
  actions: CoachingRecord["actions"];
  coachCanEditSession: boolean;
  patch: ReturnType<typeof useMutation<unknown, Error, Record<string, unknown>>>;
}) {
  return (
    <div className="space-y-2 rounded-lg border border-border/50 px-3 py-2.5">
      <div className="space-y-1.5">
        <Label className="text-xs">Session date</Label>
        <Input type="date" value={sessionDate} onChange={(e) => setSessionDate(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs">Coaching notes</Label>
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-[4.5rem] text-sm" />
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs">Action plan</Label>
        <Textarea value={plan} onChange={(e) => setPlan(e.target.value)} className="min-h-[4.5rem] text-sm" />
      </div>
      {coachCanEditSession && !actions?.canComplete ? (
        <Button
          size="sm"
          variant="outline"
          disabled={patch.isPending}
          onClick={() => patch.mutate({ sessionDate, coachingNotes: notes, improvementPlan: plan })}
        >
          Save details
        </Button>
      ) : null}
      {actions?.canComplete ? (
        <Button
          size="sm"
          variant="outline"
          disabled={patch.isPending}
          onClick={() =>
            patch.mutate({
              sessionDate,
              coachingNotes: notes,
              improvementPlan: plan,
              status: "In Progress",
            })
          }
        >
          Save draft
        </Button>
      ) : null}
    </div>
  );
}

function ReadOnlySession({ item }: { item: CoachingRecord }) {
  return (
    <div className="space-y-2 rounded-lg border border-border/50 px-3 py-2.5 text-sm">
      {item.coachingNotes ? (
        <div>
          <p className="text-xs text-muted-foreground">Coaching notes</p>
          <p className="mt-1 whitespace-pre-wrap">{item.coachingNotes}</p>
        </div>
      ) : null}
      {item.improvementPlan ? (
        <div>
          <p className="text-xs text-muted-foreground">Action plan</p>
          <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{item.improvementPlan}</p>
        </div>
      ) : null}
      {!item.coachingNotes && !item.improvementPlan ? (
        <p className="text-muted-foreground">No session recorded yet.</p>
      ) : null}
    </div>
  );
}