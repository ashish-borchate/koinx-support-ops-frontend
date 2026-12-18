import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Settings2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useState } from "react";

export function AgentDaySettingsDialog() {
  const { effective } = useAuth();
  const canEdit =
    effective?.roleKey === "admin" || effective?.roleKey === "supervisor" || effective?.roleKey === "senior_agent";
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const settings = useQuery({
    queryKey: ["agent-day-settings"],
    queryFn: () =>
      api<{ estimateMinutesPerReply: number; estimateMinutesPerNote: number; idleGapMinutes: number }>(
        "/api/agent-day/settings",
      ),
    enabled: open && canEdit,
  });
  const [replyMin, setReplyMin] = useState("7");
  const [noteMin, setNoteMin] = useState("5");

  const save = useMutation({
    mutationFn: () =>
      api("/api/agent-day/settings", {
        method: "PATCH",
        body: JSON.stringify({
          estimateMinutesPerReply: Number(replyMin),
          estimateMinutesPerNote: Number(noteMin),
        }),
      }),
    onSuccess: () => {
      toast.success("Agent Day settings saved");
      void qc.invalidateQueries({ queryKey: ["agent-day-team"] });
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!canEdit) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o && settings.data) {
      setReplyMin(String(settings.data.estimateMinutesPerReply));
      setNoteMin(String(settings.data.estimateMinutesPerNote));
    } }}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="h-9 gap-1.5">
          <Settings2 className="size-3.5" />
          Settings
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Agent Day estimate</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <div>
            <Label htmlFor="reply-min">Minutes per reply</Label>
            <Input id="reply-min" type="number" min={1} max={30} value={replyMin} onChange={(e) => setReplyMin(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="note-min">Minutes per private note</Label>
            <Input id="note-min" type="number" min={1} max={30} value={noteMin} onChange={(e) => setNoteMin(e.target.value)} />
          </div>
          <p className="text-xs text-muted-foreground">Resolve and assign are not counted (automation closes waiting tickets). Calls use Exotel durations only.</p>
        </div>
        <DialogFooter>
          <Button disabled={save.isPending} onClick={() => save.mutate()}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}