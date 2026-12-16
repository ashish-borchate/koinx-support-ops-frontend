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
  const doneLessons = data.outline.reduce((n, m) => n + moduleProgress(data, m.id).done, 0);
  const totalLessons = data.stats.lessonCount;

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
    <aside
      className={cn(
        "sticky top-0 flex w-[280px] shrink-0 flex-col overflow-hidden border-r border-border bg-muted/15 self-start",
        className,
      )}
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-3">
        <Link to="/training" className="text-sm text-muted-foreground hover:text-primary">
          ← All courses
        </Link>
        <Button type="button" variant="ghost" size="sm" className="h-8 w-8 shrink-0 px-0" onClick={onToggleCollapse} aria-label="Collapse outline">
          <PanelLeftClose className="size-4" />
        </Button>
      </div>
      <div className="border-b border-border px-3 py-2">
        <p className="line-clamp-1 text-[15px] font-semibold leading-5" title={data.course.title}>
          {data.course.title}
        </p>
        <div className="mt-1.5 flex items-center gap-2 text-[12px] text-muted-foreground">
          <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
          </div>
          <span className="shrink-0 whitespace-nowrap tabular-nums text-foreground">
            {pct}% · {doneLessons}/{totalLessons}
          </span>
        </div>
      </div>
      <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-2 text-sm">
        {data.outline.map((mod, mi) => {
          const ms = data.moduleStates[mod.id];
          const modLocked = Boolean(ms?.locked);
          const modOpen = Boolean(openModules[mod.id]);
          const prog = moduleProgress(data, mod.id);
          return (
            <div key={mod.id} className="mb-2">
              <button
                type="button"
                className="flex h-11 w-full items-center gap-2 rounded-md px-2 text-left hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => setOpenModules((m) => ({ ...m, [mod.id]: !modOpen }))}
              >
                {modOpen ? <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
                <ModuleStepDot locked={modLocked} index={mi + 1} size="lg" />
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
                          className="flex h-8 w-full items-center gap-1 rounded-md px-2 text-left uppercase hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          onClick={() => setOpenSections((s) => ({ ...s, [sec.id]: !secOpen }))}
                        >
                          {secOpen ? <ChevronDown className="size-3 shrink-0 text-muted-foreground" /> : <ChevronRight className="size-3 shrink-0 text-muted-foreground" />}
                          <p className="line-clamp-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{sec.title}</p>
                        </button>
                        {secOpen ? (
                          <ul className="relative flex flex-col gap-1 pb-1 pl-7 before:absolute before:bottom-1 before:left-5 before:top-1 before:w-px before:bg-border/80">
                            {sec.lessons.map((les) => {
                              const st = data.lessonStates[les.id];
                              const href = `/training/courses/${courseId}/lessons/${les.id}`;
                              const active = location.pathname === href;
                              const rowClass = cn(
                                "flex min-h-9 w-full items-start gap-2 rounded-md py-2 pl-2 pr-2 text-left text-[14px] leading-5 transition-colors",
                                active && "border-l-[3px] border-l-primary bg-sky-500/10 font-medium text-primary",
                                !active && !st?.locked && "hover:bg-muted/60",
                                st?.locked && "cursor-default text-muted-foreground opacity-50",
                              );
                              const inner = (
                                <>
                                  <LessonStatusIcon completed={st?.completed} locked={st?.locked} active={active} />
                                  <span className="line-clamp-2 min-w-0 flex-1 text-[14px] leading-5">
                                    {les.title}
                                    {st?.contentUpdated ? (
                                      <span className="ml-1.5 inline-block size-1.5 shrink-0 rounded-full bg-amber-500 align-middle" title="Lesson updated — review again" />
                                    ) : null}
                                  </span>
                                </>
                              );
                              return (
                                <li key={les.id}>
                                  {st?.locked ? (
                                    <span
                                      className={rowClass}
                                      title="Complete previous lesson"
                                    >
                                      {inner}
                                    </span>
                                  ) : (
                                    <Link
                                      to={href}
                                      className={rowClass}
                                      title={les.title}
                                    >
                                      {inner}
                                    </Link>
                                  )}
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
                    const mqInner = (
                      <>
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
                      </>
                    );
                    return (
                      <div className="mt-2">
                        {locked ? (
                          <div
                            title="Complete module lessons first"
                            className="flex h-8 w-full items-center gap-1 rounded-md px-2 text-left uppercase opacity-50"
                          >
                            {mqInner}
                          </div>
                        ) : (
                          <Link
                            to={href}
                            title={label}
                            className={cn(
                              "flex h-8 w-full items-center gap-1 rounded-md px-2 text-left uppercase hover:bg-muted/40",
                              active && "bg-sky-500/10 text-primary",
                            )}
                          >
                            {mqInner}
                          </Link>
                        )}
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

function ModuleStepDot({ index, locked, size }: { index: number; locked?: boolean; size?: "lg" }) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full border font-semibold",
        size === "lg" ? "size-6 text-[11px]" : "size-6 text-[11px]",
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
  const body = (
    <>
      <ClipboardList className="mt-0.5 size-4 shrink-0 text-violet-600 opacity-90" />
      <span className="line-clamp-2 min-w-0 flex-1">
        {label}
        {retakeAvailable ? <span className="ml-1 text-[10px] font-semibold uppercase text-amber-700">Retake</span> : null}
      </span>
      <QuizStatusDot passed={passed} attempted={score != null} score={score} />
    </>
  );
  const rowClass = cn(
    "flex min-h-9 items-start gap-2 rounded-md px-2 py-2 text-[14px] leading-5",
    active && "border-l-[3px] border-l-primary bg-sky-500/10 text-primary",
    !locked && !active && "hover:bg-muted/60",
    locked && "cursor-default opacity-50",
    className,
  );
  if (locked) {
    return (
      <li>
        <span className={rowClass} title="Complete all lessons in this section first">
          {body}
        </span>
      </li>
    );
  }
  return (
    <li>
      <Link to={href} title={label} className={rowClass}>
        {body}
      </Link>
    </li>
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