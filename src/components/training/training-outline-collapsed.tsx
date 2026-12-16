import { Link, useLocation } from "react-router-dom";
import { Lock, PanelLeftOpen } from "lucide-react";
import type { TrainingPlayerResponse } from "@/lib/training-player-types";
import { quizForRef } from "@/lib/training-course-utils";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { lessonHref, quizHref } from "@/components/training/training-outline-nav-state";

export function TrainingOutlineCollapsed({
  courseId,
  data,
  onExpand,
}: {
  courseId: string;
  data: TrainingPlayerResponse;
  onExpand: () => void;
}) {
  const location = useLocation();
  const path = location.pathname;

  return (
    <aside className="sticky top-0 flex w-14 shrink-0 flex-col items-center border-r border-border bg-background py-2">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="mb-2 h-8 w-8 shrink-0 px-0"
        onClick={onExpand}
        aria-label="Expand outline"
      >
        <PanelLeftOpen className="size-4" />
      </Button>
      <div className="flex min-h-0 flex-1 flex-col items-center gap-4 overflow-y-auto px-1 pb-2">
        {data.outline.map((mod, mi) => {
          const ms = data.moduleStates[mod.id];
          const modLocked = Boolean(ms?.locked);
          const lessons = mod.sections.flatMap((s) => s.lessons);
          const moduleQuiz = quizForRef(data, "module", mod.id);
          const moduleActive = lessons.some((l) => path === lessonHref(courseId, l.id));
          const modQuizActive = Boolean(moduleQuiz?.gated && path === `/training/quizzes/${moduleQuiz.id}`);
          return (
            <div key={mod.id} className="flex flex-col items-center gap-1">
              <ModuleRailDot
                index={mi + 1}
                locked={modLocked}
                active={moduleActive || modQuizActive}
              />
              <LessonDotStack courseId={courseId} mod={mod} data={data} path={path} />
              {moduleQuiz?.gated ? (
                <RailQuizDot
                  courseId={courseId}
                  quizId={moduleQuiz.id}
                  path={path}
                  locked={modLocked}
                />
              ) : null}
            </div>
          );
        })}
      </div>
    </aside>
  );
}

function ModuleRailDot({ index, locked, active }: { index: number; locked: boolean; active: boolean }) {
  return (
    <span
      className={cn(
        "flex size-6 items-center justify-center rounded-full border text-[10px] font-semibold",
        locked && "border-muted bg-muted text-muted-foreground",
        !locked && active && "border-primary bg-primary text-primary-foreground",
        !locked && !active && "border-primary/30 bg-primary/10 text-primary",
      )}
    >
      {locked ? <Lock className="size-3" /> : index}
    </span>
  );
}

function LessonDotStack({
  courseId,
  mod,
  data,
  path,
}: {
  courseId: string;
  mod: TrainingPlayerResponse["outline"][0];
  data: TrainingPlayerResponse;
  path: string;
}) {
  const lessons = mod.sections.flatMap((s) => s.lessons);
  if (lessons.length > 10) return null;
  return (
    <div className="flex flex-col gap-1">
      {lessons.map((les) => {
        const st = data.lessonStates[les.id];
        const active = path === lessonHref(courseId, les.id);
        const dotClass = cn(
          "block size-1.5 rounded-full",
          active && "bg-primary ring-2 ring-primary/30",
          !active && st?.completed && "bg-emerald-500",
          !active && !st?.completed && !st?.locked && "bg-muted-foreground/35",
          st?.locked && "bg-muted-foreground/20",
        );
        if (st?.locked) {
          return <span key={les.id} className={dotClass} title="Locked" aria-label={les.title} />;
        }
        return (
          <Link
            key={les.id}
            to={lessonHref(courseId, les.id)}
            className={dotClass}
            title={les.title}
            aria-label={les.title}
          />
        );
      })}
      {mod.sections.map((sec) => {
        const q = quizForRef(data, "section", sec.id);
        if (!q) return null;
        const active = path === `/training/quizzes/${q.id}`;
        return (
          <Link
            key={q.id}
            to={quizHref(courseId, q.id)}
            className={cn("block size-1.5 rounded-sm", active ? "bg-violet-600" : "bg-violet-300/80")}
            title={q.title || "Quiz"}
            aria-label="Quiz"
          />
        );
      })}
    </div>
  );
}

function RailQuizDot({
  courseId,
  quizId,
  path,
  locked,
}: {
  courseId: string;
  quizId: string;
  path: string;
  locked: boolean;
}) {
  const active = path === `/training/quizzes/${quizId}`;
  if (locked) {
    return <span className="size-1.5 rounded-sm bg-muted-foreground/20" title="Locked quiz" />;
  }
  return (
    <Link
      to={quizHref(courseId, quizId)}
      className={cn("block size-2 rounded-sm", active ? "bg-violet-600" : "bg-violet-400/70")}
      title="Module quiz"
    />
  );
}