import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { GraduationCap, PlayCircle } from "lucide-react";
import { PageHeader } from "@/components/design/page-header";
import { Button } from "@/components/ui/button";
import { TrainingAdminMenu } from "@/components/training/training-admin-menu";
import { TrainingProgressRing } from "@/components/training/training-progress-ring";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { courseCoverGradient, formatEstDuration } from "@/lib/training-course-utils";
import { pluralize } from "@/lib/training-content-utils";
import { cn } from "@/lib/utils";
import { TrainingCourseAdminMenu } from "@/components/training/training-course-admin-menu";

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
  isHiddenFromLibrary?: boolean;
  isArchived?: boolean;
  isReference: boolean;
  stats?: { moduleCount: number; lessonCount: number; estMinutes: number; quizCount: number };
};

export function TrainingCoursesPage() {
  const { can, effective } = useAuth();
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
  const roleKey = effective?.roleKey ?? "";
  const hideEmptyAssigned = (roleKey === "admin" || roleKey === "supervisor") && items.length === 0;
  const showAssignedSection = !hideEmptyAssigned;
  const showAdmin = can("training.manage") || can("training.edit");

  const progressByCourse = useMemo(() => new Map(items.map((i) => [i.courseId, i])), [items]);

  return (
    <div className="w-full space-y-10 px-10 py-6">
      <div className="flex items-start justify-between gap-4">
        <PageHeader title="My Training" description="Assigned courses and the training library." />
        {showAdmin ? (
          <div className="flex h-9 items-center gap-2">
            {catalog.data?.canManage ? (
              <Button asChild variant="outline" className="h-9 rounded-[10px] px-3 text-sm">
                <Link to="/training/manage">Course Manager</Link>
              </Button>
            ) : null}
            <TrainingAdminMenu />
          </div>
        ) : null}
      </div>

      {showAssignedSection ? (
        <section className="space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Assigned to you</h2>
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground">No assignments yet.</p>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
              {items.map((c) => (
                <CourseCard
                  key={c.enrollmentId}
                  courseId={c.courseId}
                  title={c.title}
                  progressPct={c.progressPct}
                  stats={null}
                  cta="Continue"
                  adminCourse={null}
                />
              ))}
            </div>
          )}
        </section>
      ) : null}

      <section className="space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Course library</h2>
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {(catalog.data?.courses || []).map((c) => {
            const enrolled = progressByCourse.get(c.id);
            return (
              <CourseCard
                key={c.id}
                courseId={c.id}
                title={c.title}
                progressPct={enrolled?.progressPct ?? 0}
                stats={c.stats}
                cta={enrolled && (enrolled.progressPct > 0 || enrolled.status !== "not_started") ? "Continue" : "Start"}
                meta={c.isReference ? "Reference library" : undefined}
                adminCourse={
                  catalog.data?.canManage
                    ? {
                        id: c.id,
                        title: c.title,
                        isPublished: c.isPublished,
                        isHiddenFromLibrary: Boolean(c.isHiddenFromLibrary),
                        isArchived: Boolean(c.isArchived),
                      }
                    : null
                }
              />
            );
          })}
        </div>
      </section>
    </div>
  );
}

function CourseCard({
  courseId,
  title,
  progressPct,
  stats,
  cta,
  meta,
  adminCourse,
}: {
  courseId: string;
  title: string;
  progressPct: number;
  stats: CatalogCourse["stats"] | null | undefined;
  cta: string;
  meta?: string;
  adminCourse: {
    id: string;
    title: string;
    isPublished: boolean;
    isHiddenFromLibrary: boolean;
    isArchived: boolean;
  } | null;
}) {
  const gradient = courseCoverGradient(courseId);
  const statLine = stats
    ? `${pluralize(stats.moduleCount, "module", "modules")} · ${stats.lessonCount} lessons · ${formatEstDuration(stats.estMinutes)}`
    : null;
  return (
    <article className="overflow-hidden rounded-2xl border border-border bg-card transition-shadow duration-150 hover:shadow-[0_4px_16px_rgba(18,24,38,.06)]">
      <div className="flex gap-4 p-4">
        <div className={cn("flex h-24 w-24 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white", gradient)}>
          <GraduationCap className="size-8 opacity-90" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-start justify-between gap-2">
            <h3 className="min-w-0 flex-1 truncate text-base font-semibold leading-snug">{title}</h3>
            <div className="flex shrink-0 items-center gap-1">
              {adminCourse ? <TrainingCourseAdminMenu course={adminCourse} /> : null}
              {progressPct > 0 ? <TrainingProgressRing pct={progressPct} size={44} stroke={5} /> : null}
            </div>
          </div>
          {statLine ? <p className="mt-1 text-[13px] text-muted-foreground">{statLine}</p> : null}
          {meta ? <p className="mt-1 text-[12px] text-muted-foreground">{meta}</p> : null}
          {progressPct > 0 ? (
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary transition-all" style={{ width: `${progressPct}%` }} />
            </div>
          ) : null}
          <Button asChild size="sm" className="mt-auto h-9 w-fit rounded-[10px]">
            <Link to={`/training/courses/${courseId}/play`}>
              <PlayCircle className="mr-1.5 size-4" />
              {cta}
            </Link>
          </Button>
        </div>
      </div>
    </article>
  );
}