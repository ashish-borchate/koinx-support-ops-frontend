import { useEffect, useState } from "react";
import { useNavigate, useParams, Link, useSearchParams } from "react-router-dom";
import { BookOpen, Check, Clock, GraduationCap, Layers, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTrainingPlayer } from "@/components/training/training-player-shell";
import { TrainingProgressRing } from "@/components/training/training-progress-ring";
import {
  courseCoverGradient,
  courseProgressPct,
  findContinueTarget,
  formatEstDuration,
  moduleLearningOutcome,
  moduleProgress,
  moduleQuizCount,
  moduleStatus,
  moduleUnlockHint,
  progressionLocked,
} from "@/lib/training-course-utils";
import { pluralize } from "@/lib/training-content-utils";
import { cn } from "@/lib/utils";
import { TrainingSkeleton } from "@/components/training/training-skeleton";
import { TrainingCourseHomeLessons } from "@/components/training/training-course-home-lessons";

export function TrainingCoursePlayerPage() {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const { data, isLoading } = useTrainingPlayer(courseId);
  const [searchParams] = useSearchParams();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const toggleModule = (modId: string) => {
    setExpanded((e) => {
      const open = e[modId] ?? false;
      if (open) return { ...e, [modId]: false };
      return { [modId]: true };
    });
  };

  useEffect(() => {
    const fromUrl = searchParams.get("module");
    if (!fromUrl || !data) return;
    const t = window.setTimeout(() => {
      document.getElementById(`training-module-${fromUrl}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
    return () => window.clearTimeout(t);
  }, [searchParams, data]);

  if (isLoading || !data || !courseId) {
    return (
      <div className="space-y-6 px-10 py-6">
        <TrainingSkeleton className="h-44 w-full" />
        <TrainingSkeleton className="h-32 w-full" />
      </div>
    );
  }

  const pct = Math.max(data.enrollment?.progressPct ?? 0, courseProgressPct(data));
  const cont = findContinueTarget(data);
  const started = pct > 0 || data.enrollment?.status === "in_progress" || data.enrollment?.status === "completed";
  const gradient = courseCoverGradient(data.course.id);

  return (
    <div className="w-full px-10 pb-6 pt-2">
      <div className="mb-4 mt-2 flex h-10 items-center border-b border-border text-[13px] text-muted-foreground">
        <Link to="/training" className="hover:text-primary">
          My Training
        </Link>
        <span className="mx-2">/</span>
        <span className="font-medium text-foreground">{data.course.title}</span>
      </div>

      <section className="mb-8 overflow-hidden rounded-2xl border border-border bg-card">
        <div className={cn("flex min-h-[180px] flex-col gap-4 bg-gradient-to-br p-6 text-white md:flex-row md:items-center", gradient)}>
          <div className="flex size-12 items-center justify-center rounded-xl bg-white/15">
            <GraduationCap className="size-7" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-[32px] font-semibold leading-10">{data.course.title}</h1>
            <p className="mt-1 line-clamp-2 text-sm text-white/90">{data.course.description || "Build skills at your own pace."}</p>
            {data.progressionLocksOff ? (
              <p className="mt-2 text-xs text-white/75">Locks are off for your role.</p>
            ) : null}
            <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-white/90">
              <div className="flex items-center gap-1.5">
                <Layers className="size-3.5" />
                <span>
                  {pluralize(data.stats.moduleCount, "module", "modules")} · {pluralize(data.stats.lessonCount, "lesson", "lessons")}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Clock className="size-3.5" />
                <span>{formatEstDuration(data.stats.estMinutes)}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <BookOpen className="size-3.5" />
                <span>{pluralize(data.stats.quizCount, "quiz", "quizzes")}</span>
              </div>
            </dl>
          </div>
          <div className="flex shrink-0 items-center gap-4">
            <TrainingProgressRing pct={pct} className="text-white [&_circle]:text-white/30 [&_span]:text-white" />
            <Button
              className="h-10 rounded-[10px] bg-white text-primary hover:bg-white/90"
              onClick={() => {
                if (!cont) return;
                if (cont.kind === "lesson") navigate(`/training/courses/${courseId}/lessons/${cont.lessonId}`);
                else if (cont.scope === "final") navigate(`/training/final/${cont.quizId}?course=${courseId}`);
                else navigate(`/training/quizzes/${cont.quizId}?course=${courseId}`);
              }}
            >
              <PlayCircle className="mr-2 size-4" />
              {!started ? "Start course" : cont ? `Continue: ${cont.title}` : "Review course"}
            </Button>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Modules</h2>
        {data.outline.map((mod, mi) => {
          const prog = moduleProgress(data, mod.id);
          const status = moduleStatus(data, mod.id);
          const est = mod.sections.reduce((n, s) => n + s.lessons.reduce((m, l) => m + (l.estMinutes || 5), 0), 0);
          const lessonCount = mod.sections.reduce((n, s) => n + s.lessons.length, 0);
          const qCount = moduleQuizCount(data, mod.id);
          const open = expanded[mod.id] ?? false;
          const target = mod.sections[0]?.lessons[0];
          const outcome = moduleLearningOutcome(mod.description);
          const moduleLocked = progressionLocked(data, data.moduleStates[mod.id]?.locked);
          const isFinalModule = Boolean(data.moduleStates[mod.id]?.isFinalAssessment);
          const finalQuizId = data.moduleStates[mod.id]?.quizId;
          const displayNum = mi + 1;
          return (
            <article key={mod.id} id={`training-module-${mod.id}`} className="rounded-xl border border-border bg-card scroll-mt-20">
              <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => toggleModule(mod.id)}
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-sm font-semibold text-primary">
                    {displayNum}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      {mod.title}
                      {mod.isPublished === false ? (
                        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-200">
                          Draft
                        </span>
                      ) : null}
                    </p>
                    {outcome && !open ? (
                      <p className="truncate text-[13px] text-muted-foreground" title={outcome}>
                        {outcome}
                      </p>
                    ) : (
                      <p className="text-[13px] text-muted-foreground">
                        {isFinalModule
                          ? `${lessonCount} lesson · ${est} min · 100-mark final exam`
                          : `${lessonCount} lessons · ${est} min · ${qCount} quizzes`}
                      </p>
                    )}
                  </div>
                </button>
                <div className="hidden min-w-[120px] flex-1 sm:block">
                  <div className="mb-1 flex justify-between text-[11px] text-muted-foreground">
                    <span>{prog.pct}%</span>
                  </div>
                  <div className="h-1 overflow-hidden rounded-full bg-muted">
                    <div className="h-full bg-primary" style={{ width: `${prog.pct}%` }} />
                  </div>
                </div>
                <StatusChip status={status} hint={moduleUnlockHint(data, mi, mod.id)} />
                <Button
                  size="sm"
                  variant={moduleLocked ? "outline" : "default"}
                  className={cn("h-9", moduleLocked && "pointer-events-auto cursor-not-allowed opacity-50")}
                  disabled={moduleLocked}
                  title={moduleLocked ? data.moduleStates[mod.id]?.lockHint || undefined : undefined}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (moduleLocked) return;
                    if (isFinalModule && finalQuizId) {
                      navigate(`/training/final/${finalQuizId}?course=${courseId}`);
                      return;
                    }
                    if (prog.done < prog.total && target && !progressionLocked(data, data.lessonStates[target.id]?.locked)) {
                      navigate(`/training/courses/${courseId}/lessons/${target.id}`);
                    } else if (cont?.kind === "lesson") navigate(`/training/courses/${courseId}/lessons/${cont.lessonId}`);
                  }}
                >
                  {isFinalModule ? "Start" : prog.done === 0 ? "Start" : "Continue"}
                </Button>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-label={open ? "Collapse module" : "Expand module"}
                  className="flex size-9 shrink-0 items-center justify-center rounded-lg text-lg text-muted-foreground hover:bg-muted/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => toggleModule(mod.id)}
                >
                  {open ? "▾" : "▸"}
                </button>
              </div>
              {open ? (
                <div className="border-t border-border">
                  {outcome ? (
                    <div className="flex gap-2 px-4 pb-1 pt-3 text-[15px] leading-6">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">What you&apos;ll learn</p>
                        <p className="[overflow-wrap:anywhere]">{outcome}</p>
                      </div>
                    </div>
                  ) : null}
                  <TrainingCourseHomeLessons courseId={courseId} mod={mod} data={data} />
                </div>
              ) : null}
            </article>
          );
        })}
      </section>

      {data.enrollment?.status === "completed" ? (
        <Button asChild variant="outline" className="mt-6 h-10">
          <Link to={`/training/courses/${courseId}/certificate`}>View certificate</Link>
        </Button>
      ) : null}
    </div>
  );
}

function StatusChip({ status, hint }: { status: string; hint: string | null }) {
  const label =
    status === "locked"
      ? "Locked"
      : status === "completed"
        ? "Done"
        : status === "in_progress"
          ? "In progress"
          : "Not started";
  return (
    <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-medium text-muted-foreground" title={hint || undefined}>
      {label}
    </span>
  );
}