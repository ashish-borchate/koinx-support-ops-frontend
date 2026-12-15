import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api } from "@/lib/api";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

export type CsatFollowUpView = {
  done: boolean;
  summary: string | null;
  outcome: "resolved" | "still_unhappy" | "no_response" | null;
  doneByName: string | null;
  doneAt: string | null;
  onTime: boolean | null;
  doneLabel: string | null;
  timingLabel?: "on time" | "late" | null;
};

export function DsatFollowUpModal({
  open,
  onOpenChange,
  ratingId,
  followUp,
  canEdit,
  analysisQueryKey,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ratingId: string;
  followUp: CsatFollowUpView;
  canEdit: boolean;
  analysisQueryKey: unknown[];
}) {
  const [editing, setEditing] = useState(false);
  const [summary, setSummary] = useState(followUp.summary ?? "");
  const [outcome, setOutcome] = useState<string>(followUp.outcome ?? "");

  useEffect(() => {
    if (!open) return;
    setEditing(!followUp.done && canEdit);
    setSummary(followUp.summary ?? "");
    setOutcome(followUp.outcome ?? "");
  }, [open, followUp, canEdit]);

  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: () =>
      api<{ followUp: CsatFollowUpView }>(`/api/support-analytics/csat/responses/${encodeURIComponent(ratingId)}/follow-up`, {
        method: "POST",
        body: JSON.stringify({
          summary: summary.trim(),
          outcome: outcome || null,
        }),
      }),
    onSuccess: () => {
      toast.success("Follow-up saved");
      void qc.invalidateQueries({ queryKey: analysisQueryKey });
      void qc.invalidateQueries({ queryKey: ["nr-list"] });
      void qc.invalidateQueries({ queryKey: ["nr-detail"] });
      onOpenChange(false);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const readOnly = followUp.done && !editing;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{readOnly ? "Follow-up summary" : "Record follow-up"}</DialogTitle>
        </DialogHeader>
        {readOnly ? (
          <div className="space-y-3 text-sm">
            {followUp.doneLabel ? (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                {followUp.doneLabel}
                {followUp.timingLabel ? ` · ${followUp.timingLabel}` : ""}
              </p>
            ) : null}
            {followUp.outcome ? (
              <p className="text-xs text-muted-foreground capitalize">Outcome: {followUp.outcome.replace(/_/g, " ")}</p>
            ) : null}
            <p className="whitespace-pre-wrap leading-relaxed">{followUp.summary}</p>
            {canEdit ? (
              <Button type="button" size="sm" variant="outline" onClick={() => setEditing(true)}>
                Edit
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Follow-up summary</Label>
              <Textarea
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                rows={4}
                placeholder="What you discussed with the customer and their feedback…"
              />
              <p className="text-[11px] text-muted-foreground">Min 10 characters.</p>
            </div>
            <div className="space-y-1">
              <Label>Outcome (optional)</Label>
              <Select value={outcome || "__none"} onValueChange={(v) => setOutcome(v === "__none" ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select outcome" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">—</SelectItem>
                  <SelectItem value="resolved">Resolved</SelectItem>
                  <SelectItem value="still_unhappy">Still unhappy</SelectItem>
                  <SelectItem value="no_response">No response</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {!readOnly ? (
            <Button
              type="button"
              disabled={summary.trim().length < 10 || save.isPending}
              onClick={() => save.mutate()}
            >
              Save
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}