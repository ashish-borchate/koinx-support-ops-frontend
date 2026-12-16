import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  ClipboardList,
  Lock,
} from "lucide-react";
import type { TrainingPlayerResponse } from "@/lib/training-player-types";
import { findContinueTarget, progressionLocked, quizForRef, sectionProgress } from "@/lib/training-course-utils";
import { cn } from "@/lib/utils";

export function TrainingCourseHomeLessons({
  courseId,
  mod,
  data,
}: {
  courseId: string;
  mod: TrainingPlayerResponse["outline"][0];
  data: TrainingPlayerResponse;
}) {
  const navigate = useNavigate();
  const continueTarget = findContinueTarget(data);

  return (
    <div className="space-y-3 px-4 py-4">
      {mod.sections.map((sec) => {
        const prog = sectionProgress(data, sec);
        return (
          <div key={sec.id} className="overflow-hidden rounded-2xl border border-border/80 bg-muted/10">
            <div className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-2.5">
              <h3 className="min-w-0 truncate text-sm font-semibold">{sec.title}</h3>
              <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                {prog.done}/{prog.total} done
              </span>
            </div>
            <ul className="divide-y divide-border/50">
              {sec.lessons.map((les) => {
                const st = data.lessonStates[les.id];
                const locked = progressionLocked(data, st?.locked);
                const current =
                  !locked && continueTarget?.kind === "lesson" && continueTarget.lessonId === les.id;
                const mins = les.estMinutes ?? 5;
                return (
                  <li key={les.id}>
                    <button
                      type="button"
                      disabled={locked}
                      title={locked ? "Complete previous lesson" : undefined}
                      onClick={() => navigate(`/training/courses/${courseId}/lessons/${les.id}`)}
                      className={cn(
                        "flex h-12 w-full items-center gap-3 px-4 text-left transition-colors",
                        !locked && "hover:bg-muted/40",
                        locked && "cursor-not-allowed opacity-50",
                      )}
                    >
                      <HomeLessonIcon completed={st?.completed} locked={locked} current={current} />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{les.title}</span>
                      <span className="hidden shrink-0 rounded-md bg-muted px-2 py-0.5 text-[10px] font-medium uppercase text-muted-foreground sm:inline">
                        Lesson
                      </span>
                      <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                        {mins} min
                      </span>
                      <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                    </button>
                  </li>
                );
              })}
              {(() => {
                const q = quizForRef(data, "section", sec.id);
                if (!q) return null;
                const att = data.quizAttempts[q.id];
                const ss = data.sectionStates[sec.id];
                const locked =
                  progressionLocked(data, ss?.locked) ||
                  (!data.progressionLocksOff && !ss?.lessonsComplete && !att?.passed);
                return (
                  <li>
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => navigate(`/training/quizzes/${q.id}?course=${courseId}`)}
                      className={cn(
                        "flex h-12 w-full items-center gap-3 px-4 text-left",
                        !locked && "hover:bg-muted/40",
                        locked && "cursor-not-allowed opacity-50",
                      )}
                    >
                      <ClipboardList className="size-5 shrink-0 text-violet-600" />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{q.title || "Section quiz"}</span>
                      <span className="shrink-0 rounded-md bg-violet-500/15 px-2 py-0.5 text-[10px] font-medium text-violet-800">
                        Quiz
                      </span>
                      {att?.score != null ? (
                        <span className="text-xs tabular-nums text-muted-foreground">{att.score}%</span>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                      <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                    </button>
                  </li>
                );
              })()}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function HomeLessonIcon({
  completed,
  locked,
  current,
}: {
  completed?: boolean;
  locked?: boolean;
  current?: boolean;
}) {
  if (locked) return <Lock className="size-5 shrink-0 text-muted-foreground" />;
  if (completed) return <CheckCircle2 className="size-5 shrink-0 text-emerald-600" />;
  if (current) return <Circle className="size-5 shrink-0 fill-primary text-primary" />;
  return <Circle className="size-5 shrink-0 text-muted-foreground/35" />;
}