import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { formatWhen } from "@/lib/format";
import { TrainingImportPanel } from "@/components/training/training-import-panel";
import { TrainingCourseManagerHeader } from "@/components/training/training-course-manager-header";
import { TrainingHubUnderlineTabs } from "@/components/training/training-hub-underline-tabs";
import { TrainingCourseManagerSettings } from "@/components/training/training-course-manager-settings";
import {
  TrainingCourseManagerContent,
  type ContentOutline,
} from "@/components/training/training-course-manager-content";
import { useAuth } from "@/lib/auth";
import { TrainingLearnersTable } from "@/components/training/training-learners-table";
import { versionRestorableDelete } from "@/lib/training-version-utils";

type ManagerCourse = {
  id: string;
  title: string;
  description: string;
  isPublished: boolean;
  isHiddenFromLibrary: boolean;
  isArchived: boolean;
  externalId: string;
  coverColor: string;
  coverIcon: string;
  lockLessonsUntilPrevious: boolean;
  requireModuleQuizPass: boolean;
  moduleQuizPassMark: number;
  visibleRoleKeys: string[];
  estMinutesOverride: number | null;
};

type ManagerPayload = {
  course: ManagerCourse;
  stats: { enrolled: number; inProgress: number; completed: number; lessonCount: number; avgQuizScore: number | null };
  updatedByName: string;
  updatedAt: string;
  outline: ContentOutline;
};

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "content", label: "Content" },
  { id: "import", label: "Import" },
  { id: "settings", label: "Settings" },
  { id: "versions", label: "Version history" },
  { id: "learners", label: "Learners" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function TrainingCourseManagerPage() {
  const { courseId } = useParams();
  const { readOnly } = useAuth();
  const qc = useQueryClient();
  const nav = useNavigate();
  const [tab, setTab] = useState<TabId>("overview");
  const [importReplaceModuleId, setImportReplaceModuleId] = useState<string | undefined>();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deletePreview, setDeletePreview] = useState<{ enrollments: number; lessonProgressRows: number } | null>(null);

  const detail = useQuery({
    queryKey: ["training-manage", courseId],
    queryFn: () => api<ManagerPayload>(`/api/training/manage/courses/${courseId}`),
    enabled: Boolean(courseId),
  });

  const versions = useQuery({
    queryKey: ["training-manage", courseId, "versions"],
    queryFn: () =>
      api<{
        versions: {
          id: string;
          versionNumber: number;
          type: string;
          summary: string;
          createdAt: string;
          actorName: string;
          changedItems?: { restored?: boolean; purgeAfter?: string };
        }[];
      }>(`/api/training/manage/courses/${courseId}/versions`),
    enabled: Boolean(courseId),
  });

  const learners = useQuery({
    queryKey: ["training-manage", courseId, "learners"],
    queryFn: () =>
      api<{ rows: import("@/components/training/training-learners-table").TrainingLearnerRow[] }>(
        `/api/training/manage/courses/${courseId}/learners`,
      ),
    enabled: Boolean(courseId),
  });

  const restoreVersion = useMutation({
    mutationFn: (versionId: string) =>
      api(`/api/training/manage/courses/${courseId}/versions/${versionId}/restore`, { method: "POST" }),
    onSuccess: () => {
      toast.success("Restored");
      void qc.invalidateQueries({ queryKey: ["training-manage", courseId] });
    },
  });

  const action = useMutation({
    mutationFn: (name: string) => api(`/api/training/manage/courses/${courseId}/actions/${name}`, { method: "POST" }),
    onSuccess: (_, name) => {
      toast.success("Updated");
      if (name === "duplicate") {
        void qc.invalidateQueries({ queryKey: ["training"] });
        return;
      }
      void qc.invalidateQueries({ queryKey: ["training-manage", courseId] });
      void qc.invalidateQueries({ queryKey: ["training"] });
    },
  });

  const settings = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api(`/api/training/manage/courses/${courseId}/settings`, { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: () => {
      toast.success("Settings saved");
      void qc.invalidateQueries({ queryKey: ["training-manage", courseId] });
    },
  });

  const reorder = useMutation({
    mutationFn: async (draft: ContentOutline) => {
      await api(`/api/training/manage/courses/${courseId}/reorder`, {
        method: "POST",
        body: JSON.stringify({ kind: "modules", orderedIds: draft.map((m) => m.id) }),
      });
      for (const mod of draft) {
        await api(`/api/training/manage/courses/${courseId}/reorder`, {
          method: "POST",
          body: JSON.stringify({ kind: "sections", parentId: mod.id, orderedIds: mod.sections.map((s) => s.id) }),
        });
        for (const sec of mod.sections) {
          await api(`/api/training/manage/courses/${courseId}/reorder`, {
            method: "POST",
            body: JSON.stringify({ kind: "lessons", parentId: sec.id, orderedIds: sec.lessons.map((l) => l.id) }),
          });
        }
      }
    },
    onSuccess: () => {
      toast.success("Order saved");
      void qc.invalidateQueries({ queryKey: ["training-manage", courseId] });
    },
  });

  const permanentDelete = useMutation({
    mutationFn: () =>
      api(`/api/training/manage/courses/${courseId}/delete-permanent`, {
        method: "POST",
        body: JSON.stringify({ confirmTitle: deleteConfirm }),
      }),
    onSuccess: () => {
      toast.success("Course deleted");
      nav("/training/manage");
    },
  });

  async function openDelete() {
    const prev = await api<{ enrollments: number; lessonProgressRows: number }>(
      `/api/training/manage/courses/${courseId}/delete-preview`,
    );
    setDeletePreview(prev);
    setDeleteConfirm("");
    setDeleteOpen(true);
  }

  if (!detail.data || !courseId) {
    return <div className="px-10 py-6 text-sm text-muted-foreground">Loading…</div>;
  }

  const d = detail.data;
  const c = d.course;

  return (
    <div className="w-full space-y-6 px-10 pb-10 pt-2">
      <TrainingCourseManagerHeader course={c} onAction={(n) => action.mutate(n)} onDelete={() => void openDelete()} />

      <TrainingHubUnderlineTabs tabs={[...TABS]} value={tab} onValueChange={(id) => setTab(id as TabId)} />

      <div className="pt-4">
        {tab === "overview" ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Enrolled" value={d.stats.enrolled} />
              <Stat label="In progress" value={d.stats.inProgress} />
              <Stat label="Completed" value={d.stats.completed} />
              <Stat label="Avg quiz score" value={d.stats.avgQuizScore != null ? `${d.stats.avgQuizScore}` : "—"} />
            </div>
            <p className="text-sm text-muted-foreground">
              Last updated {d.updatedAt ? new Date(d.updatedAt).toLocaleString() : "—"}
              {d.updatedByName ? ` by ${d.updatedByName}` : ""}
            </p>
          </div>
        ) : null}

        {tab === "content" && courseId ? (
          <TrainingCourseManagerContent
            courseId={courseId}
            outline={d.outline}
            readOnly={readOnly}
            saving={reorder.isPending}
            onSaveOrder={(draft) => reorder.mutateAsync(draft)}
            onReplaceImport={(moduleId) => {
              setImportReplaceModuleId(moduleId);
              setTab("import");
            }}
            onFetchDeletePreview={async (kind, id) => {
              const res = await api<{ preview: { title: string; lessonCount: number; quizCount: number; learnersWithProgress: number } }>(
                `/api/training/manage/courses/${courseId}/content/${kind}/${id}/delete-preview`,
              );
              return res.preview;
            }}
            onRename={async (kind, id, title) => {
              await api(`/api/training/manage/courses/${courseId}/content/${kind}/${id}/rename`, {
                method: "PATCH",
                body: JSON.stringify({ title }),
              });
              toast.success("Renamed");
              void qc.invalidateQueries({ queryKey: ["training-manage", courseId] });
            }}
            onProgression={async (moduleId, progressionMode) => {
              await api(`/api/training/manage/courses/${courseId}/modules/${moduleId}/progression`, {
                method: "PATCH",
                body: JSON.stringify({ progressionMode }),
              });
              toast.success("Lock setting updated");
              void qc.invalidateQueries({ queryKey: ["training-manage", courseId] });
            }}
            onPublish={async (moduleId, isPublished) => {
              await api(`/api/training/manage/courses/${courseId}/modules/${moduleId}/publish`, {
                method: "PATCH",
                body: JSON.stringify({ isPublished }),
              });
              toast.success(isPublished ? "Module published" : "Module unpublished");
              void qc.invalidateQueries({ queryKey: ["training-manage", courseId] });
              void qc.invalidateQueries({ queryKey: ["training", "catalog"] });
            }}
            onDelete={async (kind, id, confirmTitle) => {
              await api(`/api/training/manage/courses/${courseId}/content/${kind}/${id}/delete`, {
                method: "POST",
                body: JSON.stringify({ confirmTitle }),
              });
              toast.success("Deleted");
              void qc.invalidateQueries({ queryKey: ["training-manage", courseId] });
              void qc.invalidateQueries({ queryKey: ["training-manage", courseId, "versions"] });
            }}
          />
        ) : null}

        {tab === "import" ? (
          <TrainingImportPanel
            previewPath={`/api/training/manage/courses/${courseId}/import/preview`}
            commitPath={`/api/training/manage/courses/${courseId}/import/commit`}
            disabled={readOnly}
            showRemoveMissing
            defaultCourseId={courseId}
            lockTargetCourse
            outline={d.outline}
            defaultReplaceModuleId={importReplaceModuleId}
            defaultImportMode={importReplaceModuleId ? "replace" : undefined}
            onCommitted={() => {
              setImportReplaceModuleId(undefined);
              void qc.invalidateQueries({ queryKey: ["training-manage", courseId] });
            }}
          />
        ) : null}

        {tab === "settings" ? (
          <TrainingCourseManagerSettings
            course={c}
            outline={d.outline}
            saving={settings.isPending}
            onSave={(body) => settings.mutate(body)}
          />
        ) : null}

        {tab === "versions" ? (
          <div className="space-y-6">
            <ul className="space-y-2">
              {(versions.data?.versions || []).map((v) => (
                <li key={v.id} className="flex flex-wrap items-start justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
                  <div>
                    <p className="font-medium">
                      v{v.versionNumber} · {v.summary}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {v.type} · {v.actorName} · {new Date(v.createdAt).toLocaleString()}
                    </p>
                  </div>
                  {versionRestorableDelete(v) && !readOnly ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={restoreVersion.isPending}
                      onClick={() => restoreVersion.mutate(v.id)}
                    >
                      Restore
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
            {courseId && d.outline.some((mod) => mod.importMeta) ? (
              <div className="space-y-2">
                <p className="text-sm font-medium">Imported packages</p>
                <ul className="space-y-2">
                  {d.outline.flatMap((mod) => {
                    const meta = mod.importMeta;
                    if (!meta) return [];
                    const rows =
                      meta.importHistory?.length ?
                        meta.importHistory.map((h) => ({
                          importedAt: h.importedAt,
                          label: h.sourceFilename || h.packageId || "package",
                        }))
                      : [
                          {
                            importedAt: meta.importedAt,
                            label: meta.sourceFilename || meta.packageId || "package",
                          },
                        ];
                    return rows.map((row) => {
                      const iso = new Date(row.importedAt).toISOString();
                      return (
                        <li
                          key={`${mod.id}-${iso}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-medium truncate">{mod.title}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {formatWhen(row.importedAt)} · {row.label}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              void api<{ downloadUrl: string }>(
                                `/api/training/manage/courses/${courseId}/modules/${mod.id}/import-package/history/${encodeURIComponent(iso)}`,
                              ).then((r) => {
                                window.open(r.downloadUrl, "_blank", "noopener");
                              });
                            }}
                          >
                            Download
                          </Button>
                        </li>
                      );
                    });
                  })}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}

        {tab === "learners" ? (
          <TrainingLearnersTable rows={learners.data?.rows || []} showCourseColumn={false} />
        ) : null}
      </div>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete course permanently</DialogTitle>
            <DialogDescription>
              This cannot be undone. {deletePreview?.enrollments ?? 0} enrollment(s) and{" "}
              {deletePreview?.lessonProgressRows ?? 0} progress row(s) will be removed. Type the course title to confirm.
            </DialogDescription>
          </DialogHeader>
          <Input value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} placeholder={c.title} />
          <DialogFooter>
            <Button variant="destructive" disabled={deleteConfirm.trim() !== c.title} onClick={() => permanentDelete.mutate()}>
              Delete permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold">{value}</p>
    </div>
  );
}