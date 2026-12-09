import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DrillModal } from "@/components/design/drill-modal";
import { LoadingBlock } from "@/components/bits";
import { api } from "@/lib/api";
import { formatWeek, formatMonth } from "@/lib/format";
import { parseFreshdeskDurationPaste, durationComponentsToHours } from "@/lib/kpi-duration";
import { previewCsatFromCounts } from "@/lib/kpi-csat-preview";

type Agent = { id: string; name: string };

type StoredEntry = {
  ticketsHandled: number | null;
  firstResponseHours: number | null;
  averageResponseHours: number | null;
  resolutionHours: number | null;
  slaPercent: number | null;
  csatPositiveCount: number | null;
  csatNegativeCount: number | null;
  csatNeutralCount: number | null;
  recordId?: string;
  periodStart?: string;
  weekStart?: string;
};

type GridRow = {
  agentId: string;
  agentName: string;
  recordId: string | null;
  tickets: string;
  frt: string;
  art: string;
  resolution: string;
  sla: string;
  pos: string;
  neg: string;
  neu: string;
  error?: string;
};

function parseDurationCell(raw: string, label: string): number {
  const t = raw.trim();
  if (!t) throw new Error(`${label} is required`);
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  const parsed = parseFreshdeskDurationPaste(t);
  if ("error" in parsed) throw new Error(`${label}: ${parsed.error}`);
  return durationComponentsToHours(parsed);
}

function rowFromStored(agent: Agent, stored?: StoredEntry | null, recordId?: string | null): GridRow {
  return {
    agentId: agent.id,
    agentName: agent.name,
    recordId: recordId ?? stored?.recordId ?? null,
    tickets: stored?.ticketsHandled != null ? String(stored.ticketsHandled) : "",
    frt: stored?.firstResponseHours != null ? String(stored.firstResponseHours) : "",
    art: stored?.averageResponseHours != null ? String(stored.averageResponseHours) : "",
    resolution: stored?.resolutionHours != null ? String(stored.resolutionHours) : "",
    sla: stored?.slaPercent != null ? String(stored.slaPercent) : "",
    pos: stored?.csatPositiveCount != null ? String(stored.csatPositiveCount) : "",
    neg: stored?.csatNegativeCount != null ? String(stored.csatNegativeCount) : "",
    neu: stored?.csatNeutralCount != null ? String(stored.csatNeutralCount) : "",
  };
}

export function KpiDataGridDialog({
  open,
  onOpenChange,
  periodType,
  week,
  month,
  agents,
  initialImport,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  periodType: "weekly" | "monthly";
  week: string;
  month: string;
  agents: Agent[];
  initialImport?: boolean;
}) {
  const qc = useQueryClient();
  const [rows, setRows] = useState<GridRow[]>([]);

  const periodQ = useQuery({
    queryKey: ["kpi", "grid", periodType, week, month],
    enabled: open,
    queryFn: () => {
      const params = new URLSearchParams({ periodType });
      if (periodType === "monthly") params.set("month", month);
      else params.set("week", week);
      return api<{
        records: Array<{ agentId: string; id: string; storedEntry?: StoredEntry }>;
      }>(`/api/kpi?${params.toString()}`);
    },
  });

  useEffect(() => {
    if (!open || !periodQ.data) return;
    const byAgent = new Map(periodQ.data.records.map((r) => [r.agentId, r]));
    setRows(
      agents.map((a) => {
        const rec = byAgent.get(a.id);
        return rowFromStored(a, rec?.storedEntry, rec?.id ?? null);
      }),
    );
  }, [agents, open, periodQ.data]);

  const periodLabel = periodType === "weekly" ? formatWeek(week) : formatMonth(month);

  const saveM = useMutation({
    mutationFn: async () => {
      const next = [...rows];
      for (let i = 0; i < next.length; i++) {
        const row = next[i]!;
        try {
          const ticketsHandled = Number(row.tickets);
          const slaPercent = Number(row.sla);
          const csatPositiveCount = Number(row.pos);
          const csatNegativeCount = Number(row.neg);
          const csatNeutralCount = Number(row.neu);
          if (![ticketsHandled, csatPositiveCount, csatNegativeCount, csatNeutralCount].every((n) => Number.isInteger(n) && n >= 0)) {
            throw new Error("Tickets and survey counts must be whole numbers ≥ 0");
          }
          const metrics = {
            ticketsHandled,
            firstResponseHours: parseDurationCell(row.frt, "FRT"),
            averageResponseHours: parseDurationCell(row.art, "ART"),
            resolutionHours: parseDurationCell(row.resolution, "Resolution"),
            slaPercent,
            csatPositiveCount,
            csatNegativeCount,
            csatNeutralCount,
          };
          if (Number.isNaN(slaPercent) || slaPercent < 0 || slaPercent > 100) throw new Error("SLA must be 0–100");
          if (row.recordId) {
            await api(`/api/kpi/${row.recordId}`, { method: "PUT", body: JSON.stringify({ entry: metrics }) });
          } else {
            const body: Record<string, unknown> = { agentId: row.agentId, periodType, ...metrics };
            if (periodType === "weekly") body.weekStart = week;
            else body.month = month;
            await api("/api/kpi/entries", { method: "POST", body: JSON.stringify(body) });
          }
          next[i] = { ...row, error: undefined };
        } catch (e) {
          next[i] = { ...row, error: e instanceof Error ? e.message : "Invalid row" };
          setRows(next);
          throw e;
        }
      }
      setRows(next);
    },
    onSuccess: () => {
      toast.success("KPI data saved for all agents");
      void qc.invalidateQueries({ queryKey: ["kpi"] });
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const title = initialImport ? "Import / edit KPI data" : "Add / edit KPI data";

  return (
    <DrillModal open={open} onOpenChange={onOpenChange} title={title} description={`${periodLabel} · one row per support agent. Duration: 45m or 3h 24m.`}>
      {periodQ.isLoading ? <LoadingBlock label="Loading existing rows…" /> : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[64rem] text-xs">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="px-2 py-2">Agent</th>
              <th className="px-2 py-2">Tickets</th>
              <th className="px-2 py-2">FRT</th>
              <th className="px-2 py-2">ART</th>
              <th className="px-2 py-2">Resolution</th>
              <th className="px-2 py-2">SLA %</th>
              <th className="px-2 py-2">CSAT +/−/○</th>
              <th className="px-2 py-2">CSAT / DSAT</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => {
              const p = Number(row.pos);
              const n = Number(row.neg);
              const u = Number(row.neu);
              const preview = ![p, n, u].some((x) => Number.isNaN(x)) ? previewCsatFromCounts(p, n, u) : null;
              return (
                <tr key={row.agentId} className="border-b border-border/40 align-top">
                  <td className="px-2 py-1.5 font-medium">{row.agentName}</td>
                  <td className="px-2 py-1">
                    <Input className="h-8" value={row.tickets} onChange={(e) => setRows((r) => r.map((x, i) => (i === idx ? { ...x, tickets: e.target.value } : x)))} />
                  </td>
                  <td className="px-2 py-1">
                    <Input className="h-8" placeholder="45m" value={row.frt} onChange={(e) => setRows((r) => r.map((x, i) => (i === idx ? { ...x, frt: e.target.value } : x)))} />
                  </td>
                  <td className="px-2 py-1">
                    <Input className="h-8" value={row.art} onChange={(e) => setRows((r) => r.map((x, i) => (i === idx ? { ...x, art: e.target.value } : x)))} />
                  </td>
                  <td className="px-2 py-1">
                    <Input className="h-8" value={row.resolution} onChange={(e) => setRows((r) => r.map((x, i) => (i === idx ? { ...x, resolution: e.target.value } : x)))} />
                  </td>
                  <td className="px-2 py-1">
                    <Input className="h-8 w-16" value={row.sla} onChange={(e) => setRows((r) => r.map((x, i) => (i === idx ? { ...x, sla: e.target.value } : x)))} />
                  </td>
                  <td className="px-2 py-1">
                    <div className="flex gap-1">
                      <Input className="h-8 w-12" value={row.pos} onChange={(e) => setRows((r) => r.map((x, i) => (i === idx ? { ...x, pos: e.target.value } : x)))} />
                      <Input className="h-8 w-12" value={row.neg} onChange={(e) => setRows((r) => r.map((x, i) => (i === idx ? { ...x, neg: e.target.value } : x)))} />
                      <Input className="h-8 w-12" value={row.neu} onChange={(e) => setRows((r) => r.map((x, i) => (i === idx ? { ...x, neu: e.target.value } : x)))} />
                    </div>
                  </td>
                  <td className="px-2 py-1.5 tabular-nums text-muted-foreground">
                    {preview ? `${preview.csatPercent}% / ${preview.dsatPercent}%` : "—"}
                    {row.error ? <p className="text-destructive">{row.error}</p> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="button" disabled={saveM.isPending} onClick={() => saveM.mutate()}>
          Save all rows
        </Button>
      </div>
    </DrillModal>
  );
}