import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Settings2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";

type CallbackAssignSettings = {
  enabled: boolean;
  cap: number;
  slaMinutes: number;
  backlogHours: number;
  maxSlaReassignments: number;
};

type ReportingHealth = {
  dataAsOfLabel: string;
  liveOpen24h: number | null;
  reporting: {
    today: { ok: boolean; message: string; delta: number };
    yesterday: { ok: boolean; message: string; delta: number };
  } | null;
};

function CallbackReportingPanel() {
  const q = useQuery({
    queryKey: ["call-analytics-callback-reporting-health"],
    queryFn: () => api<ReportingHealth>("/api/call-analytics/callbacks/reporting-health"),
    staleTime: STALE.operational,
  });
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Loading reporting status…</p>;
  if (q.isError || !q.data) return <p className="text-sm text-destructive">Could not load reporting status.</p>;
  const r = q.data;
  const today = r.reporting?.today;
  const yesterday = r.reporting?.yesterday;
  return (
    <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3 text-sm">
      <p className="font-medium">Reporting</p>
      <p className="text-xs text-muted-foreground">{r.dataAsOfLabel} · Live open (24h): {r.liveOpen24h ?? "—"}</p>
      <ul className="space-y-1 text-xs">
        <li className={today?.ok ? "text-emerald-700 dark:text-emerald-400" : "text-destructive"}>
          Today: {today?.message ?? "—"}
        </li>
        <li className={yesterday?.ok ? "text-emerald-700 dark:text-emerald-400" : "text-destructive"}>
          Yesterday: {yesterday?.message ?? "—"}
        </li>
      </ul>
    </div>
  );
}

function CallbackAssignSettingsForm({ readOnly, onSaved }: { readOnly?: boolean; onSaved?: () => void }) {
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
      onSaved?.();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (q.isLoading || !q.data) {
    return <p className="text-sm text-muted-foreground">Loading settings…</p>;
  }
  const s = q.data;

  return (
    <div className="space-y-4">
      <CallbackReportingPanel />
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
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
          <Label htmlFor="cb-assign-max-sla">Max SLA reassignments</Label>
          <Input
            id="cb-assign-max-sla"
            type="number"
            min={0}
            max={10}
            defaultValue={s.maxSlaReassignments}
            disabled={readOnly}
            onBlur={(e) => {
              const maxSlaReassignments = Number(e.target.value);
              if (Number.isFinite(maxSlaReassignments) && maxSlaReassignments !== s.maxSlaReassignments) {
                save.mutate({ maxSlaReassignments });
              }
            }}
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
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
    </div>
  );
}

export function CallAnalyticsCallbackAssignSettingsDialog({
  open,
  onOpenChange,
  readOnly,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  readOnly?: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Callback auto-assignment</DialogTitle>
          <DialogDescription>
            Auto-assign only applies to open callbacks within the backlog window. SLA timers use in-shift minutes (09:00–
            21:00 IST) and pause when no agent is online.
          </DialogDescription>
        </DialogHeader>
        <CallbackAssignSettingsForm readOnly={readOnly} />
      </DialogContent>
    </Dialog>
  );
}

/** @deprecated Use gear menu → CallAnalyticsCallbackAssignSettingsDialog */
export function CallAnalyticsCallbackAssignSettingsButton({ readOnly }: { readOnly?: boolean }) {
  const [open, setOpen] = useState(false);

  return (
  <>
      <Button type="button" variant="outline" size="sm" className="h-9 shrink-0 gap-1.5" onClick={() => setOpen(true)}>
        <Settings2 className="size-3.5" />
        Callback auto-assignment
      </Button>
      <CallAnalyticsCallbackAssignSettingsDialog open={open} onOpenChange={setOpen} readOnly={readOnly} />
  </>
  );
}