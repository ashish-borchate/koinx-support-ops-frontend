import { useEffect, useRef } from "react";
import { CheckCircle2, ChevronDown, ChevronRight, Circle, ClipboardList, Lock, Pin, X } from "lucide-react";
import { Link } from "react-router-dom";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import type { TrainingPlayerResponse } from "@/lib/training-player-types";
import {
  courseProgressPct,
  courseQuizPassStats,
  moduleProgress,
  moduleQuizShortLabel,
  progressionLocked,
  quizForRef,
  sectionProgress,
} from "@/lib/training-course-utils";
import { TrainingProgressBar } from "@/components/training/training-progress-bar";
import { Button } from "@/components/ui/button";
import {
  lessonHref,
  quizHref,
  useTrainingOutlineNav,
} from "@/components/training/training-outline-nav-state";

const PIN_KEY = (courseId: string) => `training-outline-pinned:${courseId}`;

export function readOutlinePinned(courseId: string) {
  try {
    return localStorage.getItem(PIN_KEY(courseId)) === "1";
  } catch {
    return false;
  }
}

export function writeOutlinePinned(courseId: string, pinned: boolean) {
  try {
    localStorage.setItem(PIN_KEY(courseId), pinned ? "1" : "0");
  } catch {
    /* ignore */
  }
}

export function TrainingOutlineDrawer({
  open,
  onOpenChange,
  courseId,
  data,
  pinned,
  onPinnedChange,
  asPanel = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courseId: string;
  data: TrainingPlayerResponse;
  pinned: boolean;
  onPinnedChange: (pinned: boolean) => void;
  asPanel?: boolean;
}) {
  const nav = useTrainingOutlineNav(courseId, data);
  const activeLessonRef = useRef<HTMLDivElement | null>(null);
  const pct = Math.max(data.enrollment?.progressPct ?? 0, courseProgressPct(data));
  const lessonDone = data.outline.reduce((n, m) => n + moduleProgress(data, m.id).done, 0);
  const quizStats = courseQuizPassStats(data);

  useEffect(() => {
    if (!open && !asPanel) return;
    const t = window.setTimeout(() => {
      activeLessonRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 80);
    return () => window.clearTimeout(t);
  }, [open, asPanel, nav.activePlacement.lessonId, nav.activePlacement.quizId]);

  const body = (
    <div className={cn("flex h-full flex-col bg-background", asPanel ? "w-[400px] border-r border-border" : "w-[400px]")}>
      <div className="flex items-start gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold leading-snug">{data.course.title}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="whitespace-nowrap text-[12px] text-muted-foreground">Progress {Math.round(pct)}%</span>
            <TrainingProgressBar pct={pct} />
          </div>
          <p className="mt-2 whitespace-nowrap text-[12px] text-muted-foreground">
            {lessonDone} of {data.stats.lessonCount} lessons · {quizStats.passed} of {quizStats.total} quizzes passed
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 w-8 shrink-0 px-0"
          title={pinned ? "Unpin outline" : "Pin outline"}
          onClick={() => {
            const next = !pinned;
            onPinnedChange(next);
            writeOutlinePinned(courseId, next);
            if (next) onOpenChange(false);
          }}
        >
          <Pin className={cn("size-4", pinned && "fill-current text-primary")} />
        </Button>
        {!asPanel ? (
          <Button type="button" variant="ghost" size="sm" className="h-8 w-8 shrink-0 px-0" onClick={() => onOpenChange(false)} aria-label="Close outline">
            <X className="size-4" />
          </Button>
        ) : null}
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto p-3">
        {data.outline.map((mod, mi) => {
          const ms = data.moduleStates[mod.id];
          const modLocked = progressionLocked(data, ms?.locked);
          const isCurrentModule = nav.activePlacement.moduleId === mod.id;
          const modOpen = isCurrentModule || Boolean(nav.openModules[mod.id]);
          const mprog = moduleProgress(data, mod.id);
          return (
            <article key={mod.id} className="mb-3 rounded-xl border border-border bg-card">
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-t-xl px-3 py-2.5 text-left hover:bg-muted/40 focus:outline-none"
                onClick={() => nav.setOpenModules((m) => ({ ...m, [mod.id]: !modOpen }))}
              >
                {modOpen ? <ChevronDown className="size-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
                <span className="min-w-0 flex-1 truncate text-sm font-semibold" title={mod.title}>
                  {mod.title}
                </span>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {mprog.done}/{mprog.total}
                </span>
              </button>
              {modOpen ? (
                <div className="space-y-2 border-t border-border px-2 pb-2 pt-1">
                  {mod.sections.map((sec) => {
                    const secProg = sectionProgress(data, sec);
                    const secLocked = progressionLocked(data, data.sectionStates[sec.id]?.locked);
                    return (
                      <div key={sec.id} className="rounded-lg bg-muted/20 px-2 py-1.5">
                        <p className="mb-1 flex items-center justify-between text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                          <span className="min-w-0 truncate">{sec.title}</span>
                          <span className="shrink-0 tabular-nums">
                            {secProg.done}/{secProg.total}
                          </span>
                        </p>
                        <ul className="space-y-0.5">
                          {sec.lessons.map((les) => {
                            const ls = data.lessonStates[les.id];
                            const locked =
                              secLocked || modLocked || progressionLocked(data, ls?.locked);
                            const current = nav.isLessonActive(les.id);
                            const row = (
                              <div
                                ref={current ? activeLessonRef : undefined}
                                className={cn(
                                  "flex h-10 items-center gap-2 rounded-md border-l-[3px] px-2",
                                  current ? "border-l-sky-500 bg-sky-500/10" : "border-l-transparent",
                                  locked ? "opacity-70" : "hover:bg-background/80",
                                )}
                              >
                                <LessonStatusIcon completed={Boolean(ls?.completed)} current={current} locked={locked} />
                                <span className="min-w-0 flex-1 truncate text-[13px]" title={les.title}>
                                  {les.title}
                                </span>
                                <span className="shrink-0 rounded border border-border px-1.5 py-0 text-[10px] font-medium uppercase text-muted-foreground">
                                  Lesson
                                </span>
                              </div>
                            );
                            return (
                              <li key={les.id}>
                                {locked ? (
                                  row
                                ) : (
                                  <Link
                                    to={lessonHref(courseId, les.id)}
                                    className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
                                    onClick={() => !asPanel && onOpenChange(false)}
                                  >
                                    {row}
                                  </Link>
                                )}
                              </li>
                            );
                          })}
                          {(() => {
                            const sq = quizForRef(data, "section", sec.id);
                            if (!sq) return null;
                            const passed = data.sectionStates[sec.id]?.quizPassed;
                            const current = nav.isQuizActive(sq.id);
                            const score = data.quizAttempts[sq.id]?.score;
                            return (
                              <li>
                                <Link
                                  to={quizHref(courseId, sq.id)}
                                  className={cn(
                                    "flex h-10 items-center gap-2 rounded-md px-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                    current && "bg-sky-500/10",
                                  )}
                                  onClick={() => !asPanel && onOpenChange(false)}
                                >
                                  <ClipboardList className="size-4 shrink-0 text-muted-foreground" />
                                  <span className="min-w-0 flex-1 truncate text-[13px]">{sq.title || "Section quiz"}</span>
                                  <span className="shrink-0 rounded border border-border px-1.5 py-0 text-[10px] font-medium uppercase text-muted-foreground">
                                    Quiz{score != null ? ` · ${score}%` : passed ? " · ✓" : ""}
                                  </span>
                                </Link>
                              </li>
                            );
                          })()}
                        </ul>
                      </div>
                    );
                  })}
                  {(() => {
                    const mq = quizForRef(data, "module", mod.id);
                    if (!mq) return null;
                    return (
                      <Link
                        to={quizHref(courseId, mq.id)}
                        className="mx-1 flex h-10 items-center gap-2 rounded-md border border-dashed border-border px-2 text-[13px] hover:bg-muted/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={() => !asPanel && onOpenChange(false)}
                      >
                        <ClipboardList className="size-4 shrink-0" />
                        <span className="min-w-0 flex-1 truncate">{moduleQuizShortLabel(mi + 1)}</span>
                        <span className="text-[10px] uppercase text-muted-foreground">Quiz</span>
                      </Link>
                    );
                  })()}
                </div>
              ) : null}
            </article>
          );
        })}
      </nav>
    </div>
  );

  if (asPanel) return body;

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex">
      <button type="button" className="flex-1 bg-black/40" aria-label="Close outline" onClick={() => onOpenChange(false)} />
      <div className="h-full shadow-xl">{body}</div>
    </div>,
    document.body,
  );
}

function LessonStatusIcon({ completed, current, locked }: { completed: boolean; current: boolean; locked: boolean }) {
  if (locked) return <Lock className="size-4 shrink-0 text-muted-foreground" />;
  if (completed) return <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />;
  if (current) return <Circle className="size-3 shrink-0 fill-sky-500 text-sky-500" />;
  return <Circle className="size-3 shrink-0 text-muted-foreground/50" />;
}