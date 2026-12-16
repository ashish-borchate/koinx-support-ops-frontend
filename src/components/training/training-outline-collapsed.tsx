import { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Circle, Lock, PanelLeftOpen } from "lucide-react";
import type { TrainingPlayerResponse } from "@/lib/training-player-types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function TrainingOutlineCollapsed({
  courseId,
  data,
  onExpand,
}: {
  courseId: string;
  data: TrainingPlayerResponse;
  onExpand: () => void;
}) {
  const [flyoutMod, setFlyoutMod] = useState<string | null>(null);

  return (
    <aside className="relative flex w-12 shrink-0 flex-col items-center border-r border-border bg-muted/10 py-2">
      <Button type="button" variant="ghost" size="sm" className="mb-2 h-8 w-8 px-0" onClick={onExpand} aria-label="Expand outline">
        <PanelLeftOpen className="size-4" />
      </Button>
      <div className="flex flex-1 flex-col items-center gap-3 overflow-y-auto px-1">
        {data.outline.map((mod, mi) => {
          const ms = data.moduleStates[mod.id];
          const modLocked = Boolean(ms?.locked);
          const done = mod.sections.every((s) => s.lessons.every((l) => data.lessonStates[l.id]?.completed));
          return (
            <div key={mod.id} className="relative flex flex-col items-center gap-1">
              <button
                type="button"
                className={cn(
                  "flex size-6 items-center justify-center rounded-full border text-[11px] font-semibold",
                  modLocked && "border-muted bg-muted text-muted-foreground",
                  !modLocked && done && "border-emerald-600 bg-emerald-600 text-white",
                  !modLocked && !done && "border-primary/40 bg-background text-primary",
                )}
                onMouseEnter={() => setFlyoutMod(mod.id)}
                onFocus={() => setFlyoutMod(mod.id)}
                aria-label={`Module ${mi + 1}`}
              >
                {modLocked ? <Lock className="size-3" /> : mi + 1}
              </button>
              <LessonDots mod={mod} data={data} />
              {flyoutMod === mod.id ? (
                <div
                  className="absolute left-full top-0 z-50 ml-2 w-56 rounded-xl border border-border bg-popover p-2 shadow-lg"
                  onMouseLeave={() => setFlyoutMod(null)}
                >
                  <p className="mb-1 px-2 text-xs font-semibold text-foreground">{mod.title}</p>
                  <ul className="max-h-64 overflow-y-auto text-[13px]">
                    {mod.sections.map((sec) =>
                      sec.lessons.map((les) => {
                        const st = data.lessonStates[les.id];
                        const href = `/training/courses/${courseId}/lessons/${les.id}`;
                        const icon = st?.completed ? (
                          <CheckCircle2 className="size-4 text-emerald-600" />
                        ) : st?.locked ? (
                          <Lock className="size-4 text-muted-foreground" />
                        ) : (
                          <Circle className="size-3 fill-muted text-muted" />
                        );
                        return (
                          <li key={les.id}>
                            {st?.locked ? (
                              <span
                                className="flex h-8 items-center gap-2 rounded-md px-2 opacity-50"
                                title="Complete the previous lesson to unlock"
                              >
                                {icon}
                                <span className="truncate">{les.title}</span>
                              </span>
                            ) : (
                              <Link
                                to={href}
                                className="flex h-8 items-center gap-2 rounded-md px-2 hover:bg-muted"
                                title={les.title}
                              >
                                {icon}
                                <span className="truncate">{les.title}</span>
                              </Link>
                            )}
                          </li>
                        );
                      }),
                    )}
                  </ul>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </aside>
  );
}

function LessonDots({ mod, data }: { mod: TrainingPlayerResponse["outline"][0]; data: TrainingPlayerResponse }) {
  const lessons = mod.sections.flatMap((s) => s.lessons);
  if (lessons.length > 8) return null;
  return (
    <div className="flex flex-col gap-0.5">
      {lessons.map((les) => {
        const st = data.lessonStates[les.id];
        return (
          <span
            key={les.id}
            className={cn(
              "size-1.5 rounded-full",
              st?.completed && "bg-emerald-500",
              !st?.completed && !st?.locked && "bg-muted-foreground/40",
              st?.locked && "bg-muted-foreground/20",
            )}
          />
        );
      })}
    </div>
  );
}