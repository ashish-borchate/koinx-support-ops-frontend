import { CheckCircle2, ChevronDown, ChevronRight, Circle, ClipboardList, Lock, PanelLeftClose } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import type { TrainingPlayerResponse } from "@/lib/training-player-types";
import { courseProgressPct, moduleProgress, moduleQuizShortLabel, quizForRef } from "@/lib/training-course-utils";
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
  const pct = Math.max(data.enrollment?.progressPct ?? 0, courseProgressPct(data));

  const activePlacement = useMemo(() => {
    for (const mod of data.outline) {
      for (const sec of mod.sections) {
        for (const les of sec.lessons) {
          const href = `/training/courses/${courseId}/lessons/${les.id}`;
          if (location.pathname === href) return { moduleId: mod.id, sectionId: sec.id };
        }
        const q = quizForRef(data, "section", sec.id);
        if (q && location.pathname === `/training/quizzes/${q.id}`) {
          return { moduleId: mod.id, sectionId: sec.id };
        }
      }
      const mq = quizForRef(data, "module", mod.id);
      if (mq && location.pathname === `/training/quizzes/${mq.id}`) {
        return { moduleId: mod.id, sectionId: mod.sections[0]?.id };
      }
    }
    if (location.pathname.includes("/play")) {
      return { moduleId: data.outline[0]?.id, sectionId: data.outline[0]?.sections[0]?.id };
    }
    return { moduleId: data.outline[0]?.id, sectionId: data.outline[0]?.sections[0]?.id };
  }, [courseId, data, location.pathname]);

  const [openModules, setOpenModules] = useState<Record<string, boolean>>({});
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const mid = activePlacement.moduleId;
    const sid = activePlacement.sectionId;
    if (!mid) return;
    setOpenModules((m) => ({ ...m, [mid]: true }));
    if (sid) setOpenSections((s) => ({ ...s, [sid]: true }));
  }, [activePlacement.moduleId, activePlacement.sectionId]);

  if (collapsed) return null;

  return (
    <aside className={cn("flex w-[260px] shrink-0 flex-col overflow-hidden border-r border-border bg-muted/15", className)}>
      <div className="border-b border-border px-3 py-3">
        <div className="mb-2 flex items-center justify-between gap-1">
          <Link to={`/training/courses/${courseId}/play`} className="line-clamp-1 text-[13px] font-semibold text-primary hover:underline" title={data.course.title}>
            {data.course.title}
          </Link>
          <Button type="button" variant="ghost" size="sm" className="h-7 w-7 shrink-0 px-0" onClick={onToggleCollapse} aria-label="Collapse outline">
            <PanelLeftClose className="size-3.5" />
          </Button>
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
          const modOpen = Boolean(openModules[mod.id]);
          const prog = moduleProgress(data, mod.id);
          return (
            <div key={mod.id} className="mb-2">
              <button
                type="button"
                className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted/50"
                onClick={() => setOpenModules((m) => ({ ...m, [mod.id]: !modOpen }))}
              >
                {modOpen ? <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
                <ModuleStepDot locked={modLocked} index={mi + 1} />
                <p className={cn("line-clamp-2 min-w-0 flex-1 text-[14px] font-semibold leading-5", modLocked && "text-muted-foreground")}>{mod.title}</p>
                <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                  {prog.done}/{prog.total}
                </span>
              </button>
              {modOpen ? (
                <div className="ml-3 border-l border-border/60 pl-2">
                  {mod.sections.map((sec) => {
                    const ss = data.sectionStates[sec.id];
                    const secOpen = Boolean(openSections[sec.id]);
                    return (
                      <div key={sec.id} className="mt-2">
                        <button
                          type="button"
                          className="flex w-full items-center gap-1 rounded-md px-2 py-1 text-left hover:bg-muted/40"
                          onClick={() => setOpenSections((s) => ({ ...s, [sec.id]: !secOpen }))}
                        >
                          {secOpen ? <ChevronDown className="size-3 shrink-0 text-muted-foreground" /> : <ChevronRight className="size-3 shrink-0 text-muted-foreground" />}
                          <p className="line-clamp-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{sec.title}</p>
                        </button>
                        {secOpen ? (
                          <ul className="flex flex-col gap-0.5 pb-1 pl-1">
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
                                      "flex min-h-8 w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-[14px] leading-5 transition-colors duration-150",
                                      active && "bg-primary/10 font-medium text-primary",
                                      !active && !st?.locked && "hover:bg-muted/60",
                                      st?.locked && "text-muted-foreground opacity-80",
                                    )}
                                    title={st?.locked ? "Complete the previous lesson or pass the section quiz to unlock" : les.title}
                                  >
                                    <LessonStatusIcon completed={st?.completed} locked={st?.locked} active={active} />
                                    <span className="line-clamp-2 min-w-0 flex-1 text-[14px] leading-5">
                                      {les.title}
                                      {st?.contentUpdated ? (
                                        <span className="ml-1.5 inline-block size-1.5 shrink-0 rounded-full bg-amber-500 align-middle" title="Lesson updated — review again" />
                                      ) : null}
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
                                  passed={att?.passed}
                                  retakeAvailable={att?.retakeAvailable}
                                  active={location.pathname === `/training/quizzes/${q.id}`}
                                />
                              );
                            })()}
                          </ul>
                        ) : null}
                      </div>
                    );
                  })}
                  {(() => {
                    const q = quizForRef(data, "module", mod.id);
                    if (!q?.gated) return null;
                    const att = data.quizAttempts[q.id];
                    const locked = modLocked || (!ms?.quizPassed && !att?.passed);
                    const href = `/training/quizzes/${q.id}?course=${courseId}`;
                    const active = location.pathname === `/training/quizzes/${q.id}`;
                    const label = moduleQuizShortLabel(mi + 1);
                    return (
                      <div className="mt-2">
                        <Link
                          to={locked ? "#" : href}
                          onClick={(e) => locked && e.preventDefault()}
                          title={locked ? "Complete module lessons first" : label}
                          className={cn(
                            "flex w-full items-center gap-1 rounded-md px-2 py-1 text-left hover:bg-muted/40",
                            active && "bg-primary/10",
                            locked && "pointer-events-none opacity-50",
                          )}
                        >
                          <ChevronRight className="size-3 shrink-0 text-muted-foreground" />
                          <p
                            className={cn(
                              "line-clamp-2 min-w-0 flex-1 text-[11px] font-medium uppercase tracking-wide",
                              active ? "text-primary" : "text-muted-foreground",
                            )}
                          >
                            {label}
                          </p>
                          <QuizStatusDot passed={att?.passed || ms?.quizPassed} attempted={att != null} score={att?.score} />
                        </Link>
                      </div>
                    );
                  })()}
                </div>
              ) : null}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}

function ModuleStepDot({ index, locked }: { index: number; locked?: boolean }) {
  return (
    <span
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold",
        locked ? "border-muted bg-muted text-muted-foreground" : "border-primary/30 bg-primary/10 text-primary",
      )}
    >
      {locked ? <Lock className="size-3" /> : index}
    </span>
  );
}

function LessonStatusIcon({ completed, locked, active }: { completed?: boolean; locked?: boolean; active?: boolean }) {
  if (locked) return <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" />;
  if (completed) return <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />;
  if (active) return <Circle className="mt-1 size-3.5 shrink-0 fill-primary text-primary" />;
  return <Circle className="mt-1 size-3.5 shrink-0 text-muted-foreground/45" />;
}

function QuizRow({
  courseId,
  quizId,
  label,
  locked,
  score,
  passed,
  active,
  className,
  retakeAvailable,
}: {
  courseId: string;
  quizId: string;
  label: string;
  locked?: boolean;
  score?: number;
  passed?: boolean;
  active?: boolean;
  className?: string;
  retakeAvailable?: boolean;
}) {
  const href = `/training/quizzes/${quizId}?course=${courseId}`;
  return (
    <Link
      to={locked ? "#" : href}
      onClick={(e) => locked && e.preventDefault()}
      title={locked ? "Complete all lessons in this section first" : label}
      className={cn(
        "flex min-h-8 items-start gap-2 rounded-md px-2 py-1.5 text-[14px] leading-5",
        active && "bg-primary/10 text-primary",
        !locked && !active && "hover:bg-muted/60",
        locked && "opacity-50",
        className,
      )}
    >
      <ClipboardList className="mt-0.5 size-4 shrink-0 opacity-80" />
      <span className="line-clamp-2 min-w-0 flex-1">
        {label}
        {retakeAvailable ? <span className="ml-1 text-[10px] font-semibold uppercase text-amber-700">Retake</span> : null}
      </span>
      <QuizStatusDot passed={passed} attempted={score != null} score={score} />
    </Link>
  );
}

function QuizStatusDot({
  passed,
  attempted,
  score,
}: {
  passed?: boolean;
  attempted?: boolean;
  score?: number;
}) {
  if (!attempted && score == null) return null;
  const ok = passed || (score != null && score >= 80);
  return (
    <span
      className={cn("mt-1.5 size-2 shrink-0 rounded-full", ok ? "bg-emerald-500" : "bg-red-500")}
      title={ok ? "Passed" : "Not passed"}
      aria-hidden
    />
  );
}