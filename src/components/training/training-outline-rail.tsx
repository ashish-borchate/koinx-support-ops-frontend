import { CheckCircle2, Circle, ClipboardList, Lock, PanelLeftClose, PanelLeftOpen, Pin, PinOff } from "lucide-react";
import { useTrainingHubSidebar } from "@/components/training/training-hub-sidebar-context";
import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import type { TrainingPlayerResponse } from "@/lib/training-player-types";
import { quizForRef } from "@/lib/training-course-utils";
import { Button } from "@/components/ui/button";

export function TrainingOutlineRail({
  courseId,
  data,
  collapsed,
  onToggleCollapse,
  className,
}: {
  courseId: string;
  data: TrainingPlayerResponse;
  collapsed: boolean;
  onToggleCollapse: () => void;
  className?: string;
}) {
  const location = useLocation();
  const pct = data.enrollment?.progressPct ?? 0;
  const hubSidebar = useTrainingHubSidebar();

  if (collapsed) {
    return (
      <div className={cn("flex shrink-0 flex-col border-r border-border bg-muted/15 p-2", className)}>
        <Button type="button" variant="ghost" size="sm" className="h-9 w-9 px-0" onClick={onToggleCollapse} aria-label="Expand outline">
          <PanelLeftOpen className="size-4" />
        </Button>
      </div>
    );
  }

  return (
    <aside className={cn("flex w-[260px] shrink-0 flex-col border-r border-border bg-muted/15", className)}>
      <div className="border-b border-border px-3 py-3">
        <div className="mb-2 flex items-center justify-between gap-1">
          <Link to={`/training/courses/${courseId}/play`} className="line-clamp-1 text-[13px] font-semibold text-primary hover:underline" title={data.course.title}>
            {data.course.title}
          </Link>
          <div className="flex shrink-0 items-center gap-0.5">
            {hubSidebar ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 w-7 px-0"
                aria-label={hubSidebar.pinned ? "Unpin Hub sidebar" : "Pin Hub sidebar"}
                title={hubSidebar.pinned ? "Unpin Hub sidebar" : "Pin Hub sidebar (or press [)"}
                onClick={() => hubSidebar.togglePinned()}
              >
                {hubSidebar.pinned ? <Pin className="size-3.5" /> : <PinOff className="size-3.5" />}
              </Button>
            ) : null}
            <Button type="button" variant="ghost" size="sm" className="h-7 w-7 px-0" onClick={onToggleCollapse} aria-label="Collapse outline">
              <PanelLeftClose className="size-3.5" />
            </Button>
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[13px] text-muted-foreground">
            <span>Course progress</span>
            <span className="font-semibold tabular-nums text-foreground">{pct}%</span>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary transition-all duration-300" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-2 py-2 text-sm">
        {data.outline.map((mod, mi) => {
          const ms = data.moduleStates[mod.id];
          const modLocked = Boolean(ms?.locked);
          return (
            <div key={mod.id} className="mb-6">
              <div className="relative flex gap-3 pb-1">
                <ModuleStepDot
                  locked={modLocked}
                  done={!modLocked && moduleDone(data, mod.id) && ms?.quizPassed !== false}
                  current={!modLocked && moduleHasCurrent(data, mod.id, location.pathname)}
                  index={mi + 1}
                />
                <p className={cn("flex-1 py-0.5 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground", modLocked && "opacity-60")}>
                  {mod.title}
                </p>
              </div>
              {mod.sections.map((sec) => {
                const ss = data.sectionStates[sec.id];
                return (
                  <div key={sec.id} className="ml-4 border-l border-border pl-3">
                    <p className="py-0.5 text-[12px] font-medium uppercase tracking-wide text-muted-foreground">{sec.title}</p>
                    <ul className="space-y-0.5">
                      {sec.lessons.map((les) => {
                        const st = data.lessonStates[les.id];
                        const href = `/training/courses/${courseId}/lessons/${les.id}`;
                        const active = location.pathname === href;
                        return (
                          <li key={les.id}>
                            <Link
                              to={st?.locked ? "#" : href}
                              onClick={(e) => st?.locked && e.preventDefault()}
                              className={cn(
                                "flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[14px] leading-5 transition-colors duration-150",
                                active && "bg-primary/10 font-medium text-primary",
                                !active && !st?.locked && "hover:bg-muted/60",
                                st?.locked && "opacity-50",
                              )}
                            >
                              <LessonStatusIcon completed={st?.completed} locked={st?.locked} active={active} />
                              <span className="min-w-0 flex-1 truncate" title={les.title}>
                                {les.title}
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                      {(() => {
                        const q = quizForRef(data, "section", sec.id);
                        if (!q) return null;
                        const att = data.quizAttempts[q.id];
                        const locked = Boolean(ss?.locked) || (!ss?.lessonsComplete && !att?.passed);
                        return (
                          <QuizRow
                            courseId={courseId}
                            quizId={q.id}
                            label={q.title || "Section quiz"}
                            locked={locked}
                            score={att?.score}
                            active={location.pathname === `/training/quizzes/${q.id}`}
                          />
                        );
                      })()}
                    </ul>
                  </div>
                );
              })}
              {(() => {
                const q = quizForRef(data, "module", mod.id);
                if (!q?.gated) return null;
                const att = data.quizAttempts[q.id];
                const locked = modLocked || (!ms?.quizPassed && !att?.passed);
                return (
                  <QuizRow
                    courseId={courseId}
                    quizId={q.id}
                    label={q.title || "Module quiz"}
                    locked={locked}
                    score={att?.score}
                    active={location.pathname === `/training/quizzes/${q.id}`}
                    className="ml-4 mt-2"
                  />
                );
              })()}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}

function ModuleStepDot({
  index,
  locked,
  done,
  current,
}: {
  index: number;
  locked?: boolean;
  done?: boolean;
  current?: boolean;
}) {
  return (
    <span
      className={cn(
        "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold",
        locked && "border-muted bg-muted text-muted-foreground",
        !locked && done && "border-emerald-600 bg-emerald-600 text-white",
        !locked && current && !done && "border-primary bg-background text-primary ring-2 ring-primary/20",
        !locked && !done && !current && "border-border bg-background text-muted-foreground",
      )}
    >
      {locked ? <Lock className="size-3.5" /> : done ? <CheckCircle2 className="size-4" /> : index}
    </span>
  );
}

function LessonStatusIcon({ completed, locked, active }: { completed?: boolean; locked?: boolean; active?: boolean }) {
  if (locked) return <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" />;
  if (completed) return <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />;
  if (active) return <Circle className="mt-0.5 size-3.5 shrink-0 fill-primary text-primary" />;
  return <Circle className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/50" />;
}

function QuizRow({
  courseId,
  quizId,
  label,
  locked,
  score,
  active,
  className,
}: {
  courseId: string;
  quizId: string;
  label: string;
  locked?: boolean;
  score?: number;
  active?: boolean;
  className?: string;
}) {
  const href = `/training/quizzes/${quizId}?course=${courseId}`;
  return (
    <Link
      to={locked ? "#" : href}
      onClick={(e) => locked && e.preventDefault()}
      className={cn(
        "flex h-8 items-center gap-2 rounded-md px-2 text-[14px] leading-5",
        active && "bg-primary/10 text-primary",
        !locked && !active && "hover:bg-muted/60",
        locked && "opacity-50",
        className,
      )}
    >
      <ClipboardList className="size-4 shrink-0" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {score != null ? <span className="shrink-0 text-xs font-semibold tabular-nums">{score}%</span> : null}
    </Link>
  );
}

function moduleDone(data: TrainingPlayerResponse, moduleId: string) {
  const mod = data.outline.find((m) => m.id === moduleId);
  if (!mod) return false;
  return mod.sections.every((s) => s.lessons.every((l) => data.lessonStates[l.id]?.completed));
}

function moduleHasCurrent(data: TrainingPlayerResponse, moduleId: string, pathname: string) {
  const mod = data.outline.find((m) => m.id === moduleId);
  if (!mod) return false;
  for (const sec of mod.sections) {
    for (const les of sec.lessons) {
      if (pathname.includes(les.id)) return true;
    }
    const q = quizForRef(data, "section", sec.id);
    if (q && pathname.includes(q.id)) return true;
  }
  const mq = quizForRef(data, "module", moduleId);
  if (mq && pathname.includes(mq.id)) return true;
  return false;
}