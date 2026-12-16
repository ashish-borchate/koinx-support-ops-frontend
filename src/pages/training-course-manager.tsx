import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ChevronDown, ChevronUp, MoreHorizontal } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/design/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { TrainingImportPanel } from "@/components/training/training-import-panel";
import { useAuth } from "@/lib/auth";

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
  outline: {
    id: string;
    title: string;
    progressionMode: string;
    sections: { id: string; title: string; lessons: { id: string; title: string }[] }[];
  }[];
};

const ROLE_OPTIONS = [
  { key: "agent", label: "Support Agent" },
  { key: "tech_agent", label: "Training Agent" },
  { key: "senior_agent", label: "Senior Agent" },
  { key: "supervisor", label: "Supervisor" },
  { key: "admin", label: "Admin" },
];

export function TrainingCourseManagerPage() {
  const { courseId } = useParams();
  const { readOnly } = useAuth();
  const qc = useQueryClient();
  const nav = useNavigate();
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
    queryFn: () => api<{ versions: { id: string; versionNumber: number; type: string; summary: string; createdAt: string; actorName: string }[] }>(
      `/api/training/manage/courses/${courseId}/versions`,
    ),
    enabled: Boolean(courseId),
  });

  const learners = useQuery({
    queryKey: ["training-manage", courseId, "learners"],
    queryFn: () => api<{ learners: { enrollmentId: string; name: string; status: string; progressPct: number; dueDate: string }[] }>(
      `/api/training/manage/courses/${courseId}/learners`,
    ),
    enabled: Boolean(courseId),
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
    mutationFn: (body: { kind: string; orderedIds: string[] }) =>
      api(`/api/training/manage/courses/${courseId}/reorder`, { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["training-manage", courseId] }),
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

  if (!detail.data) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  const d = detail.data;
  const c = d.course;

  function move(ids: string[], index: number, dir: -1 | 1) {
    const j = index + dir;
    if (j < 0 || j >= ids.length) return;
    const next = [...ids];
    [next[index], next[j]] = [next[j]!, next[index]!];
    return next;
  }

  async function openDelete() {
    const prev = await api<{ enrollments: number; lessonProgressRows: number }>(
      `/api/training/manage/courses/${courseId}/delete-preview`,
    );
    setDeletePreview(prev);
    setDeleteConfirm("");
    setDeleteOpen(true);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="flex flex-wrap items-start gap-3">
        <PageHeader
          title={c.title}
          description={`Course ID · ${c.id}${c.externalId ? ` · ext ${c.externalId}` : ""}`}
        />
        <div className="ml-auto flex flex-wrap gap-2">
          {!c.isPublished ? <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-800">Draft</span> : null}
          {c.isHiddenFromLibrary ? <span className="rounded-full bg-muted px-2 py-0.5 text-xs">Hidden from library</span> : null}
          {c.isArchived ? <span className="rounded-full bg-muted px-2 py-0.5 text-xs">Archived</span> : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => action.mutate(c.isPublished ? "unpublish" : "publish")}>
                {c.isPublished ? "Unpublish" : "Publish"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => action.mutate(c.isHiddenFromLibrary ? "show" : "hide")}>
                {c.isHiddenFromLibrary ? "Show in library" : "Hide from library"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => action.mutate(c.isArchived ? "unarchive" : "archive")}>
                {c.isArchived ? "Restore from archive" : "Archive"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => action.mutate("duplicate")}>Duplicate course</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive" onClick={() => void openDelete()}>
                Delete permanently…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button asChild variant="ghost">
            <Link to="/training/manage">← All courses</Link>
          </Button>
        </div>
      </div>

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="content">Content</TabsTrigger>
          <TabsTrigger value="import">Import</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
          <TabsTrigger value="versions">Version history</TabsTrigger>
          <TabsTrigger value="learners">Learners</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4 pt-4">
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
        </TabsContent>

        <TabsContent value="content" className="space-y-4 pt-4">
          <p className="text-sm text-muted-foreground">Drag order via up/down controls. Reorder writes a version entry.</p>
          {d.outline.map((mod) => {
            const modIds = d.outline.map((m) => m.id);
            const mi = modIds.indexOf(mod.id);
            return (
              <div key={mod.id} className="rounded-2xl border p-4">
                <div className="flex items-center gap-2">
                  <p className="font-semibold">{mod.title}</p>
                  <span className="text-xs text-muted-foreground">{mod.progressionMode}</span>
                  <div className="ml-auto flex gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => {
                        const o = move(modIds, mi, -1);
                        if (o) reorder.mutate({ kind: "modules", orderedIds: o });
                      }}
                    >
                      <ChevronUp className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => {
                        const o = move(modIds, mi, 1);
                        if (o) reorder.mutate({ kind: "modules", orderedIds: o });
                      }}
                    >
                      <ChevronDown className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                {mod.sections.map((sec) => (
                  <div key={sec.id} className="ml-4 mt-3 border-l pl-4">
                    <p className="text-sm font-medium">{sec.title}</p>
                    <ul className="mt-1 space-y-1">
                      {sec.lessons.map((les, li) => {
                        const lesIds = sec.lessons.map((l) => l.id);
                        return (
                          <li key={les.id} className="flex items-center gap-2 text-sm">
                            <Link className="text-primary hover:underline" to={`/training/courses/${courseId}/lessons/${les.id}`}>
                              {les.title}
                            </Link>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7"
                              onClick={() => {
                                const o = move(lesIds, li, -1);
                                if (o) reorder.mutate({ kind: "lessons", orderedIds: o });
                              }}
                            >
                              <ChevronUp className="h-3 w-3" />
                            </Button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            );
          })}
        </TabsContent>

        <TabsContent value="import" className="pt-4">
          <p className="mb-4 text-sm text-muted-foreground">
            Import a module package into this course. Items match by externalId. Preview shows New, Updated, and content only in the course (removed if you tick remove-missing).
          </p>
          {courseId ? (
            <TrainingImportPanel
              previewPath={`/api/training/manage/courses/${courseId}/import/preview`}
              commitPath={`/api/training/manage/courses/${courseId}/import/commit`}
              disabled={readOnly}
              showRemoveMissing
              onCommitted={() => {
                void qc.invalidateQueries({ queryKey: ["training-manage", courseId] });
              }}
            />
          ) : null}
        </TabsContent>

        <TabsContent value="settings" className="space-y-6 pt-4">
          <SettingsForm course={c} onSave={(body) => settings.mutate(body)} outline={d.outline} />
        </TabsContent>

        <TabsContent value="versions" className="pt-4">
          <ul className="space-y-2">
            {(versions.data?.versions || []).map((v) => (
              <li key={v.id} className="rounded-lg border px-3 py-2 text-sm">
                <p className="font-medium">
                  v{v.versionNumber} · {v.summary}
                </p>
                <p className="text-xs text-muted-foreground">
                  {v.type} · {v.actorName} · {new Date(v.createdAt).toLocaleString()}
                </p>
              </li>
            ))}
          </ul>
        </TabsContent>

        <TabsContent value="learners" className="pt-4">
          <div className="mb-3">
            <Button asChild variant="outline" size="sm">
              <Link to="/training/reports">Training Analytics</Link>
            </Button>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2">Learner</th>
                <th>Status</th>
                <th>Progress</th>
                <th>Due</th>
              </tr>
            </thead>
            <tbody>
              {(learners.data?.learners || []).map((l) => (
                <tr key={l.enrollmentId} className="border-b border-border/40">
                  <td className="py-2">{l.name}</td>
                  <td>{l.status}</td>
                  <td>{l.progressPct}%</td>
                  <td>{l.dueDate || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TabsContent>
      </Tabs>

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

function SettingsForm({
  course,
  outline,
  onSave,
}: {
  course: ManagerCourse;
  outline: ManagerPayload["outline"];
  onSave: (body: Record<string, unknown>) => void;
}) {
  const [title, setTitle] = useState(course.title);
  const [description, setDescription] = useState(course.description);
  const [coverColor, setCoverColor] = useState(course.coverColor);
  const [coverIcon, setCoverIcon] = useState(course.coverIcon);
  const [lockLessons, setLockLessons] = useState(course.lockLessonsUntilPrevious);
  const [requireQuiz, setRequireQuiz] = useState(course.requireModuleQuizPass);
  const [passMark, setPassMark] = useState(String(course.moduleQuizPassMark));
  const [roles, setRoles] = useState<string[]>(course.visibleRoleKeys);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Title</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div>
          <Label>Cover colour</Label>
          <Input value={coverColor} onChange={(e) => setCoverColor(e.target.value)} placeholder="#0ea5e9" />
        </div>
      </div>
      <div>
        <Label>Description</Label>
        <Input value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div>
        <Label>Cover icon (emoji or lucide name)</Label>
        <Input value={coverIcon} onChange={(e) => setCoverIcon(e.target.value)} />
      </div>
      <label className="flex items-center justify-between gap-3 rounded-lg border p-3">
        <span className="text-sm">Lock lessons until previous is completed</span>
        <input type="checkbox" checked={lockLessons} onChange={(e) => setLockLessons(e.target.checked)} />
      </label>
      <label className="flex items-center justify-between gap-3 rounded-lg border p-3">
        <span className="text-sm">Require passing module quiz to unlock next module</span>
        <input type="checkbox" checked={requireQuiz} onChange={(e) => setRequireQuiz(e.target.checked)} />
      </label>
      <div>
        <Label>Module quiz pass mark %</Label>
        <Input type="number" value={passMark} onChange={(e) => setPassMark(e.target.value)} />
      </div>
      <div>
        <Label className="mb-2 block">Visible to roles (empty = all)</Label>
        <div className="flex flex-wrap gap-2">
          {ROLE_OPTIONS.map((r) => (
            <Button
              key={r.key}
              type="button"
              size="sm"
              variant={roles.includes(r.key) ? "default" : "outline"}
              onClick={() =>
                setRoles((prev) => (prev.includes(r.key) ? prev.filter((x) => x !== r.key) : [...prev, r.key]))
              }
            >
              {r.label}
            </Button>
          ))}
        </div>
      </div>
      <Button
        onClick={() =>
          onSave({
            title,
            description,
            coverColor,
            coverIcon,
            lockLessonsUntilPrevious: lockLessons,
            requireModuleQuizPass: requireQuiz,
            moduleQuizPassMark: Number(passMark),
            visibleRoleKeys: roles,
            moduleProgression: outline.map((m) => ({
              moduleId: m.id,
              progressionMode: m.progressionMode || "inherit",
            })),
          })
        }
      >
        Save settings
      </Button>
    </div>
  );
}