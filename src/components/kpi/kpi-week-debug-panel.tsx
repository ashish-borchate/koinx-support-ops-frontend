import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { ErrorBlock, LoadingBlock } from "@/components/bits";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type KpiWeekDebugReport = {
  weekStart: string;
  supportPoolAgents: Array<{ id: string; name: string }>;
  db: {
    rawRowCount: number;
    dedupedRowCount: number;
    records: Array<Record<string, unknown>>;
    nearbyWeekRows: Array<Record<string, unknown>>;
  };
  imports: Array<Record<string, unknown>>;
  apiAssembly: Record<string, unknown>;
  timingResolution: Record<string, unknown>;
};

export function KpiWeekDebugPanel({ weekStart }: { weekStart: string }) {
  const { can, readOnly } = useAuth();
  const canDebug = can("kpi.edit") && !readOnly;
  const [open, setOpen] = useState(false);

  const debugQuery = useQuery({
    queryKey: ["kpi-week-debug", weekStart],
    enabled: open && canDebug && /^\d{4}-\d{2}-\d{2}$/.test(weekStart),
    queryFn: () => api<KpiWeekDebugReport>(`/api/kpi/debug/week?week=${encodeURIComponent(weekStart)}`),
  });

  if (!canDebug) return null;

  return (
    <div className="space-y-2 border-t border-border/60 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-foreground">Week assembly debug</p>
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
          <Bug className="mr-2 h-4 w-4" />
          Debug week
        </Button>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Admin diagnostic for the KPI week currently selected on the dashboard ({weekStart}). Uses your Hub session (same data as{" "}
        <code className="text-[10px]">GET /api/kpi/debug/week</code>).
      </p>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[min(92svh,40rem)] max-w-3xl flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-border/60 px-5 py-4 text-left">
            <DialogTitle>KPI week debug — {weekStart}</DialogTitle>
            <p className="text-xs text-muted-foreground">DB rows, PDF imports, scorecard assembly, and timing resolution.</p>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            {debugQuery.isLoading ? <LoadingBlock /> : null}
            {debugQuery.isError ? <ErrorBlock message={debugQuery.error.message} /> : null}
            {debugQuery.data ? (
              <pre className="whitespace-pre-wrap break-all rounded-md bg-muted/50 p-3 text-[11px] leading-relaxed">
                {JSON.stringify(debugQuery.data, null, 2)}
              </pre>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}