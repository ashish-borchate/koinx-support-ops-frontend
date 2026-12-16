import { Link, useSearchParams } from "react-router-dom";
import { PageHeader } from "@/components/design/page-header";
import { Button } from "@/components/ui/button";
import { TrainingImportPanel } from "@/components/training/training-import-panel";
import { useAuth } from "@/lib/auth";

export function TrainingImportPage() {
  const { can, readOnly } = useAuth();
  const [params] = useSearchParams();
  const courseId = params.get("courseId") || undefined;
  const canImport = can("training.manage") && !readOnly;

  if (!can("training.manage")) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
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
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <PageHeader
        title={courseId ? "Import into course" : "Import course package"}
        description="Upload a module zip or course-package.json with screenshots. Preview validates the package before commit."
        action={
          <Button asChild variant="outline" size="sm">
            <Link to={courseId ? `/training/manage/${courseId}` : "/training"}>← Back</Link>
          </Button>
        }
      />

      <TrainingImportPanel
        previewPath={previewPath}
        commitPath={commitPath}
        disabled={!canImport}
        showRemoveMissing={Boolean(courseId)}
        targetCourseId={courseId}
      />
    </div>
  );
}