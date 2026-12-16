import { useEffect, useMemo, useState } from "react";
import { List } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LessonHeading } from "@/lib/training-content-utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { scrollToLessonHeading } from "@/lib/lesson-heading";

/** Notion-like minimap: thin ticks, tight spacing, scales with section count. */
export function LessonOnPageToc({ headings }: { headings: LessonHeading[] }) {
  const [active, setActive] = useState(headings[0]?.id ?? "");

  const { gapClass, maxHeightClass } = useMemo(() => {
    const n = headings.length;
    if (n > 28) return { gapClass: "gap-[3px]", maxHeightClass: "max-h-[min(52vh,360px)] overflow-y-auto overflow-x-hidden pr-0.5" };
    if (n > 16) return { gapClass: "gap-1", maxHeightClass: "max-h-[min(58vh,400px)] overflow-y-auto overflow-x-hidden pr-0.5" };
    return { gapClass: "gap-1.5", maxHeightClass: "" };
  }, [headings.length]);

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
        className="pointer-events-none fixed right-3 top-1/2 z-40 hidden -translate-y-1/2 flex-col items-end sm:flex"
        aria-label="On this page"
      >
        <ul className={cn("pointer-events-auto flex flex-col items-end", gapClass, maxHeightClass)}>
          {headings.map((h) => (
            <TocLine key={h.id} heading={h} active={active === h.id} />
          ))}
        </ul>
      </nav>
      <nav className="fixed right-2 top-1/2 z-40 flex -translate-y-1/2 flex-col items-end gap-1.5 sm:hidden" aria-label="On this page">
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="flex size-8 items-center justify-center rounded-full border border-border/60 bg-card/90 shadow-sm backdrop-blur-sm"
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
        <ul className={cn("flex flex-col items-end rounded-full border border-border/50 bg-card/85 px-1 py-1.5", gapClass)}>
          {headings.map((h) => (
            <li key={h.id}>
              <TocTick active={active === h.id} level={h.level} onClick={() => scrollToLessonHeading(h.id)} label={h.text} />
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}

function TocLine({ heading, active }: { heading: LessonHeading; active: boolean }) {
  return (
    <li className="group/toc flex items-center justify-end gap-1.5">
      <span
        className={cn(
          "pointer-events-none max-w-0 overflow-hidden whitespace-nowrap text-[11px] leading-none text-muted-foreground opacity-0 transition-all duration-150",
          "group-hover/toc:max-w-[11rem] group-hover/toc:opacity-100 group-focus-within/toc:max-w-[11rem] group-focus-within/toc:opacity-100",
          active && "font-medium text-foreground",
        )}
      >
        {heading.text}
      </span>
      <TocTick active={active} level={heading.level} label={heading.text} onClick={() => scrollToLessonHeading(heading.id)} />
    </li>
  );
}

function TocTick({
  active,
  level,
  label,
  onClick,
}: {
  active: boolean;
  level: number;
  label: string;
  onClick: () => void;
}) {
  const width = level >= 3 ? (active ? "w-3" : "w-2") : active ? "w-4" : "w-3";
  return (
    <button
      type="button"
      aria-label={label}
      aria-current={active}
      className={cn(
        "block h-[2px] shrink-0 rounded-full transition-colors",
        width,
        active ? "bg-foreground/85" : "bg-muted-foreground/25 hover:bg-muted-foreground/45",
      )}
      onClick={onClick}
    />
  );
}