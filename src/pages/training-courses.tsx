import { GraduationCap, Plus } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/design/page-header";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";

export function TrainingCoursesPage() {
  const { can } = useAuth();
  const canCreate = can("training.edit");

  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader
        title="Courses"
        description="Training courses for the support team. Course authoring expands in a later phase."
        action={
          canCreate ? (
            <Button onClick={() => toast.message("Course builder is coming in Phase 2.")}>
              <Plus className="size-4" />
              New course
            </Button>
          ) : null
        }
      />
      <div className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed bg-muted/20 px-6 py-12 text-center">
        <GraduationCap className="mb-3 size-10 text-muted-foreground/70" aria-hidden />
        <p className="text-base font-medium text-foreground">No courses yet</p>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Published training courses will appear here. Admins can use the Sandbox tab to try block types in the meantime.
        </p>
        {canCreate ? (
          <Button className="mt-6" variant="secondary" onClick={() => toast.message("Course builder is coming in Phase 2.")}>
            <Plus className="size-4" />
            New course
          </Button>
        ) : null}
      </div>
    </div>
  );
}