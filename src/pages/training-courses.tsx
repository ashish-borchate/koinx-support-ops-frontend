import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { GraduationCap, PlayCircle, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/design/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/design/empty-state";
import { TrainingAdminMenu } from "@/components/training/training-admin-menu";
import { TrainingProgressRing } from "@/components/training/training-progress-ring";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { courseCoverGradient } from "@/lib/training-course-utils";
import { cn } from "@/lib/utils";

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
  const { can } = useAuth();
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
  const showAdmin = can("training.manage") || can("training.edit");

  return (
    <div className="mx-auto max-w-5xl space-y-10 p-8">
      <div className="flex items-start justify-between gap-4">
        <PageHeader title="My Training" description="Your assigned courses and the reference library." />
        {showAdmin ? <TrainingAdminMenu /> : null}
      </div>

      <section className="space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Assigned to you</h2>
        {items.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="No assignments yet"
            body="When a course is assigned, you'll see it here with progress and a one-click Continue button."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {items.map((c) => (
              <CourseCard
                key={c.enrollmentId}
                courseId={c.courseId}
                title={c.title}
                description={c.description}
                progressPct={c.progressPct}
                meta={`${c.status.replace("_", " ")}${c.dueDate ? ` · Due ${c.dueDate}` : ""}`}
                cta="Continue"
              />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Course library</h2>
          {catalog.data?.canEdit ? (
            <Button asChild size="sm" variant="outline" className="h-9 rounded-[10px]">
              <Link to="/training/manage">Manage courses</Link>
            </Button>
          ) : null}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {(catalog.data?.courses || []).map((c) => (
            <CourseCard
              key={c.id}
              courseId={c.id}
              title={c.title}
              description={c.description}
              progressPct={0}
              meta={c.isReference ? "Reference library" : "Open course"}
              cta="Open"
              subtle
            />
          ))}
        </div>
      </section>
    </div>
  );
}

function CourseCard({
  courseId,
  title,
  description,
  progressPct,
  meta,
  cta,
  subtle,
}: {
  courseId: string;
  title: string;
  description: string;
  progressPct: number;
  meta: string;
  cta: string;
  subtle?: boolean;
}) {
  const gradient = courseCoverGradient(courseId);
  return (
    <article className="overflow-hidden rounded-2xl border border-border bg-card transition-shadow duration-150 hover:shadow-[0_4px_16px_rgba(18,24,38,.06)]">
      <div className={cn("h-24 bg-gradient-to-br p-5 text-white", gradient)}>
        <GraduationCap className="size-8 opacity-90" />
      </div>
      <div className="space-y-3 p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-lg font-semibold leading-snug">{title}</h3>
            <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{description || "Training course"}</p>
            <p className="mt-2 text-[13px] text-muted-foreground">{meta}</p>
          </div>
          {!subtle ? <TrainingProgressRing pct={progressPct} /> : null}
        </div>
        {!subtle ? (
          <div className="h-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary transition-all" style={{ width: `${progressPct}%` }} />
          </div>
        ) : null}
        <Button asChild className="h-11 w-full rounded-[10px]">
          <Link to={`/training/courses/${courseId}/play`}>
            <PlayCircle className="mr-2 size-4" />
            {cta}
          </Link>
        </Button>
      </div>
    </article>
  );
}