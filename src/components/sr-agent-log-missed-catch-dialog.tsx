import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { weekStartKey } from "@/lib/format";

type Props = {
  qaReviewId: string;
  agentId: string;
  ticketRef: string;
  reviewedAt: string;
};

export function SrAgentLogMissedCatchDialog({ qaReviewId, agentId, ticketRef, reviewedAt }: Props) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [severity, setSeverity] = useState<"minor" | "major">("minor");
  const [note, setNote] = useState("");

  const subjectsQ = useQuery({
    queryKey: ["sr-scorecard-subjects"],
    queryFn: () => api<{ subjects: Array<{ id: string; name: string }> }>("/api/senior-agent-scorecard/subjects"),
    enabled: open,
  });

  const seniorId = subjectsQ.data?.subjects[0]?.id ?? "";
  const weekStartIst = weekStartKey(new Date(reviewedAt));

  const save = useMutation({
    mutationFn: () =>
      api(`/api/senior-agent-scorecard/${encodeURIComponent(seniorId)}/missed-catch`, {
        method: "POST",
        body: JSON.stringify({
          weekStartIst,
          agentId,
          qaReviewId,
          ticketRef,
          severity,
          note: note.trim(),
        }),
      }),
    onSuccess: () => {
      toast.success("Missed catch logged on Senior Agent scorecard");
      setOpen(false);
      setNote("");
      void qc.invalidateQueries({ queryKey: ["sr-scorecard"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline" className="h-8">
          Log missed catch
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Log missed catch</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Week {weekStartIst} · ticket {ticketRef}
        </p>
        <div className="grid gap-2">
          <Label>Severity</Label>
          <select
            className="h-9 rounded-md border bg-card px-2 text-sm"
            value={severity}
            onChange={(e) => setSeverity(e.target.value as "minor" | "major")}
          >
            <option value="minor">Minor (−2)</option>
            <option value="major">Major (−5)</option>
          </select>
          <Label>Note</Label>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
        </div>
        <DialogFooter>
          <Button
            type="button"
            disabled={!seniorId || save.isPending || note.trim().length < 3}
            onClick={() => save.mutate()}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}