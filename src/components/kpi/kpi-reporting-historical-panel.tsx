import { useState } from "react";
import { Database } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { addDaysIst } from "@/lib/support-analytics-date-presets";
import { istDateKey } from "@/lib/format";
import { ManageHistoricalDataSheet } from "@/components/support-analytics/manage-historical-data-sheet";
import { useManageHistoricalData } from "@/hooks/use-manage-historical-data";

function defaultRollingImportRange() {
  const today = istDateKey();
  return { from: addDaysIst(today, -13), to: today };
}

export function KpiReportingHistoricalPanel() {
  const { can, readOnly } = useAuth();
  const canImport = can("support_analytics.import") && !readOnly;
  const defaults = defaultRollingImportRange();
  const [importFrom, setImportFrom] = useState(defaults.from);
  const [importTo, setImportTo] = useState(defaults.to);
  const [open, setOpen] = useState(false);

  const hist = useManageHistoricalData({ importFrom, importTo });

  return (
    <div className="space-y-2 border-t border-border/60 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-foreground">Manage Historical Data</p>
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
          <Database className="mr-2 h-4 w-4" />
          Open panel
          {hist.activeExportJob ? (
            <span className="ml-2 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-medium text-amber-900 dark:text-amber-200">
              Import running
            </span>
          ) : null}
        </Button>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Same upload, Freshdesk export request, and import history as Support Analytics → Historical. Rolling daily KPI exports
        use the 14-day created range; the live sync cron finishes imports when Freshdesk completes.
      </p>
      <ManageHistoricalDataSheet
        open={open}
        onOpenChange={setOpen}
        canImport={canImport}
        importFrom={importFrom}
        importTo={importTo}
        setImportFrom={setImportFrom}
        setImportTo={setImportTo}
        onUploadFile={(file) => hist.upload.mutate(file)}
        uploadPending={hist.upload.isPending}
        onRequestExport={async (reason) => {
          await hist.startExport.mutateAsync({ from: importFrom, to: importTo, reason });
        }}
        exportPending={hist.startExport.isPending}
        exportBlocked={Boolean(hist.activeExportJob)}
        lastFreshdeskRange={hist.lastFreshdeskRange}
        exports={hist.exportJobs}
        activeExportJob={hist.activeExportJob}
        onRetryFailed={hist.onRetryFailed}
      />
    </div>
  );
}