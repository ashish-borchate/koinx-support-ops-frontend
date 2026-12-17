import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { GraduationCap, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TrainingAdminMenu } from "@/components/training/training-admin-menu";
import { TrainingProgressBar } from "@/components/training/training-progress-bar";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { courseCoverGradient, findContinueTarget, formatEstDuration } from "@/lib/training-course-utils";
import { trainingCourseStatus } from "@/components/training/training-course-status-chip";
import { pluralize } from "@/lib/training-content-utils";
import { cn } from "@/lib/utils";
import { TrainingCourseAdminMenu } from "@/components/training/training-course-admin-menu";
import type { TrainingPlayerResponse } from "@/lib/training-player-types";
import { TrainingCourseStatusChip } from "@/components/training/training-course-status-chip";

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
  const { can } = useAuth();
  const navigate = useNavigate();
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
  const inProgress = items.filter((i) => i.status === "in_progress" || (i.progressPct > 0 && i.status !== "completed"));
  const heroCourse = inProgress[0] ?? items.find((i) => i.status !== "completed");

  const heroPlayer = useQuery({
    queryKey: ["training", "player", heroCourse?.courseId],
    queryFn: () => api<TrainingPlayerResponse>(`/api/training/courses/${heroCourse!.courseId}/player`),
    enabled: Boolean(heroCourse?.courseId),
  });

  const progressByCourse = useMemo(() => new Map(items.map((i) => [i.courseId, i])), [items]);
  const courses = catalog.data?.courses ?? [];
  const showAdmin = can("training.manage") || can("training.edit");
  const cont = heroPlayer.data ? findContinueTarget(heroPlayer.data) : null;

  return (
    <div className="w-full space-y-8 px-10 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <TitleBlock />
        {showAdmin ? (
          <div className="flex h-9 shrink-0 items-center gap-2">
            {can("training.dashboard") ? (
              <Button asChild variant="outline" className="h-9 rounded-[10px] px-3 text-sm">
                <Link to="/training/dashboard">Dashboard</Link>
              </Button>
            ) : null}
            {catalog.data?.canManage ? (
              <Button asChild variant="outline" className="h-9 rounded-[10px] px-3 text-sm">
                <Link to="/training/manage">Course Manager</Link>
              </Button>
            ) : null}
            <TrainingAdminMenu />
          </div>
        ) : null}
      </header>

      {heroCourse && inProgress.length > 0 ? (
        <section className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Continue learning</p>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-xl font-semibold">{heroCourse.title}</h2>
              <p className="mt-1 whitespace-nowrap text-sm text-muted-foreground">
                {cont ? `Continue: ${cont.title}` : "Pick up where you left off"}
              </p>
              <div className="mt-3 flex max-w-md items-center gap-3">
                <TrainingProgressBar pct={heroCourse.progressPct} widthClassName="min-w-[120px] flex-1" />
                <span className="whitespace-nowrap text-sm font-medium tabular-nums">{heroCourse.progressPct}%</span>
              </div>
            </div>
            <Button
              className="h-10 shrink-0"
              onClick={() => {
                if (!cont) {
                  navigate(`/training/courses/${heroCourse.courseId}/play`);
                  return;
                }
                if (cont.kind === "lesson") navigate(`/training/courses/${heroCourse.courseId}/lessons/${cont.lessonId}`);
                else navigate(`/training/quizzes/${cont.quizId}?course=${heroCourse.courseId}`);
              }}
            >
              <PlayCircle className="mr-2 size-4" />
              Continue
            </Button>
          </div>
        </section>
      ) : null}

      <section className="space-y-4">
        {courses.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
            No courses in the library yet.
          </p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 min-[1440px]:grid-cols-3 min-[1920px]:grid-cols-4">
            {courses.map((c) => {
              const enrolled = progressByCourse.get(c.id);
              const pct = enrolled?.progressPct ?? 0;
              const started = pct > 0 || enrolled?.status === "in_progress" || enrolled?.status === "completed";
              const cta = !started ? "Start" : enrolled?.status === "completed" ? "Review" : "Continue";
              const st = trainingCourseStatus({
                isPublished: c.isPublished,
                isHiddenFromLibrary: Boolean(c.isHiddenFromLibrary),
                isArchived: Boolean(c.isArchived),
              });
              return (
                <LibraryCourseCard
                  key={c.id}
                  course={c}
                  progressPct={pct}
                  cta={cta}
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
                  statusChip={catalog.data?.canManage && (st === "draft" || st === "hidden") ? st : null}
                />
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function TitleBlock() {
  return (
    <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
      <h1 className="text-2xl font-semibold tracking-tight">My Training</h1>
      <p className="whitespace-nowrap text-sm text-muted-foreground">Assigned courses and the training library.</p>
    </div>
  );
}

function LibraryCourseCard({
  course,
  progressPct,
  cta,
  adminCourse,
  statusChip,
}: {
  course: CatalogCourse;
  progressPct: number;
  cta: string;
  adminCourse: { id: string; title: string; isPublished: boolean; isHiddenFromLibrary: boolean; isArchived: boolean } | null;
  statusChip: string | null;
}) {
  const gradient = courseCoverGradient(course.id);
  const stats = course.stats;
  const meta = stats
    ? `${pluralize(stats.moduleCount, "module", "modules")} · ${stats.lessonCount} lessons · ${formatEstDuration(stats.estMinutes)}`
  : null;
  const started = progressPct > 0;

  return (
    <article className="relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-shadow hover:shadow-md">
      {adminCourse ? (
        <div className="absolute right-2 top-2 z-10">
          <TrainingCourseAdminMenu course={adminCourse} />
        </div>
      ) : null}
      <div className={cn("relative flex h-20 items-center gap-3 bg-gradient-to-br px-4 text-white", gradient)}>
        <GraduationCap className="size-8 opacity-90" />
        {statusChip ? (
          <span className="absolute left-3 top-3">
            <TrainingCourseStatusChip status={statusChip as "draft" | "hidden"} />
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-base font-semibold leading-snug">{course.title}</h3>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          {meta ? <p className="min-w-0 flex-1 whitespace-nowrap text-[13px] text-muted-foreground">{meta}</p> : <span className="flex-1" />}
          <Button asChild size="sm" className="h-8 shrink-0 rounded-[10px]">
            <Link to={`/training/courses/${course.id}/play`}>
              <PlayCircle className="mr-1 size-3.5" />
              {cta}
            </Link>
          </Button>
        </div>
        {started ? (
          <div className="mt-3 flex items-center gap-2">
            <TrainingProgressBar pct={progressPct} widthClassName="flex-1" />
            <span className="shrink-0 text-xs font-medium tabular-nums text-muted-foreground">{progressPct}%</span>
          </div>
        ) : null}
      </div>
    </article>
  );
}