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
      { rootMargin: "-18% 0px -62% 0px", threshold: [0, 0.25, 0.5] },
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [headings]);

  if (headings.length < 1) return null;

  return (
    <aside className="sticky top-20 hidden w-14 shrink-0 xl:block 2xl:w-[220px]">
      <TocWide headings={headings} active={active} />
      <TocMini headings={headings} active={active} />
    </aside>
  );
}

function TocWide({ headings, active }: { headings: LessonHeading[]; active: string }) {
  return (
    <div className="hidden px-2 2xl:block">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">On this page</p>
      <ul className="space-y-1 border-l border-border pl-3">
        {headings.map((h) => (
          <li key={h.id}>
            <TocLink heading={h} active={active === h.id} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function TocMini({ headings, active }: { headings: LessonHeading[]; active: string }) {
  return (
    <div className="2xl:hidden">
      <ul className="flex flex-col items-end gap-2 pr-1">
        {headings.map((h) => (
          <li key={h.id}>
            <button
              type="button"
              title={h.text}
              aria-label={h.text}
              className={cn(
                "block h-1 rounded-full bg-muted-foreground/25 transition-all",
                h.level >= 3 ? "w-3" : "w-5",
                active === h.id && "w-6 bg-foreground",
              )}
              onClick={() => document.querySelector(`[data-lesson-heading="${h.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" })}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function TocLink({ heading, active }: { heading: LessonHeading; active: boolean }) {
  return (
    <a
      href={`#${heading.id}`}
      className={cn(
        "block py-0.5 text-[13px] leading-snug text-muted-foreground hover:text-foreground",
        heading.level >= 3 && "pl-2",
        active && "font-medium text-primary",
      )}
      onClick={(e) => {
        e.preventDefault();
        document.querySelector(`[data-lesson-heading="${heading.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }}
    >
      {heading.text}
    </a>
  );
}