import { useNavigate, useParams, Link } from "react-router-dom";
import { BookOpen, Clock, GraduationCap, Layers, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTrainingPlayer } from "@/components/training/training-player-shell";
import { TrainingProgressRing } from "@/components/training/training-progress-ring";
import {
  courseCoverGradient,
  findContinueTarget,
  formatEstDuration,
  learningBullets,
  moduleProgress,
  moduleStatus,
  moduleUnlockHint,
} from "@/lib/training-course-utils";
import { cn } from "@/lib/utils";
import { TrainingSkeleton } from "@/components/training/training-skeleton";

export function TrainingCoursePlayerPage() {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const { data, isLoading } = useTrainingPlayer(courseId);

  if (isLoading || !data || !courseId) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 p-8">
        <TrainingSkeleton className="h-48 w-full" />
        <TrainingSkeleton className="h-32 w-full" />
      </div>
    );
  }

  const pct = data.enrollment?.progressPct ?? 0;
  const cont = findContinueTarget(data);
  const started = pct > 0 || data.enrollment?.status === "in_progress" || data.enrollment?.status === "completed";
  const gradient = courseCoverGradient(data.course.id);
  const bullets = learningBullets(data);

  return (
    <div className="mx-auto max-w-5xl space-y-10 p-8">
      <Link to="/training" className="text-[13px] font-semibold text-primary hover:underline">
        ← My Training
      </Link>

      <section className="overflow-hidden rounded-2xl border border-border bg-card transition-shadow duration-150 hover:shadow-[0_4px_16px_rgba(18,24,38,.06)]">
        <div className={cn("relative flex flex-col gap-6 bg-gradient-to-br p-6 text-white md:flex-row md:items-center md:p-8", gradient)}>
          <div className="flex size-14 items-center justify-center rounded-2xl bg-white/15 backdrop-blur">
            <GraduationCap className="size-8" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-[32px] font-semibold leading-10">{data.course.title}</h1>
            <p className="mt-2 line-clamp-2 text-base text-white/90">{data.course.description || "Build skills at your own pace."}</p>
            <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-white/85">
              <div className="flex items-center gap-1.5">
                <Layers className="size-4" />
                <span>
                  {data.stats.moduleCount} modules · {data.stats.lessonCount} lessons
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Clock className="size-4" />
                <span>{formatEstDuration(data.stats.estMinutes)}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <BookOpen className="size-4" />
                <span>{data.stats.quizCount} quizzes</span>
              </div>
            </dl>
          </div>
          <div className="flex shrink-0 flex-col items-center gap-3">
            <TrainingProgressRing pct={pct} className="text-white [&_circle]:text-white/30 [&_span]:text-white" />
            <Button
              size="lg"
              className="h-11 rounded-[10px] bg-white text-primary hover:bg-white/90"
              onClick={() => {
                if (!cont) return;
                if (cont.kind === "lesson") navigate(`/training/courses/${courseId}/lessons/${cont.lessonId}`);
                else navigate(`/training/quizzes/${cont.quizId}?course=${courseId}`);
              }}
            >
              <PlayCircle className="mr-2 size-5" />
              {!started ? "Start course" : cont ? `Continue: ${cont.title}` : "Review course"}
            </Button>
          </div>
        </div>
      </section>

      {bullets.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">What you&apos;ll learn</h2>
          <ul className="grid gap-2 md:grid-cols-2">
            {bullets.map((b) => (
              <li key={b} className="flex gap-2 text-[17px] leading-7 text-foreground">
                <span className="text-primary">•</span>
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Modules</h2>
        <div className="space-y-4">
          {data.outline.map((mod, mi) => {
            const prog = moduleProgress(data, mod.id);
            const status = moduleStatus(data, mod.id);
            const est = mod.sections.reduce((n, s) => n + s.lessons.reduce((m, l) => m + (l.estMinutes || 5), 0), 0);
            const lessonCount = mod.sections.reduce((n, s) => n + s.lessons.length, 0);
            return (
              <article
                key={mod.id}
                className="rounded-2xl border border-border bg-card p-6 transition-shadow duration-150 hover:shadow-[0_4px_16px_rgba(18,24,38,.06)]"
              >
                <div className="flex flex-wrap items-start gap-4">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                    {mi + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-lg font-semibold">{mod.title}</h3>
                    <p className="mt-1 text-[13px] text-muted-foreground">
                      {lessonCount} lessons · {est} min
                    </p>
                    <ModuleStatusLabel status={status} hint={moduleUnlockHint(data, mi)} />
                    <div className="mt-3 h-1 overflow-hidden rounded-full bg-muted">
                      <div className="h-full bg-primary transition-all" style={{ width: `${prog.pct}%` }} />
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {data.enrollment?.status === "completed" ? (
        <Button asChild variant="outline" className="h-11 rounded-[10px]">
          <Link to={`/training/courses/${courseId}/certificate`}>View certificate</Link>
        </Button>
      ) : null}
    </div>
  );
}

function ModuleStatusLabel({ status, hint }: { status: string; hint: string | null }) {
  const labels: Record<string, string> = {
    locked: hint || "Locked",
    not_started: "Not started",
    in_progress: "In progress",
    completed: "Completed",
  };
  const colors: Record<string, string> = {
    locked: "text-muted-foreground",
    not_started: "text-muted-foreground",
    in_progress: "text-primary",
    completed: "text-emerald-600",
  };
  return <p className={cn("mt-2 text-sm font-medium", colors[status] || colors.not_started)}>{labels[status] || status}</p>;
}