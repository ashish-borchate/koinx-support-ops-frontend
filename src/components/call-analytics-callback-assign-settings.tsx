import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";

type CallbackAssignSettings = {
  enabled: boolean;
  cap: number;
  slaMinutes: number;
  backlogHours: number;
};

export function CallAnalyticsCallbackAssignSettings({ readOnly }: { readOnly?: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["call-analytics-callback-assign-settings"],
    queryFn: () => api<CallbackAssignSettings>("/api/call-analytics/callback-assign/settings"),
    staleTime: STALE.operational,
  });

  const save = useMutation({
    mutationFn: (body: Partial<CallbackAssignSettings>) =>
      api<CallbackAssignSettings>("/api/call-analytics/callback-assign/settings", {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      toast.success("Callback assignment settings saved");
      void qc.invalidateQueries({ queryKey: ["call-analytics-callback-assign-settings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (q.isLoading || !q.data) return null;
  const s = q.data;

  return (
    <section className="rounded-lg border bg-card p-4 space-y-4">
      <div>
        <h3 className="text-sm font-semibold">Callback auto-assignment</h3>
        <p className="text-xs text-muted-foreground mt-1">
          Auto-assign only applies to open callbacks within the backlog window. Older rows stay in the team pool for manual assignment.
        </p>
      </div>
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 rounded border border-input"
          checked={s.enabled}
          disabled={readOnly || save.isPending}
          onChange={(e) => save.mutate({ enabled: e.target.checked })}
        />
        Auto-assignment enabled
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="cb-assign-cap">Open cap per agent</Label>
          <Input
            id="cb-assign-cap"
            type="number"
            min={1}
            max={50}
            defaultValue={s.cap}
            disabled={readOnly}
            onBlur={(e) => {
              const cap = Number(e.target.value);
              if (Number.isFinite(cap) && cap !== s.cap) save.mutate({ cap });
            }}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cb-assign-sla">SLA (minutes)</Label>
          <Input
            id="cb-assign-sla"
            type="number"
            min={5}
            max={240}
            defaultValue={s.slaMinutes}
            disabled={readOnly}
            onBlur={(e) => {
              const slaMinutes = Number(e.target.value);
              if (Number.isFinite(slaMinutes) && slaMinutes !== s.slaMinutes) save.mutate({ slaMinutes });
            }}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cb-assign-backlog">Auto-assign backlog (hours)</Label>
          <Input
            id="cb-assign-backlog"
            type="number"
            min={1}
            max={168}
            defaultValue={s.backlogHours}
            disabled={readOnly}
            onBlur={(e) => {
              const backlogHours = Number(e.target.value);
              if (Number.isFinite(backlogHours) && backlogHours !== s.backlogHours) save.mutate({ backlogHours });
            }}
          />
        </div>
      </div>
      {!readOnly ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={save.isPending}
          onClick={() => void qc.invalidateQueries({ queryKey: ["call-analytics-callback-assign-settings"] })}
        >
          Refresh
        </Button>
      ) : null}
    </section>
  );
}