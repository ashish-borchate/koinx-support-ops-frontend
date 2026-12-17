import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/design/page-header";
import { DataTableShell } from "@/components/bits";
import { Button } from "@/components/ui/button";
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
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { courseCoverGradient } from "@/lib/training-course-utils";
import { TrainingCourseStatusChip, trainingCourseStatus } from "@/components/training/training-course-status-chip";
import { cn } from "@/lib/utils";
import { formatWhen } from "@/lib/format";

type ManageCourse = {
  id: string;
  title: string;
  isPublished: boolean;
  isHiddenFromLibrary: boolean;
  isArchived: boolean;
  coverColor?: string;
  moduleCount?: number;
  lessonCount?: number;
  learnerCount?: number;
  updatedAt?: string;
};

type Filter = "all" | "published" | "draft" | "hidden" | "archived";

export function TrainingManageListPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>("all");
  const [deleteTarget, setDeleteTarget] = useState<ManageCourse | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState("");

  const { data } = useQuery({
    queryKey: ["training-manage", "courses", "all"],
    queryFn: () => api<{ courses: ManageCourse[] }>("/api/training/manage/courses?filter=active"),
  });

  const archived = useQuery({
    queryKey: ["training-manage", "courses", "archived"],
    queryFn: () => api<{ courses: ManageCourse[] }>("/api/training/manage/courses?filter=archived"),
  });

  const courses = useMemo(() => {
    const active = data?.courses ?? [];
    const arch = archived.data?.courses ?? [];
    const merged =
      filter === "archived" ? arch : [...active, ...arch.filter((a) => !active.some((x) => x.id === a.id))];
    return merged.filter((c) => {
      const st = trainingCourseStatus(c);
      if (filter === "all") return st !== "archived";
      if (filter === "archived") return st === "archived";
      return st === filter;
    });
  }, [archived.data?.courses, data?.courses, filter]);

  const action = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      api(`/api/training/manage/courses/${id}/actions/${name}`, { method: "POST" }),
    onSuccess: () => {
      toast.success("Updated");
      void qc.invalidateQueries({ queryKey: ["training-manage"] });
      void qc.invalidateQueries({ queryKey: ["training"] });
    },
  });

  const permanentDelete = useMutation({
    mutationFn: (id: string) =>
      api(`/api/training/manage/courses/${id}/delete-permanent`, {
        method: "POST",
        body: JSON.stringify({ confirmTitle: deleteConfirm }),
      }),
    onSuccess: () => {
      toast.success("Course deleted");
      setDeleteTarget(null);
      setDeleteConfirm("");
      void qc.invalidateQueries({ queryKey: ["training-manage"] });
      void qc.invalidateQueries({ queryKey: ["training"] });
    },
  });

  const segments: Array<{ id: Filter; label: string }> = [
    { id: "all", label: "All" },
    { id: "published", label: "Published" },
    { id: "draft", label: "Draft" },
    { id: "hidden", label: "Hidden" },
    { id: "archived", label: "Archived" },
  ];

  return (
    <div className="w-full space-y-6 px-10 py-2">
      <Link to="/training" className="inline-flex text-sm text-muted-foreground hover:text-primary">
        ← All courses
      </Link>
      <PageHeader title="Course Manager" description="Publish, import, and configure training courses." />

      <div className="inline-flex rounded-lg border border-border bg-muted/30 p-0.5">
        {segments.map((s) => (
          <button
            key={s.id}
            type="button"
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              filter === s.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
            onClick={() => setFilter(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>

      <DataTableShell className="overflow-x-auto">
        <table className="w-full min-w-[64rem] table-fixed text-sm">
          <colgroup>
            <col className="w-[34%]" />
            <col className="w-[11%]" />
            <col className="w-[8%]" />
            <col className="w-[8%]" />
            <col className="w-[8%]" />
            <col className="w-[14%]" />
            <col className="w-[17%]" />
          </colgroup>
          <thead className="border-b bg-muted/20 text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-3 text-left font-medium">Course</th>
              <th className="px-3 py-3 text-left font-medium">Status</th>
              <th className="px-3 py-3 text-right font-medium">Modules</th>
              <th className="px-3 py-3 text-right font-medium">Lessons</th>
              <th className="px-3 py-3 text-right font-medium">Learners</th>
              <th className="px-3 py-3 text-left font-medium">Updated</th>
              <th className="px-3 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {courses.map((c) => {
              const status = trainingCourseStatus(c);
              return (
                <tr key={c.id} className="border-t border-border/50 hover:bg-muted/20">
                  <td className="px-3 py-3">
                    <Link to={`/training/manage/${c.id}`} className="flex min-w-0 items-center gap-3 hover:underline">
                      <span
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-md bg-gradient-to-br text-xs font-semibold text-white",
                          courseCoverGradient(c.id),
                        )}
                      >
                        {c.title.slice(0, 1)}
                      </span>
                      <span className="min-w-0 truncate font-medium">{c.title}</span>
                    </Link>
                  </td>
                  <td className="px-3 py-3">
                    <TrainingCourseStatusChip status={status} />
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">{c.moduleCount ?? "—"}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{c.lessonCount ?? "—"}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{c.learnerCount ?? "—"}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">
                    {c.updatedAt ? formatWhen(c.updatedAt) : "—"}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Button asChild size="sm" variant="outline" className="h-8">
                        <Link to={`/training/manage/${c.id}`}>Edit</Link>
                      </Button>
                      <Button asChild size="sm" variant="secondary" className="h-8">
                        <Link to={`/training/import?courseId=${c.id}`}>Import</Link>
                      </Button>
                      <CourseActionsMenu
                        course={c}
                        onAction={(name) => action.mutate({ id: c.id, name })}
                        onDelete={() => {
                          setDeleteTarget(c);
                          setDeleteConfirm("");
                        }}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </DataTableShell>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete course permanently?</DialogTitle>
            <DialogDescription>
              Type <strong>{deleteTarget?.title}</strong> to confirm. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <Input value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} placeholder="Course title" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={deleteConfirm !== deleteTarget?.title || permanentDelete.isPending}
              onClick={() => deleteTarget && permanentDelete.mutate(deleteTarget.id)}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CourseActionsMenu({
  course,
  onAction,
  onDelete,
}: {
  course: ManageCourse;
  onAction: (name: string) => void;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="More actions" title="More actions">
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => onAction(course.isPublished ? "unpublish" : "publish")}>
          {course.isPublished ? "Unpublish" : "Publish"}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onAction(course.isHiddenFromLibrary ? "show" : "hide")}>
          {course.isHiddenFromLibrary ? "Show in library" : "Hide from library"}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onAction("duplicate")}>Duplicate</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onAction(course.isArchived ? "unarchive" : "archive")}>
          {course.isArchived ? "Restore" : "Archive"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={onDelete}>
          Delete…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}