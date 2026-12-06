import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LoadingBlock, SectionHeader } from "@/components/bits";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

export type WeekendAssignment = {
  id: string;
  agentId: string;
  dateIst: string;
  kind: "working" | "weekly_off";
  startTimeIst: string | null;
  endTimeIst: string | null;
};

function isWeekendDateIst(dateIst: string): boolean {
  const [y, m, d] = dateIst.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return dow === 0 || dow === 6;
}

function formatIstTime12(time24: string) {
  const [h, m] = time24.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
}

function assignmentLabel(row: WeekendAssignment, agentName: string): string {
  if (row.kind === "weekly_off") return `${agentName} · Weekly off`;
  if (row.startTimeIst && row.endTimeIst) {
    return `${agentName} · ${formatIstTime12(row.startTimeIst)} – ${formatIstTime12(row.endTimeIst)}`;
  }
  return `${agentName} · Working`;
}

type Props = {
  dateIst: string;
  agents: { id: string; name: string }[];
  readOnly: boolean;
  onChanged?: () => void;
};

export function WeekendAssignmentPanel({ dateIst, agents, readOnly, onChanged }: Props) {
  const qc = useQueryClient();
  const isWeekend = isWeekendDateIst(dateIst);
  const [agentId, setAgentId] = useState(agents[0]?.id ?? "");
  const [kind, setKind] = useState<"working" | "weekly_off" | "unassigned">("working");
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("19:00");

  const assignmentsQ = useQuery({
    queryKey: ["weekend-assignments", dateIst],
    queryFn: () =>
      api<{ assignments: WeekendAssignment[] }>(
        `/api/agent-calendar/weekend-assignments?from=${dateIst}&to=${dateIst}`,
      ),
    enabled: isWeekend,
  });

  const dayAssignments = useMemo(
    () => (assignmentsQ.data?.assignments ?? []).filter((a) => a.dateIst === dateIst),
    [assignmentsQ.data, dateIst],
  );

  const agentNames = useMemo(() => new Map(agents.map((a) => [a.id, a.name])), [agents]);

  useEffect(() => {
    if (!agentId && agents[0]?.id) setAgentId(agents[0].id);
  }, [agents, agentId]);

  useEffect(() => {
    const existing = dayAssignments.find((a) => a.agentId === agentId);
    if (existing) {
      setKind(existing.kind);
      if (existing.kind === "working" && existing.startTimeIst && existing.endTimeIst) {
        setStartTime(existing.startTimeIst);
        setEndTime(existing.endTimeIst);
      }
    } else {
      setKind("working");
    }
  }, [agentId, dayAssignments]);

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["weekend-assignments"] });
    void qc.invalidateQueries({ queryKey: ["agent-calendar"] });
    void qc.invalidateQueries({ queryKey: ["team-calendar"] });
    void qc.invalidateQueries({ queryKey: ["team-availability"] });
    onChanged?.();
  };

  const saveM = useMutation({
    mutationFn: async () => {
      if (kind === "unassigned") {
        return api(`/api/agent-calendar/weekend-assignments?agentId=${agentId}&dateIst=${dateIst}`, {
          method: "DELETE",
        });
      }
      return api("/api/agent-calendar/weekend-assignments", {
        method: "PUT",
        body: JSON.stringify({
          agentId,
          dateIst,
          kind,
          ...(kind === "working" ? { startTimeIst: startTime, endTimeIst: endTime } : {}),
        }),
      });
    },
    onSuccess: () => {
      toast.success(kind === "unassigned" ? "Weekend assignment cleared" : "Weekend assignment saved");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!isWeekend) return null;

  return (
    <div className="space-y-4 rounded-lg border border-border/60 bg-muted/10 p-4">
      <SectionHeader
        title="Weekend shift assignment"
        description="Set per-agent working hours or weekly off for this Saturday or Sunday (IST). Weekday schedules are unchanged."
      />

      {assignmentsQ.isLoading ? <LoadingBlock /> : null}

      {dayAssignments.length > 0 ? (
        <ul className="space-y-2 text-sm">
          {dayAssignments.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/50 bg-card px-3 py-2"
            >
              <span>{assignmentLabel(row, agentNames.get(row.agentId) ?? "Agent")}</span>
              {!readOnly ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setAgentId(row.agentId)}
                >
                  Edit
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">No weekend assignments for this date yet (unassigned).</p>
      )}

      {!readOnly ? (
        <form
          className="grid gap-3 border-t border-border/40 pt-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            saveM.mutate();
          }}
        >
          <div className="space-y-1.5 sm:col-span-2">
            <Label className="text-xs">Agent</Label>
            <Select value={agentId} onValueChange={setAgentId}>
              <SelectTrigger>
                <SelectValue placeholder="Select agent" />
              </SelectTrigger>
              <SelectContent>
                {agents.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label className="text-xs">Assignment</Label>
            <Select value={kind} onValueChange={(v) => setKind(v as typeof kind)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="working">Working (custom times)</SelectItem>
                <SelectItem value="weekly_off">Weekly off</SelectItem>
                <SelectItem value="unassigned">Unassigned (clear)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {kind === "working" ? (
            <>
              <div className="space-y-1.5">
                <Label className="text-xs">Start (IST, 24h)</Label>
                <Input value={startTime} onChange={(e) => setStartTime(e.target.value)} pattern="^\d{2}:\d{2}$" required />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">End (IST, 24h)</Label>
                <Input value={endTime} onChange={(e) => setEndTime(e.target.value)} pattern="^\d{2}:\d{2}$" required />
              </div>
            </>
          ) : null}

          <div className="sm:col-span-2">
            <Button type="submit" disabled={saveM.isPending || !agentId} className={cn(saveM.isPending && "opacity-70")}>
              Save assignment
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}