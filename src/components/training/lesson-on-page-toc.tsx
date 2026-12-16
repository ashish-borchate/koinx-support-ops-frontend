import { useEffect, useState } from "react";
import { List } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LessonHeading } from "@/lib/training-content-utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { scrollToLessonHeading } from "@/lib/lesson-heading";

/** Wide-layout sidebar TOC — only shown ≥1800px via parent wrapper. */
export function LessonOnPageSidebar({ headings }: { headings: LessonHeading[] }) {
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

  if (!headings.length) return null;

  return (
    <aside className="sticky top-24 hidden max-h-[calc(100svh-8rem)] w-[200px] overflow-y-auto pl-4 min-[1440px]:block">
      <p className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">On this page</p>
      <ul className="space-y-2 border-l border-border/60">
        {headings.map((h) => (
          <li key={h.id}>
            <button
              type="button"
              className={cn(
                "block w-full border-l-2 py-0.5 pl-3 text-left text-[13px] leading-snug text-muted-foreground hover:text-foreground",
                h.level >= 3 && "pl-5 text-[12px]",
                active === h.id ? "border-l-primary font-medium text-primary" : "border-l-transparent",
              )}
              onClick={() => scrollToLessonHeading(h.id)}
            >
              {h.text}
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}

/** Mobile / tablet: popover only — no floating tick labels on desktop. */
export function LessonOnPageToc({ headings }: { headings: LessonHeading[] }) {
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

  if (!headings.length) return null;

  return (
    <nav className="fixed right-2 top-1/2 z-40 flex -translate-y-1/2 min-[1440px]:hidden" aria-label="On this page">
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="flex size-8 items-center justify-center rounded-full border border-border/60 bg-card/90 shadow-sm backdrop-blur-sm lg:hidden"
            aria-label="Open page contents"
          >
            <List className="size-3.5" />
          </button>
        </PopoverTrigger>
        <PopoverContent side="left" align="center" className="max-h-[min(60vh,320px)] w-56 overflow-y-auto p-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">On this page</p>
          <ul className="space-y-1">
            {headings.map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  className={cn(
                    "block w-full py-0.5 text-left text-[13px] text-muted-foreground hover:text-foreground",
                    active === h.id && "font-medium text-primary",
                  )}
                  onClick={() => scrollToLessonHeading(h.id)}
                >
                  {h.text}
                </button>
              </li>
            ))}
          </ul>
        </PopoverContent>
      </Popover>
    </nav>
  );
}