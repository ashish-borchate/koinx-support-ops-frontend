import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { GraduationCap, PlayCircle } from "lucide-react";
import { PageHeader } from "@/components/design/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/design/empty-state";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

type MyItem = {
  enrollmentId: string;
  courseId: string;
  title: string;
  description: string;
  progressPct: number;
  status: string;
  dueDate: string;
};

type CatalogCourse = {
  id: string;
  title: string;
  description: string;
  isPublished: boolean;
  isReference: boolean;
};

export function TrainingCoursesPage() {
  const { can, readOnly } = useAuth();
  const my = useQuery({
    queryKey: ["training", "my"],
    queryFn: () => api<{ items: MyItem[] }>("/api/training/my"),
  });
  const catalog = useQuery({
    queryKey: ["training", "courses"],
    queryFn: () =>
      api<{ courses: CatalogCourse[]; canEdit: boolean; canManage: boolean }>("/api/training/courses"),
  });

  const items = my.data?.items || [];

  return (
    <div className="mx-auto max-w-5xl space-y-10 p-6">
      <PageHeader
        title="My Training"
        description="Assigned courses, progress, and the course library."
        action={
          can("training.manage") && !readOnly ? (
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link to="/training/import">Import package</Link>
              </Button>
              <Button asChild variant="secondary" size="sm">
                <Link to="/training/reports">Reports & grading</Link>
              </Button>
            </div>
          ) : null
        }
      />

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Assigned to you</h2>
        {items.length === 0 ? (
          <EmptyState title="No assignments yet" body="When a course is assigned, it will appear here with due dates and progress." />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {items.map((c) => (
              <div
                key={c.enrollmentId}
                className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-card)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{c.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {c.status.replace("_", " ")}
                      {c.dueDate ? ` · due ${c.dueDate}` : ""}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-primary">{c.progressPct}%</span>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-primary transition-all" style={{ width: `${c.progressPct}%` }} />
                </div>
                <Button asChild className="mt-4 w-full" size="sm">
                  <Link to={`/training/courses/${c.courseId}/play`}>
                    <PlayCircle className="mr-2 h-4 w-4" />
                    Resume
                  </Link>
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Course library</h2>
          {catalog.data?.canEdit ? (
            <Button asChild size="sm" variant="outline">
              <Link to="/training/manage">Manage courses</Link>
            </Button>
          ) : null}
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {(catalog.data?.courses || []).map((c) => (
            <Link
              key={c.id}
              to={`/training/courses/${c.id}/play`}
              className="flex gap-3 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-card)] hover:bg-muted/30"
            >
              <GraduationCap className="h-8 w-8 shrink-0 text-primary" />
              <div>
                <p className="font-semibold">{c.title}</p>
                <p className="line-clamp-2 text-sm text-muted-foreground">{c.description || "Training course"}</p>
                {c.isReference ? (
                  <span className="mt-1 inline-block text-[11px] font-semibold text-emerald-600">Reference library</span>
                ) : null}
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}