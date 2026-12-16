import { useEffect, useState } from "react";
import { useNavigate, useParams, Link, useSearchParams } from "react-router-dom";
import { BookOpen, Check, ChevronDown, ChevronRight, Clock, GraduationCap, Layers, Lock, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTrainingPlayer } from "@/components/training/training-player-shell";
import { TrainingProgressRing } from "@/components/training/training-progress-ring";
import {
  courseCoverGradient,
  courseProgressPct,
  findContinueTarget,
  formatEstDuration,
  learningBullets,
  moduleProgress,
  moduleQuizCount,
  moduleStatus,
  moduleUnlockHint,
  quizForRef,
} from "@/lib/training-course-utils";
import { pluralize } from "@/lib/training-content-utils";
import { cn } from "@/lib/utils";
import { TrainingSkeleton } from "@/components/training/training-skeleton";

export function TrainingCoursePlayerPage() {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const { data, isLoading } = useTrainingPlayer(courseId);
  const [searchParams] = useSearchParams();
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    if (!courseId) return {};
    try {
      const raw = localStorage.getItem(`training-module-expanded:${courseId}`);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  const setModuleExpanded = (modId: string, open: boolean) => {
    setExpanded((e) => {
      const next = { ...e, [modId]: open };
      if (courseId) localStorage.setItem(`training-module-expanded:${courseId}`, JSON.stringify(next));
      return next;
    });
  };

  useEffect(() => {
    if (!data) return;
    const fromUrl = searchParams.get("module");
    if (!fromUrl) return;
    const modId = fromUrl;
    setModuleExpanded(modId, true);
    const t = window.setTimeout(() => {
      document.getElementById(`training-module-${modId}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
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
  const bullets = learningBullets(data);

  return (
    <div className="w-full px-10 pb-6 pt-2">
      <div className="mb-4 mt-2 flex h-10 items-center border-b border-border text-[13px] text-muted-foreground">
        <Link to="/training" className="hover:text-primary">
          My Training
        </Link>
        <span className="mx-2">/</span>
        <span className="truncate font-medium text-foreground">{data.course.title}</span>
      </div>

      <section className="mb-8 overflow-hidden rounded-2xl border border-border bg-card">
        <div className={cn("flex min-h-[180px] flex-col gap-4 bg-gradient-to-br p-6 text-white md:flex-row md:items-center", gradient)}>
          <div className="flex size-12 items-center justify-center rounded-xl bg-white/15">
            <GraduationCap className="size-7" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-[32px] font-semibold leading-10">{data.course.title}</h1>
            <p className="mt-1 line-clamp-2 text-sm text-white/90">{data.course.description || "Build skills at your own pace."}</p>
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
                else navigate(`/training/quizzes/${cont.quizId}?course=${courseId}`);
              }}
            >
              <PlayCircle className="mr-2 size-4" />
              {!started ? "Start course" : cont ? `Continue: ${cont.title}` : "Review course"}
            </Button>
          </div>
        </div>
      </section>

      {bullets.length > 0 ? (
        <section className="mb-8 w-full">
          <h2 className="mb-3 text-lg font-semibold">What you&apos;ll learn</h2>
          <ul className="grid gap-x-8 gap-y-2 md:grid-cols-2">
            {bullets.map((b) => (
              <li key={b} className="flex gap-2 text-[15px] leading-6">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                <span className="min-w-0 truncate" title={b}>
                  {b}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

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
          return (
            <article key={mod.id} id={`training-module-${mod.id}`} className="rounded-xl border border-border bg-card scroll-mt-20">
              <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                <button
                  type="button"
                  className="flex size-8 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-sm font-semibold text-primary"
                  onClick={() => setModuleExpanded(mod.id, !open)}
                >
                  {mi + 1}
                </button>
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setModuleExpanded(mod.id, !open)}>
                  <p className="font-semibold">{mod.title}</p>
                  <p className="text-[13px] text-muted-foreground">
                    {lessonCount} lessons · {est} min · {qCount} quizzes
                  </p>
                </button>
                <div className="hidden min-w-[120px] flex-1 sm:block">
                  <div className="mb-1 flex justify-between text-[11px] text-muted-foreground">
                    <span>{prog.pct}%</span>
                  </div>
                  <div className="h-1 overflow-hidden rounded-full bg-muted">
                    <div className="h-full bg-primary" style={{ width: `${prog.pct}%` }} />
                  </div>
                </div>
                <StatusChip status={status} hint={moduleUnlockHint(data, mi)} />
                <Button
                  size="sm"
                  variant={status === "locked" ? "outline" : "default"}
                  className="h-9"
                  disabled={status === "locked"}
                  onClick={() => {
                    if (prog.done < prog.total && target && !data.lessonStates[target.id]?.locked) {
                      navigate(`/training/courses/${courseId}/lessons/${target.id}`);
                    } else if (cont?.kind === "lesson") navigate(`/training/courses/${courseId}/lessons/${cont.lessonId}`);
                  }}
                >
                  {prog.done === 0 ? "Start" : "Continue"}
                </Button>
                <button type="button" className="p-1 text-muted-foreground" onClick={() => setModuleExpanded(mod.id, !open)}>
                  {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                </button>
              </div>
              {open ? (
                <div className="border-t border-border px-4 py-3">
                  {mod.sections.map((sec) => (
                    <div key={sec.id} className="mb-3 last:mb-0">
                      <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{sec.title}</p>
                      <ul className="space-y-0.5">
                        {sec.lessons.map((les) => {
                          const st = data.lessonStates[les.id];
                          return (
                            <li key={les.id}>
                              <button
                                type="button"
                                disabled={st?.locked}
                                title={st?.locked ? "Complete the previous lesson to unlock" : undefined}
                                className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-muted/50 disabled:opacity-50"
                                onClick={() => navigate(`/training/courses/${courseId}/lessons/${les.id}`)}
                              >
                                {st?.locked ? <Lock className="size-4" /> : st?.completed ? <Check className="size-4 text-emerald-600" /> : <span className="size-1.5 rounded-full bg-muted-foreground/50" />}
                                <span className="truncate">{les.title}</span>
                              </button>
                            </li>
                          );
                        })}
                        {(() => {
                          const q = quizForRef(data, "section", sec.id);
                          if (!q) return null;
                          return (
                            <li>
                              <button
                                type="button"
                                className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-muted/50"
                                onClick={() => navigate(`/training/quizzes/${q.id}?course=${courseId}`)}
                              >
                                <BookOpen className="size-4" />
                                {q.title || "Section quiz"}
                              </button>
                            </li>
                          );
                        })()}
                      </ul>
                    </div>
                  ))}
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
