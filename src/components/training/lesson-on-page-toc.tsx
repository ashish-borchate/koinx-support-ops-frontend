import { useEffect, useState } from "react";
import { List } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LessonHeading } from "@/lib/training-content-utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { scrollToLessonHeading } from "@/lib/lesson-heading";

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
    <>
      <nav
        className="pointer-events-none fixed right-4 top-1/2 z-40 hidden -translate-y-1/2 flex-col items-end sm:flex"
        aria-label="On this page"
      >
        <ul className="pointer-events-auto flex flex-col items-end gap-2.5">
          {headings.map((h) => (
            <TocLine key={h.id} heading={h} active={active === h.id} />
          ))}
        </ul>
      </nav>
      <nav className="fixed right-3 top-1/2 z-40 flex -translate-y-1/2 flex-col items-end gap-2 sm:hidden" aria-label="On this page">
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="flex size-9 items-center justify-center rounded-full border border-border bg-card/95 shadow-sm backdrop-blur-sm"
              aria-label="Open page contents"
            >
              <List className="size-4" />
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
        <ul className="flex flex-col items-end gap-1.5 rounded-full border border-border/80 bg-card/90 px-1.5 py-2 shadow-sm backdrop-blur-sm">
          {headings.map((h) => (
            <li key={h.id}>
              <button
                type="button"
                title={h.text}
                aria-label={h.text}
                aria-current={active === h.id}
                className={cn(
                  "block h-1 rounded-full bg-muted-foreground/30 transition-all",
                  h.level >= 3 ? "w-2.5" : "w-4",
                  active === h.id && "w-5 bg-primary",
                )}
                onClick={() => scrollToLessonHeading(h.id)}
              />
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}

function TocLine({ heading, active }: { heading: LessonHeading; active: boolean }) {
  return (
    <li className="group/toc flex max-w-[min(220px,42vw)] items-center justify-end gap-2">
      <span
        className={cn(
          "pointer-events-none max-w-0 overflow-hidden whitespace-nowrap rounded-md bg-popover px-2 py-1 text-[12px] text-popover-foreground opacity-0 shadow-md ring-1 ring-border transition-all duration-200",
          "group-hover/toc:max-w-[200px] group-hover/toc:opacity-100 group-focus-within/toc:max-w-[200px] group-focus-within/toc:opacity-100",
          active && "font-medium text-primary",
        )}
      >
        {heading.text}
      </span>
      <button
        type="button"
        aria-label={heading.text}
        aria-current={active}
        className={cn(
          "h-1 shrink-0 rounded-full bg-muted-foreground/35 transition-all hover:bg-muted-foreground/60",
          heading.level >= 3 ? "w-3" : "w-5",
          active && "h-1.5 w-6 bg-primary",
        )}
        onClick={() => scrollToLessonHeading(heading.id)}
      />
    </li>
  );
}