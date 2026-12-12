import { useEffect, useState } from "react";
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
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { HUB_DRAWER_CLASS } from "@/lib/hub-layout";
import { cn } from "@/lib/utils";
import { formatCoachingDate, formatCoachingDateTime } from "./format";
import type { CoachingGroupDetail, CoachingGroupMember } from "./types";

function groupSessionIdFromListId(id: string) {
  return id.startsWith("group:") ? id.slice("group:".length) : id;
}

function memberAckLabel(member: CoachingGroupMember) {
  if (member.status === "Completed" || member.acknowledgedAt) {
    return member.acknowledgedAt
      ? `Acknowledged · ${formatCoachingDateTime(String(member.acknowledgedAt))}`
      : "Acknowledged";
  }
  return "Pending ack";
}

type Props = {
  listId: string | null;
  open: boolean;
  onClose: () => void;
  onOpenRecord: (recordId: string) => void;
};

export function CoachingGroupDrawer({ listId, open, onClose, onOpenRecord }: Props) {
  const { canMutate, readOnly } = useAuth();
  const client = useQueryClient();
  const groupSessionId = listId ? groupSessionIdFromListId(listId) : "";
  const detail = useQuery({
    queryKey: ["coaching-group", groupSessionId],
    queryFn: () => api<{ group: CoachingGroupDetail }>(`/api/coaching/group/${groupSessionId}`),
    enabled: Boolean(groupSessionId) && open,
  });
  const group = detail.data?.group;
  const [notes, setNotes] = useState("");
  const [plan, setPlan] = useState("");
  const [sessionDate, setSessionDate] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editReason, setEditReason] = useState("");
  const [editContext, setEditContext] = useState("");

  useEffect(() => {
    if (!group) return;
    setNotes(group.coachingNotes || "");
    setPlan(group.improvementPlan || "");
    setSessionDate(group.sessionDate || "");
    setEditReason(group.reason || "");
    setEditContext(group.context || "");
  }, [group?.id, group?.coachingNotes, group?.improvementPlan, group?.sessionDate, group?.reason, group?.context]);

  const invalidate = () => {
    void client.invalidateQueries({ queryKey: ["coaching"] });
    void client.invalidateQueries({ queryKey: ["coaching-group", groupSessionId] });
    void client.invalidateQueries({ queryKey: ["dashboard"] });
    void client.invalidateQueries({ queryKey: ["hub-notifications"] });
  };

  const complete = useMutation({
    mutationFn: () =>
      api(`/api/coaching/group/${groupSessionId}/complete`, {
        method: "POST",
        body: JSON.stringify({ sessionDate, coachingNotes: notes, improvementPlan: plan }),
      }),
    onSuccess: () => {
      toast.success("Group session logged — awaiting acknowledgement from each agent");
      invalidate();
      void detail.refetch();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const patchGroup = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api(`/api/coaching/group/${groupSessionId}`, { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: () => {
      toast.success("Group session updated");
      invalidate();
      void detail.refetch();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeMember = useMutation({
    mutationFn: (recordId: string) => api(`/api/coaching/${recordId}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Agent removed from group");
      invalidate();
      void detail.refetch();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeGroup = useMutation({
    mutationFn: () => api(`/api/coaching/group/${groupSessionId}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Group coaching deleted");
      invalidate();
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const manage = canMutate("coaching.manage");
  const canCompleteSubmit =
    group?.actions?.canComplete &&
    sessionDate.trim() &&
    notes.trim().length >= 2 &&
    plan.trim().length >= 2;

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        side="right"
        className={cn(HUB_DRAWER_CLASS, "flex w-[min(100vw,60vw)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[60vw]")}
      >
        {detail.isLoading && !group ? (
          <div className="p-8">
            <LoadingBlock />
          </div>
        ) : detail.isError ? (
          <div className="p-8">
            <ErrorBlock message={detail.error.message} />
          </div>
        ) : !group ? (
          <div className="p-8 text-sm text-muted-foreground">Group session not found.</div>
        ) : (
          <>
            <SheetHeader className="shrink-0 border-b border-border/50 px-5 py-4 pr-12 text-left">
              <div className="flex flex-wrap items-center gap-2">
                <SheetTitle className="text-base">{group.reason}</SheetTitle>
                <span className="inline-flex rounded-md border border-border/60 bg-muted/30 px-2 py-0.5 text-xs font-medium">
                  {group.status}
                </span>
                <span className="rounded-full border border-border/60 px-2 py-0.5 text-[11px] font-medium">
                  Group huddle
                </span>
              </div>
              <p className="text-sm text-muted-foreground">
                {formatCoachingDate(group.sessionDate || String(group.dueAt))} · Coach {group.coachName || group.ownerName || "—"}
              </p>
              <p className="text-sm font-medium tabular-nums">
                {group.acknowledgedCount}/{group.agentCount} acknowledged
              </p>
            </SheetHeader>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {manage && group.actions?.canEdit && !readOnly ? (
                <div className="space-y-2 rounded-lg border border-border/50 bg-muted/10 px-3 py-3">
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Edit (all agents)</p>
                  <div className="space-y-1">
                    <Label>Title / reason</Label>
                    <Input value={editReason} onChange={(e) => setEditReason(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>Context</Label>
                    <Textarea value={editContext} onChange={(e) => setEditContext(e.target.value)} rows={3} />
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={
                      patchGroup.isPending ||
                      editReason.trim().length < 2 ||
                      (editReason === group.reason && editContext === group.context)
                    }
                    onClick={() => patchGroup.mutate({ reason: editReason.trim(), context: editContext })}
                  >
                    Save details
                  </Button>
                </div>
              ) : group.context ? (
                <div>
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Context</p>
                  <p className="mt-1 text-sm text-muted-foreground whitespace-pre-wrap">{group.context}</p>
                </div>
              ) : null}

              {manage && group.actions?.canComplete && !readOnly ? (
                <div className="space-y-2 rounded-lg border border-border/50 bg-muted/15 px-3 py-3">
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Log session (all agents)</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Session date</Label>
                      <Input type="date" value={sessionDate} onChange={(e) => setSessionDate(e.target.value)} />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label>Coaching notes</Label>
                    <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
                  </div>
                  <div className="space-y-1">
                    <Label>Improvement plan</Label>
                    <Textarea value={plan} onChange={(e) => setPlan(e.target.value)} rows={3} />
                  </div>
                  <Button size="sm" disabled={!canCompleteSubmit || complete.isPending} onClick={() => complete.mutate()}>
                    Mark pending acknowledgement
                  </Button>
                </div>
              ) : null}

              <div>
                <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Agents</p>
                <ul className="mt-2 space-y-2">
                  {group.members.map((member) => (
                    <li key={member.recordId} className="rounded-lg border border-border/50 px-3 py-2.5">
                      <MediaRow
                        member={member}
                        onOpen={() => onOpenRecord(member.recordId)}
                        onRemove={
                          manage && group.actions?.canEdit && !readOnly && group.members.length > 1
                            ? () => {
                                if (window.confirm(`Remove ${member.agentName} from this group?`)) {
                                  removeMember.mutate(member.recordId);
                                }
                              }
                            : undefined
                        }
                      />
                      {member.agentPrivateNote ? (
                        <p className="mt-2 text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">Private note: </span>
                          {member.agentPrivateNote}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>

              {manage && group.actions?.canDelete && !readOnly ? (
                <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
                  Delete group session
                </Button>
              ) : null}
            </div>

            <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Delete group coaching?</DialogTitle>
                  <DialogDescription>
                    This removes coaching records for all {group.agentCount} agents in this group. This cannot be undone.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    variant="destructive"
                    disabled={removeGroup.isPending}
                    onClick={() => removeGroup.mutate()}
                  >
                    Delete all
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function MediaRow({
  member,
  onOpen,
  onRemove,
}: {
  member: CoachingGroupMember;
  onOpen: () => void;
  onRemove?: () => void;
}) {
  const pending = member.status !== "Completed" && !member.acknowledgedAt;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button type="button" className="text-left text-sm font-medium hover:underline" onClick={onOpen}>
        {member.agentName}
      </button>
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "text-xs",
            pending ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground",
          )}
        >
          {memberAckLabel(member)}
        </span>
        {onRemove ? (
          <button type="button" className="text-[11px] text-destructive hover:underline" onClick={onRemove}>
            Remove
          </button>
        ) : null}
      </div>
    </div>
  );
}