import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Database } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api, apiFormData } from "@/lib/api";
import { toast } from "sonner";
import { STALE } from "@/lib/query-client";
import { useAuth } from "@/lib/auth";
import {
  advanceExportJob,
  isExportJobActive,
  retryFailedExportJob,
  type SaExportJob,
} from "@/components/support-analytics/export-job-list";
import { ManageHistoricalDataSheet } from "@/components/support-analytics/manage-historical-data-sheet";
import { calendarDateIst } from "@/lib/ist-date";

/**
 * Account export upload / Freshdesk export requests (used by CSAT historical analysis and ticket historical APIs).
 * Replaces the manage-data entry point formerly on the Historical Analysis tab.
 */
export function SupportAnalyticsHistoricalDataAdmin({
  showHeaderButton = true,
  manageOpen: manageOpenProp,
  onManageOpenChange,
}: {
  showHeaderButton?: boolean;
  manageOpen?: boolean;
  onManageOpenChange?: (open: boolean) => void;
} = {}) {
  const { can, readOnly } = useAuth();
  const qc = useQueryClient();
  const canImport = can("support_analytics.import") && !readOnly;
  const canView = can("support_analytics.view_team");

  const [manageDataOpenInternal, setManageDataOpenInternal] = useState(false);
  const manageDataOpen = manageOpenProp ?? manageDataOpenInternal;
  const setManageDataOpen = onManageOpenChange ?? setManageDataOpenInternal;
  const [importFrom, setImportFrom] = useState("");
  const [importTo, setImportTo] = useState("");
  const [lastFreshdeskRange, setLastFreshdeskRange] = useState<{
    start_date: string;
    end_date: string;
    selectedFrom: string;
    selectedTo: string;
    endCappedToNow: boolean;
  } | null>(null);
  const rangeInit = useRef(false);
  const advancingExportRef = useRef(false);

  const imports = useQuery({
    queryKey: ["support-analytics", "imports"],
    queryFn: () => api<{ imports: unknown[] }>("/api/support-analytics/imports"),
    staleTime: STALE.operational,
    enabled: canView || canImport,
  });

  const exportsQuery = useQuery({
    queryKey: ["support-analytics", "exports"],
    queryFn: () => api<{ exports: SaExportJob[] }>("/api/support-analytics/exports"),
    staleTime: STALE.operational,
    enabled: canView || canImport,
    refetchInterval: (query) => {
      const rows = (query.state.data as { exports?: SaExportJob[] } | undefined)?.exports || [];
      return rows.some(isExportJobActive) ? 12_000 : false;
    },
  });

  useEffect(() => {
    if (rangeInit.current || importFrom) return;
    rangeInit.current = true;
    const yesterday = addDaysIst(calendarDateIst(), -1);
    setImportFrom(yesterday);
    setImportTo(yesterday);
  }, [importFrom]);

  const activeExportJob = useMemo(
    () => exportsQuery.data?.exports?.find(isExportJobActive) ?? null,
    [exportsQuery.data?.exports],
  );

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file, file.name);
      return apiFormData<{ import: { status: string; ticketsUpserted?: number }; duplicate: boolean }>(
        "/api/support-analytics/imports/upload",
        form,
      );
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["support-analytics"] });
      toast.success(
        res.duplicate ? "This file was already imported (duplicate checksum)." : "Historical JSON imported.",
      );
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Import failed"),
  });

  const startExport = useMutation({
    mutationFn: async (reason: string) => {
      if (!importFrom || !importTo) throw new Error("Select import From and To dates first.");
      if (reason.trim().length < 8) throw new Error("Enter a reason (at least 8 characters).");
      return api<{
        id: string;
        hubStatus: string;
        freshdeskDateRange?: {
          start_date: string;
          end_date: string;
          selectedFrom: string;
          selectedTo: string;
          endCappedToNow: boolean;
        };
      }>("/api/support-analytics/exports/start", {
        method: "POST",
        body: JSON.stringify({ from: importFrom, to: importTo, reason: reason.trim() }),
      });
    },
    onSuccess: async (job) => {
      if (job.freshdeskDateRange) setLastFreshdeskRange(job.freshdeskDateRange);
      toast.success("Freshdesk account export started.");
      await exportsQuery.refetch();
      await advanceExportJob(job.id);
      void exportsQuery.refetch();
      qc.invalidateQueries({ queryKey: ["support-analytics"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not start account export"),
  });

  const activeExportId = useMemo(() => {
    const rows = exportsQuery.data?.exports || [];
    return rows.find(isExportJobActive)?.id ?? null;
  }, [exportsQuery.data?.exports]);

  useEffect(() => {
    if (!activeExportId) return;
    const tick = async () => {
      if (advancingExportRef.current) return;
      advancingExportRef.current = true;
      try {
        await advanceExportJob(activeExportId);
        await exportsQuery.refetch();
        qc.invalidateQueries({ queryKey: ["support-analytics"] });
      } catch {
        /* ignore transient poll errors */
      } finally {
        advancingExportRef.current = false;
      }
    };
    const id = window.setInterval(() => void tick(), 12_000);
    void tick();
    return () => window.clearInterval(id);
  }, [activeExportId, exportsQuery, qc]);

  if (!canImport) return null;

  const exportJobs = exportsQuery.data?.exports ?? [];
  const importCount = imports.data?.imports?.length;

  return (
    <>
      {showHeaderButton ? (
        <Popover>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" size="sm" className="h-9 gap-1.5 px-4">
              <Database className="h-4 w-4" />
              Manage historical data
              {activeExportJob ? (
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-medium text-amber-900 dark:text-amber-200">
                  Running
                </span>
              ) : null}
              <ChevronDown className="h-3.5 w-3.5 opacity-70" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="z-[200] w-[min(22rem,calc(100vw-2rem))] space-y-2 p-4 text-xs leading-relaxed">
            <p className="font-medium text-sm text-foreground">Account export data</p>
            <p className="text-muted-foreground">
              Freshdesk account exports power historical CSAT analysis (ticket satisfaction_rating) and ticket-level
              historical APIs. Scheduled daily import continues automatically.
            </p>
            {typeof importCount === "number" ? (
              <p className="text-muted-foreground">{importCount} import record(s) on file.</p>
            ) : null}
            <Button type="button" size="sm" className="mt-1 w-full" onClick={() => setManageDataOpen(true)}>
              Open import &amp; export tools
            </Button>
          </PopoverContent>
        </Popover>
      ) : null}

      <ManageHistoricalDataSheet
        open={manageDataOpen}
        onOpenChange={setManageDataOpen}
        canImport={canImport}
        importFrom={importFrom}
        importTo={importTo}
        setImportFrom={setImportFrom}
        setImportTo={setImportTo}
        onUploadFile={(file) => upload.mutate(file)}
        uploadPending={upload.isPending}
        onRequestExport={async (reason) => {
          await startExport.mutateAsync(reason);
        }}
        exportPending={startExport.isPending}
        exportBlocked={Boolean(activeExportJob)}
        lastFreshdeskRange={lastFreshdeskRange}
        exports={exportJobs}
        activeExportJob={activeExportJob}
        onRetryFailed={async (id) => {
          try {
            await retryFailedExportJob(id);
            toast.success("Import retry started.");
            await exportsQuery.refetch();
            qc.invalidateQueries({ queryKey: ["support-analytics"] });
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Retry failed");
          }
        }}
      />
    </>
  );
}

function addDaysIst(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}