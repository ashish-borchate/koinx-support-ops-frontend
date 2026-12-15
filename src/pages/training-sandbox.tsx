import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/design/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { TrainingEditor } from "@/training/training-editor";
import { TrainingRenderer } from "@/training/training-renderer";
import { TrainingReportDialog } from "@/training/training-report-dialog";
import { normalizeTrainingInitialContent } from "@/training/normalize-content";

type SandboxResponse = {
  page: { id: string; title: string; content: unknown };
  canEdit: boolean;
  canUseEditorBlocks: boolean;
};

export function TrainingSandboxPage() {
  const { can, readOnly } = useAuth();
  const qc = useQueryClient();
  const [agentPreview, setAgentPreview] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftContent, setDraftContent] = useState<unknown | null>(null);

  const query = useQuery({
    queryKey: ["training", "sandbox"],
    queryFn: () => api<SandboxResponse>("/api/training/sandbox"),
  });

  const page = query.data?.page;
  const showEditor = !agentPreview && query.data?.canEdit && !readOnly;

  useEffect(() => {
    if (page) {
      setDraftTitle(page.title);
      setDraftContent(normalizeTrainingInitialContent(page.content));
    }
  }, [page?.id, page?.title, page?.content]);

  const save = useMutation({
    mutationFn: async () => {
      await api("/api/training/sandbox", {
        method: "PUT",
        body: JSON.stringify({ title: draftTitle, content: draftContent }),
      });
    },
    onSuccess: async () => {
      toast.success("Sandbox saved");
      await qc.invalidateQueries({ queryKey: ["training", "sandbox"] });
    },
    onError: (e) => toast.error(e.message),
  });

  if (query.isLoading || draftContent === null) {
    return <p className="p-6 text-sm text-muted-foreground">Loading training sandbox…</p>;
  }
  if (!page) return <p className="p-6 text-sm text-destructive">Sandbox unavailable.</p>;

  const editorKey = `${page.id}:${agentPreview ? "preview" : "edit"}`;

  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader
        title="Training sandbox"
        description="Try every Training block type. Admins can edit; use agent preview for read-only rendering."
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setAgentPreview((v) => !v)}>
              {agentPreview ? "Exit agent preview" : "View as agent (read-only)"}
            </Button>
            {can("reported_issues.create") ? (
              <Button variant="secondary" onClick={() => setReportOpen(true)}>
                Report issue / Suggest edit
              </Button>
            ) : null}
            {showEditor ? (
              <Button onClick={() => save.mutate()} disabled={save.isPending}>
                Save sandbox
              </Button>
            ) : null}
          </div>
        }
      />

      {showEditor ? (
        <div className="space-y-3">
          <Input value={draftTitle} onChange={(e) => setDraftTitle(e.target.value)} placeholder="Page title" />
          <TrainingEditor key={editorKey} initialContent={draftContent} onChange={setDraftContent} />
        </div>
      ) : (
        <TrainingRenderer key={editorKey} content={draftContent} />
      )}

      <TrainingReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        pageTitle={page.title}
        reportPath="/api/training/sandbox/report"
      />
    </div>
  );
}