import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, apiFormData, download } from "@/lib/api";
import { STALE } from "@/lib/query-client";

async function waitForUploadJob(uploadId: string) {
  const deadline = Date.now() + 15 * 60 * 1000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 2000));
    const st = await api<{
      status: string;
      error: string | null;
      dateFrom: string;
      dateTo: string;
      rowCount: number;
      rowsSkipped: number;
      unknownStatuses: Array<{ status: string; count: number }>;
      reconciliationWarning: boolean;
      reconciliation: {
        fileTotal: number;
        storedTotal: number;
        matches: boolean;
        diffs: Array<{ key: string; file: number; stored: number }>;
      } | null;
    }>(`/api/call-analytics/uploads/${uploadId}`);
    if (st.status === "complete") return st;
    if (st.status === "failed") throw new Error(st.error || "Import failed on the server.");
  }
  throw new Error("Import is still running — check upload history in a minute.");
}

export function CallAnalyticsUploadDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<"idle" | "uploading" | "processing">("idle");
  const qc = useQueryClient();

  const historyQ = useQuery({
    queryKey: ["call-analytics-uploads"],
    queryFn: () =>
      api<{
        uploads: Array<{
          id: string;
          fileName: string;
          dateFrom: string;
          dateTo: string;
          status: string;
          rowCount: number;
          uploadedByName: string;
          createdAt: string;
          hasFile: boolean;
          reconciliationWarning?: boolean;
          rowsSkipped?: number;
        }>;
      }>("/api/call-analytics/uploads"),
    enabled: open,
    staleTime: STALE.operational,
  });

  const uploadM = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error("Choose a CSV file.");
      setPhase("uploading");
      const fd = new FormData();
      fd.append("file", file);
      try {
        const started = await apiFormData<{ uploadId: string }>("/api/call-analytics/uploads", fd);
        setPhase("processing");
        return waitForUploadJob(started.uploadId);
      } finally {
        setPhase("idle");
      }
    },
    onSuccess: (data) => {
      if (data.reconciliationWarning && data.reconciliation) {
        const diffCount = data.reconciliation.diffs?.length ?? 0;
        toast.warning(
          `Imported with reconciliation warning: file ${data.reconciliation.fileTotal} rows vs stored ${data.reconciliation.storedTotal} (${diffCount} direction/status mismatch${diffCount === 1 ? "" : "es"}).`,
        );
      } else {
        toast.success(`Imported ${data.rowCount} rows (${data.dateFrom} → ${data.dateTo}).`);
      }
      if (data.unknownStatuses?.length) {
        const summary = data.unknownStatuses.map((u) => `${u.status} (${u.count})`).join(", ");
        toast.message(`Unknown CDR statuses in file: ${summary}`);
      }
      setFile(null);
      void qc.invalidateQueries({ queryKey: ["call-analytics"] });
      void historyQ.refetch();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Upload Exotel CDR</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          One file can contain multiple IST days. Every row with a call Id is imported for team metrics; agent cards still use tracked agent names. The original CSV is kept like KPI import files.
        </p>
        <div className="space-y-2">
          <Label>CSV file</Label>
          <Input type="file" accept=".csv,text/csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </div>
        {phase === "processing" ? (
          <p className="text-xs text-muted-foreground">Processing on server — large files may take 1–2 minutes…</p>
        ) : null}
        {historyQ.data?.uploads?.length ? (
          <div className="max-h-48 overflow-auto rounded-md border text-sm">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                  <th className="px-2 py-1.5">File</th>
                  <th className="px-2 py-1.5">Range</th>
                  <th className="px-2 py-1.5">Status</th>
                  <th className="px-2 py-1.5" />
                </tr>
              </thead>
              <tbody>
                {historyQ.data.uploads.slice(0, 15).map((u) => (
                  <tr key={u.id} className="border-b border-border/40">
                    <td className="px-2 py-1.5 font-medium">{u.fileName}</td>
                    <td className="px-2 py-1.5 text-xs text-muted-foreground">{u.dateFrom} → {u.dateTo}</td>
                    <td className="px-2 py-1.5">
                      <span className="capitalize">{u.status}</span>
                      {u.reconciliationWarning ? (
                        <span className="ml-1 text-amber-600" title="Direction/status counts differ from file">
                          ⚠
                        </span>
                      ) : null}
                      {u.rowsSkipped ? (
                        <span className="block text-[10px] text-muted-foreground">{u.rowsSkipped} skipped (no Id)</span>
                      ) : null}
                    </td>
                    <td className="px-2 py-1.5">
                      {u.hasFile ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => void download(`/api/call-analytics/uploads/${u.id}/file`, u.fileName)}
                        >
                          Download
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
          <Button
            disabled={!file || uploadM.isPending}
            className="gap-2"
            onClick={() => uploadM.mutate()}
          >
            <Upload className="size-4" />
            {phase === "uploading" ? "Sending…" : phase === "processing" ? "Processing…" : "Upload & import"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}