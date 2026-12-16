import { Link, useSearchParams } from "react-router-dom";
import { TrainingImportPanel } from "@/components/training/training-import-panel";
import { useAuth } from "@/lib/auth";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export function TrainingImportPage() {
  const { can, readOnly } = useAuth();
  const [params] = useSearchParams();
  const courseId = params.get("courseId") || undefined;
  const canImport = can("training.manage") && !readOnly;

  const outline = useQuery({
    queryKey: ["training-manage", courseId, "outline-import"],
    queryFn: () =>
      api<{ outline: { id: string; title: string }[] }>(`/api/training/manage/courses/${courseId}`).then((r) => r.outline),
    enabled: Boolean(courseId),
  });

  if (!can("training.manage")) {
    return (
      <div className="px-10 pt-6 text-sm text-muted-foreground">
        You need <code>training.manage</code> to import course packages.
      </div>
    );
  }

  const previewPath = courseId
    ? `/api/training/manage/courses/${courseId}/import/preview`
    : "/api/training/import/preview";
  const commitPath = courseId
    ? `/api/training/manage/courses/${courseId}/import/commit`
    : "/api/training/import/commit";

  return (
    <div className="w-full space-y-6 px-10 pb-10 pt-2">
      <Link
        to={courseId ? `/training/manage/${courseId}` : "/training/manage"}
        className="inline-flex text-sm text-muted-foreground hover:text-primary"
      >
        ← {courseId ? "Back to course" : "All courses"}
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {courseId ? "Import package" : "Import course package"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Upload a module zip or course-package.json with screenshots. Preview shows New, Updated, and Unchanged items.
        </p>
      </div>

      <TrainingImportPanel
        previewPath={previewPath}
        commitPath={commitPath}
        disabled={!canImport}
        showRemoveMissing={Boolean(courseId)}
        defaultCourseId={courseId}
        lockTargetCourse={Boolean(courseId)}
        outline={outline.data}
        onCommitted={() => undefined}
      />
    </div>
  );
}