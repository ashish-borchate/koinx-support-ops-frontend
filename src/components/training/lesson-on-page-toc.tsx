import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { LessonHeading } from "@/lib/training-content-utils";
import { scrollToLessonHeading } from "@/lib/lesson-heading";

function useActiveHeading(headings: LessonHeading[]) {
  const [active, setActive] = useState(headings[0]?.id ?? "");
  useEffect(() => {
    if (!headings.length) return;
    const els = headings
      .map((h) => document.querySelector(`[data-lesson-heading="${h.id}"]`))
      .filter(Boolean) as HTMLElement[];
    if (!els.length) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target) {
          const id = visible[0].target.getAttribute("data-lesson-heading");
          if (id) setActive(id);
        }
      },
      { rootMargin: "-20% 0px -55% 0px", threshold: [0, 0.2, 0.5] },
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [headings]);
  return active;
}

/** Notion-style edge dashes + hover card; fixed, no layout width. */
export function NotionLessonNav({ headings }: { headings: LessonHeading[] }) {
  const active = useActiveHeading(headings);
  const [hover, setHover] = useState(false);
  const leaveTimer = useRef<number | null>(null);

  if (!headings.length) return null;

  const open = () => {
    if (leaveTimer.current) window.clearTimeout(leaveTimer.current);
    setHover(true);
  };
  const scheduleClose = () => {
    leaveTimer.current = window.setTimeout(() => setHover(false), 120);
  };

  return (
    <div
      className="fixed right-3 top-1/2 z-40 hidden -translate-y-1/2 min-[1024px]:block"
      onMouseEnter={open}
      onMouseLeave={scheduleClose}
      aria-label="On this page"
    >
      <div className="flex flex-col items-end gap-2 py-2">
        {headings.map((h) => (
          <button
            key={h.id}
            type="button"
            title={h.text}
            className={cn(
              "h-0.5 shrink-0 rounded-full bg-muted-foreground/35 transition-colors hover:bg-muted-foreground/60",
              h.level >= 3 ? "w-3 mr-2" : "w-5",
              active === h.id && "bg-primary",
            )}
            onClick={() => scrollToLessonHeading(h.id)}
          />
        ))}
      </div>
      {hover ? (
        <div
          className="absolute right-6 top-1/2 max-h-[min(70vh,420px)] w-56 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border/80 bg-card p-3 shadow-lg"
          onMouseEnter={open}
          onMouseLeave={scheduleClose}
        >
          <ul className="space-y-1">
            {headings.map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  className={cn(
                    "block w-full py-1 text-left text-[13px] leading-snug text-muted-foreground hover:text-foreground",
                    h.level >= 3 && "pl-3",
                    active === h.id && "font-medium text-primary",
                  )}
                  onClick={() => scrollToLessonHeading(h.id)}
                >
                  {h.text}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/** @deprecated use NotionLessonNav */
export function LessonOnPageSidebar() {
  return null;
}

export function LessonOnPageToc({ headings }: { headings: LessonHeading[] }) {
  return <NotionLessonNav headings={headings} />;
}