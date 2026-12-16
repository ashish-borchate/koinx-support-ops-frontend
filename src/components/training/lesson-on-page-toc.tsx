import { useEffect, useState } from "react";
import { List } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LessonHeading } from "@/lib/training-content-utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

type Props = { headings: LessonHeading[]; variant?: "sidebar" | "floating" | "all" };

export function LessonOnPageToc({ headings, variant = "all" }: Props) {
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
      { rootMargin: "-18% 0px -62% 0px", threshold: [0, 0.25, 0.5] },
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [headings]);

  if (!headings.length) return null;

  const showSidebar = variant === "sidebar" || variant === "all";
  const showFloating = variant === "floating" || variant === "all";

  return (
    <>
      {showSidebar ? (
        <aside className="sticky top-20 hidden w-[200px] shrink-0 xl:block">
          <TocPanel headings={headings} active={active} showTitle />
        </aside>
      ) : null}
      {showFloating ? (
        <nav
          className="fixed right-3 top-[28%] z-40 flex flex-col items-end gap-2 xl:hidden"
          aria-label="On this page"
        >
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
            <PopoverContent side="left" align="start" className="max-h-[min(60vh,320px)] w-56 overflow-y-auto p-3">
              <TocPanel headings={headings} active={active} showTitle />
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
                  onClick={() =>
                    document.querySelector(`[data-lesson-heading="${h.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" })
                  }
                />
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      {showFloating ? (
        <nav
          className="pointer-events-none fixed right-4 top-[22%] z-30 hidden flex-col items-end gap-2 lg:pointer-events-auto lg:flex"
          aria-hidden
        >
          <ul className="flex flex-col items-end gap-1.5">
            {headings.map((h) => (
              <li key={`lg-mini-${h.id}`}>
                <button
                  type="button"
                  title={h.text}
                  tabIndex={-1}
                  className={cn(
                    "pointer-events-auto block h-1 rounded-full bg-muted-foreground/25 transition-all hover:bg-muted-foreground/50",
                    h.level >= 3 ? "w-3" : "w-5",
                    active === h.id && "w-6 bg-foreground",
                  )}
                  onClick={() =>
                    document.querySelector(`[data-lesson-heading="${h.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" })
                  }
                />
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </>
  );
}

function TocPanel({ headings, active, showTitle }: { headings: LessonHeading[]; active: string; showTitle?: boolean }) {
  return (
    <div>
      {showTitle ? (
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">On this page</p>
      ) : null}
      <ul className="space-y-1 border-l border-border pl-3">
        {headings.map((h) => (
          <li key={h.id}>
            <a
              href={`#${h.id}`}
              className={cn(
                "block py-0.5 text-[13px] leading-snug text-muted-foreground hover:text-foreground",
                h.level >= 3 && "pl-2",
                active === h.id && "font-medium text-primary",
              )}
              onClick={(e) => {
                e.preventDefault();
                document.querySelector(`[data-lesson-heading="${h.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            >
              {h.text}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}