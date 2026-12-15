import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fileToUploadPayload } from "@/lib/issue-attachments";
import { uploadMediaToR2 } from "./media-upload";

const REPORT_TYPES = [
  { value: "error", label: "Error" },
  { value: "outdated", label: "Outdated content" },
  { value: "suggestion", label: "Suggestion" },
  { value: "complaint", label: "Complaint" },
] as const;

export function TrainingReportDialog({
  open,
  onOpenChange,
  pageTitle,
  reportPath,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pageTitle: string;
  reportPath: string;
}) {
  const { canMutate, readOnly } = useAuth();
  const [reportType, setReportType] = useState<string>("suggestion");
  const [message, setMessage] = useState("");
  const [screenshot, setScreenshot] = useState<File | null>(null);

  const submit = useMutation({
    mutationFn: async () => {
      const res = await api<{ item: { id: string } }>(reportPath, {
        method: "POST",
        body: JSON.stringify({ reportType, message }),
      });
      if (screenshot) {
        try {
          await uploadMediaToR2(screenshot, "training-reports");
        } catch {
          /* optional R2 — fall back to issue attachment */
        }
        const payload = await fileToUploadPayload(screenshot);
        await api(`/api/reported-issues/${res.item.id}/attachments`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
    },
    onSuccess: () => {
      toast.success("Feedback submitted");
      onOpenChange(false);
      setMessage("");
      setScreenshot(null);
      setReportType("suggestion");
    },
    onError: (e) => toast.error(e.message),
  });

  const canSubmit = canMutate("reported_issues.create") && !readOnly;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Report issue / Suggest edit</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <p className="rounded-md border bg-muted/40 px-3 py-2">
            <span className="text-xs uppercase text-muted-foreground">Training</span>
            <br />
            <span className="font-medium">{pageTitle}</span>
          </p>
          <ReportFields
            reportType={reportType}
            setReportType={setReportType}
            message={message}
            setMessage={setMessage}
            screenshot={screenshot}
            setScreenshot={setScreenshot}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!canSubmit || message.trim().length < 3 || submit.isPending} onClick={() => submit.mutate()}>
            Submit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReportFields(props: {
  reportType: string;
  setReportType: (v: string) => void;
  message: string;
  setMessage: (v: string) => void;
  screenshot: File | null;
  setScreenshot: (f: File | null) => void;
}) {
  return (
    <>
      <div className="space-y-1">
        <Label>Type</Label>
        <Select value={props.reportType} onValueChange={props.setReportType}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {REPORT_TYPES.map((t) => (
              <SelectItem key={t.value} value={t.value}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1">
        <Label>Message</Label>
        <Textarea rows={4} value={props.message} onChange={(e) => props.setMessage(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label>Optional screenshot</Label>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={(e) => props.setScreenshot(e.target.files?.[0] ?? null)}
        />
      </div>
    </>
  );
}