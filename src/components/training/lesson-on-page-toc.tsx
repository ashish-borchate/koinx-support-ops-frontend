import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { LessonHeading } from "@/lib/training-content-utils";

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
      { rootMargin: "-20% 0px -60% 0px", threshold: [0, 0.25, 0.5] },
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [headings]);

  if (headings.length < 2) return null;

  return (
    <aside className="hidden w-[240px] shrink-0 xl:block">
      <div className="sticky top-16 px-2">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">On this page</p>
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
    </aside>
  );
}