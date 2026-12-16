import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  ClipboardList,
  Lock,
  PanelLeftClose,
} from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import type { TrainingPlayerResponse } from "@/lib/training-player-types";
import {
  courseProgressPct,
  moduleProgress,
  moduleQuizShortLabel,
  quizForRef,
  sectionProgress,
} from "@/lib/training-course-utils";
import { Button } from "@/components/ui/button";
import {
  lessonHref,
  quizHref,
  useTrainingOutlineNav,
} from "@/components/training/training-outline-nav-state";

export function TrainingOutlineRail({
  courseId,
  data,
  onToggleCollapse,
  className,
}: {
  courseId: string;
  data: TrainingPlayerResponse;
  collapsed?: boolean;
  onToggleCollapse: () => void;
  className?: string;
}) {
  const pct = Math.max(data.enrollment?.progressPct ?? 0, courseProgressPct(data));
  const doneLessons = data.outline.reduce((n, m) => n + moduleProgress(data, m.id).done, 0);
  const totalLessons = data.stats.lessonCount;

  const nav = useTrainingOutlineNav(courseId, data);

  return (
    <aside
      className={cn(
        "sticky top-0 flex w-[280px] shrink-0 flex-col overflow-hidden border-r border-border bg-background self-start",
        className,
      )}
    >
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
        <Link to="/training" className="truncate text-sm text-muted-foreground hover:text-primary">
          ← All courses
        </Link>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 w-8 shrink-0 px-0"
          onClick={onToggleCollapse}
          aria-label="Collapse outline"
        >
          <PanelLeftClose className="size-4" />
        </Button>
      </div>

      <div className="shrink-0 border-b border-border px-3 py-2.5">
        <p className="line-clamp-1 text-[15px] font-semibold leading-5" title={data.course.title}>
          {data.course.title}
        </p>
        <div className="mt-2 flex items-center gap-2">
          <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
          </div>
          <span className="shrink-0 whitespace-nowrap text-[12px] tabular-nums text-muted-foreground">
            {pct}% · {doneLessons}/{totalLessons}
          </span>
        </div>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1.5 py-2">
        {data.outline.map((mod, mi) => {
          const ms = data.moduleStates[mod.id];
          const modLocked = Boolean(ms?.locked);
          const modOpen = Boolean(nav.openModules[mod.id]);
          const mprog = moduleProgress(data, mod.id);
          return (
            <div key={mod.id} className="mb-1">
              <button
                type="button"
                className="flex h-11 w-full items-center gap-2 rounded-md px-2 text-left hover:bg-muted/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => nav.setOpenModules((m) => ({ ...m, [mod.id]: !modOpen }))}
              >
                {modOpen ? (
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                ) : (
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                )}
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold",
                    modLocked
                      ? "border-muted bg-muted text-muted-foreground"
                      : "border-primary/35 bg-primary/10 text-primary",
                  )}
                >
                  {modLocked ? <Lock className="size-3" /> : mi + 1}
                </span>
                <span
                  className={cn(
                    "min-w-0 flex-1 truncate text-[14px] font-semibold leading-5",
                    modLocked && "text-muted-foreground",
                  )}
                >
                  {mod.title}
                </span>
                <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                  {mprog.done}/{mprog.total}
                </span>
              </button>

              {modOpen ? (
                <div className="pb-1 pl-1">
                  {mod.sections.map((sec) => {
                    const ss = data.sectionStates[sec.id];
                    const secOpen = Boolean(nav.openSections[sec.id]);
                    const sprog = sectionProgress(data, sec);
                    return (
                      <div key={sec.id} className="mt-0.5">
                        <button
                          type="button"
                          className="flex h-8 w-full items-center gap-1 rounded-md px-2 text-left uppercase hover:bg-muted/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          onClick={() => nav.setOpenSections((s) => ({ ...s, [sec.id]: !secOpen }))}
                        >
                          {secOpen ? (
                            <ChevronDown className="size-3 shrink-0 text-muted-foreground" />
                          ) : (
                            <ChevronRight className="size-3 shrink-0 text-muted-foreground" />
                          )}
                          <span className="min-w-0 flex-1 truncate text-[11px] font-medium tracking-wide text-muted-foreground">
                            {sec.title}
                          </span>
                          <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                            {sprog.done}/{sprog.total}
                          </span>
                        </button>

                        {secOpen ? (
                          <ul className="relative ml-5 flex flex-col gap-1 border-l border-border/90 pl-3">
                            {sec.lessons.map((les) => (
                              <OutlineLessonRow
                                key={les.id}
                                title={les.title}
                                href={lessonHref(courseId, les.id)}
                                locked={Boolean(data.lessonStates[les.id]?.locked)}
                                state={data.lessonStates[les.id]}
                                active={nav.isLessonActive(les.id)}
                              />
                            ))}
                            {(() => {
                              const q = quizForRef(data, "section", sec.id);
                              if (!q) return null;
                              const att = data.quizAttempts[q.id];
                              const locked =
                                Boolean(ss?.locked) || (!ss?.lessonsComplete && !att?.passed);
                              return (
                                <OutlineQuizRow
                                  key={q.id}
                                  label={q.title || "Section quiz"}
                                  href={quizHref(courseId, q.id)}
                                  locked={locked}
                                  active={nav.isQuizActive(q.id)}
                                  score={att?.score}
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
                    const label = moduleQuizShortLabel(mi + 1);
                    const href = quizHref(courseId, q.id);
                    const active = nav.isQuizActive(q.id);
                    return (
                      <div className="mt-1 px-2">
                        <OutlineModuleQuizRow
                          label={label}
                          href={href}
                          locked={locked}
                          active={active}
                          done={att?.passed || ms?.quizPassed ? 1 : 0}
                        />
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

function OutlineLessonRow({
  title,
  href,
  locked,
  state,
  active,
}: {
  title: string;
  href: string;
  locked: boolean;
  state?: { completed?: boolean; contentUpdated?: boolean };
  active: boolean;
}) {
  const rowClass = cn(
    "flex min-h-9 w-full items-start gap-2 rounded-sm py-1 pr-1 text-[14px] leading-5",
    active && "-ml-[3px] border-l-[3px] border-l-primary bg-sky-500/10 pl-2 font-medium text-primary",
    !active && !locked && "pl-0.5 hover:bg-muted/50",
    locked && "cursor-default pl-0.5 text-muted-foreground opacity-50",
  );
  const icon = (
    <LessonOutlineIcon completed={state?.completed} locked={locked} active={active} className="mt-0.5 size-4" />
  );
  const text = (
    <span className="line-clamp-2 min-w-0 flex-1">
      {title}
      {state?.contentUpdated ? (
        <span className="ml-1 inline-block size-1.5 rounded-full bg-amber-500 align-middle" aria-hidden />
      ) : null}
    </span>
  );
  if (locked) {
    return (
      <li>
        <span className={rowClass} title="Complete previous lesson">
          {icon}
          {text}
        </span>
      </li>
    );
  }
  return (
    <li>
      <Link to={href} className={rowClass} title={title}>
        {icon}
        {text}
      </Link>
    </li>
  );
}

function OutlineQuizRow({
  label,
  href,
  locked,
  active,
  score,
}: {
  label: string;
  href: string;
  locked: boolean;
  active: boolean;
  score?: number;
}) {
  const rowClass = cn(
    "flex min-h-9 w-full items-start gap-2 rounded-sm py-1 pr-1 text-[14px] leading-5",
    active && "-ml-[3px] border-l-[3px] border-l-primary bg-sky-500/10 pl-2 text-primary",
    !active && !locked && "pl-0.5 hover:bg-muted/50",
    locked && "cursor-default pl-0.5 opacity-50",
  );
  const body = (
    <>
      <ClipboardList className="mt-0.5 size-4 shrink-0 text-violet-600" />
      <span className="line-clamp-2 min-w-0 flex-1">{label}</span>
      {score != null ? <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{score}%</span> : null}
    </>
  );
  if (locked) {
    return (
      <li>
        <span className={rowClass} title="Complete section lessons first">
          {body}
        </span>
      </li>
    );
  }
  return (
    <li>
      <Link to={href} className={rowClass} title={label}>
        {body}
      </Link>
    </li>
  );
}

function OutlineModuleQuizRow({
  label,
  href,
  locked,
  active,
  done,
}: {
  label: string;
  href: string;
  locked: boolean;
  active: boolean;
  done: number;
}) {
  const inner = (
    <>
      <ChevronRight className="size-3 shrink-0 text-muted-foreground" />
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-[11px] font-medium uppercase tracking-wide",
          active ? "text-primary" : "text-muted-foreground",
        )}
      >
        {label}
      </span>
      <span className="text-[10px] tabular-nums text-muted-foreground">{done}/1</span>
    </>
  );
  if (locked) {
    return (
      <div className="flex h-8 items-center gap-1 opacity-50" title="Complete module lessons first">
        {inner}
      </div>
    );
  }
  return (
    <Link
      to={href}
      className={cn("flex h-8 items-center gap-1 rounded-md hover:bg-muted/40", active && "bg-sky-500/10")}
      title={label}
    >
      {inner}
    </Link>
  );
}

function LessonOutlineIcon({
  completed,
  locked,
  active,
  className,
}: {
  completed?: boolean;
  locked?: boolean;
  active?: boolean;
  className?: string;
}) {
  if (locked) return <Lock className={cn("shrink-0 text-muted-foreground", className)} />;
  if (completed) return <CheckCircle2 className={cn("shrink-0 fill-emerald-600 text-emerald-600", className)} />;
  if (active) return <Circle className={cn("shrink-0 fill-primary text-primary", className)} />;
  return <Circle className={cn("shrink-0 text-muted-foreground/40", className)} />;
}