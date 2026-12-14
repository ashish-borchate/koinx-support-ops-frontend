import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, apiFormData } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import {
  advanceExportJob,
  isExportJobActive,
  recoverFailedExportJob,
  type SaExportJob,
} from "@/components/support-analytics/export-job-list";

export function useManageHistoricalData(options?: { importFrom?: string; importTo?: string }) {
  const qc = useQueryClient();
  const advancingExportRef = useRef(false);
  const [lastFreshdeskRange, setLastFreshdeskRange] = useState<{
    start_date: string;
    end_date: string;
    selectedFrom: string;
    selectedTo: string;
    endCappedToNow: boolean;
  } | null>(null);

  const imports = useQuery({
    queryKey: ["support-analytics", "imports"],
    queryFn: () => api<{ imports: unknown[] }>("/api/support-analytics/imports"),
    staleTime: STALE.operational,
  });

  const exportsQuery = useQuery({
    queryKey: ["support-analytics", "exports"],
    queryFn: () => api<{ exports: SaExportJob[] }>("/api/support-analytics/exports"),
    staleTime: STALE.operational,
    refetchInterval: (query) => {
      const rows = (query.state.data as { exports?: SaExportJob[] } | undefined)?.exports || [];
      return rows.some(isExportJobActive) ? 12_000 : false;
    },
  });

  const exportJobs = exportsQuery.data?.exports ?? [];
  const activeExportJob = useMemo(
    () => exportJobs.find(isExportJobActive) ?? null,
    [exportJobs],
  );

  const activeExportId = activeExportJob?.id ?? null;

  useEffect(() => {
    if (!activeExportId) return;
    const tick = async () => {
      if (advancingExportRef.current) return;
      advancingExportRef.current = true;
      try {
        await advanceExportJob(activeExportId);
        await exportsQuery.refetch();
        void qc.invalidateQueries({ queryKey: ["support-analytics"] });
        void qc.invalidateQueries({ queryKey: ["kpi"] });
        void qc.invalidateQueries({ queryKey: ["kpi-export-health"] });
      } catch {
        /* ignore transient poll errors */
      } finally {
        advancingExportRef.current = false;
      }
    };
    void tick();
    const timer = window.setInterval(() => void tick(), 10_000);
    return () => window.clearInterval(timer);
  }, [activeExportId, exportsQuery, qc]);

  const upload = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return apiFormData<{ import: unknown }>("/api/support-analytics/imports/upload", form);
    },
    onSuccess: () => {
      toast.success("Import uploaded.");
      void qc.invalidateQueries({ queryKey: ["support-analytics"] });
      void qc.invalidateQueries({ queryKey: ["kpi"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const startExport = useMutation({
    mutationFn: ({ from, to, reason }: { from: string; to: string; reason: string }) =>
      api<{
        id: string;
        freshdeskDateRange?: {
          start_date: string;
          end_date: string;
          selectedFrom: string;
          selectedTo: string;
          endCappedToNow: boolean;
        };
      }>("/api/support-analytics/exports/start", {
        method: "POST",
        body: JSON.stringify({ from, to, reason }),
      }),
    onSuccess: async (job) => {
      if (job.freshdeskDateRange) setLastFreshdeskRange(job.freshdeskDateRange);
      toast.success("Freshdesk account export started.");
      await exportsQuery.refetch();
      await advanceExportJob(job.id);
      void exportsQuery.refetch();
      void qc.invalidateQueries({ queryKey: ["support-analytics"] });
      void qc.invalidateQueries({ queryKey: ["kpi"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const defaultFrom = options?.importFrom ?? "";
  const defaultTo = options?.importTo ?? "";

  async function onRetryFailed(id: string) {
    try {
      await recoverFailedExportJob(id);
      toast.success("Import recover started.");
      await exportsQuery.refetch();
      void qc.invalidateQueries({ queryKey: ["support-analytics"] });
      void qc.invalidateQueries({ queryKey: ["kpi"] });
      void qc.invalidateQueries({ queryKey: ["kpi-export-health"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Retry failed");
    }
  }

  return {
    imports,
    exportJobs,
    activeExportJob,
    lastFreshdeskRange,
    upload,
    startExport,
    onRetryFailed,
    defaultFrom,
    defaultTo,
    exportsQuery,
  };
}