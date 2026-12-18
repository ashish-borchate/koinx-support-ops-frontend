import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Settings2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDurationSeconds } from "@/lib/format-agent-day";
import { useMemo, useState } from "react";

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
  const example = useMemo(() => {
    const r = Number(replyMin) || 0;
    const n = Number(noteMin) || 0;
    return `10 replies + 2 notes = ${formatDurationSeconds((10 * r + 2 * n) * 60)}`;
  }, [replyMin, noteMin]);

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
          <div className="flex flex-wrap items-end gap-3">
            <label className="space-y-1">
              <span className="text-xs text-muted-foreground">Per reply</span>
              <input
                type="number"
                min={1}
                max={30}
                className="h-8 w-16 rounded-md border bg-background px-2 text-right text-sm"
                value={replyMin}
                onChange={(e) => setReplyMin(e.target.value)}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-muted-foreground">Per note</span>
              <input
                type="number"
                min={1}
                max={30}
                className="h-8 w-16 rounded-md border bg-background px-2 text-right text-sm"
                value={noteMin}
                onChange={(e) => setNoteMin(e.target.value)}
              />
            </label>
            <span className="pb-1 text-xs text-muted-foreground">min</span>
          </div>
          <p className="text-xs text-muted-foreground">{example}</p>
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button disabled={save.isPending} onClick={() => save.mutate()}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}