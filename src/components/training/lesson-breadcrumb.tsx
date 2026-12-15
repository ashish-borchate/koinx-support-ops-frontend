import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

const crumbLink =
  "cursor-pointer text-muted-foreground underline-offset-2 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 rounded-sm";

export function LessonBreadcrumb({
  courseId,
  courseTitle,
  moduleOrder,
  moduleId,
  sectionTitle,
  sectionId,
  lessonIndexInSection,
  lessonCountInSection,
  className,
}: {
  courseId: string;
  courseTitle: string;
  moduleOrder: number;
  moduleId: string;
  sectionTitle: string;
  sectionId: string;
  lessonIndexInSection: number;
  lessonCountInSection: number;
  className?: string;
}) {
  const moduleHref = `/training/courses/${courseId}?module=${encodeURIComponent(moduleId)}`;
  const sectionHref = `/training/courses/${courseId}?module=${encodeURIComponent(moduleId)}&section=${encodeURIComponent(sectionId)}`;
  const lessonLabel = `Lesson ${lessonIndexInSection} of ${lessonCountInSection}`;

  return (
    <nav aria-label="Lesson location" className={cn("flex min-w-0 items-center gap-0 text-[13px]", className)}>
      <Link to="/training" className={cn(crumbLink, "shrink-0")}>
        My Training
      </Link>
      <span className="mx-1.5 shrink-0 text-muted-foreground/60">/</span>
      <Link to={`/training/courses/${courseId}`} className={cn(crumbLink, "max-w-[8rem] truncate sm:max-w-[12rem]")} title={courseTitle}>
        {courseTitle}
      </Link>
      <span className="mx-1.5 hidden shrink-0 text-muted-foreground/60 sm:inline">/</span>
      <Link to={moduleHref} className={cn(crumbLink, "hidden shrink-0 sm:inline")}>
        Module {moduleOrder}
      </Link>
      <span className="mx-1.5 hidden shrink-0 text-muted-foreground/60 md:inline">/</span>
      <Link
        to={sectionHref}
        className={cn(crumbLink, "hidden max-w-[6rem] truncate md:inline md:max-w-[10rem]")}
        title={sectionTitle}
      >
        {sectionTitle}
      </Link>
      <span className="mx-1.5 shrink-0 text-muted-foreground/60 lg:hidden">/</span>
      <span className="shrink-0 truncate text-muted-foreground lg:hidden" title={`Module ${moduleOrder} · ${sectionTitle} · ${lessonLabel}`}>
        …
      </span>
      <span className="mx-1.5 hidden shrink-0 text-muted-foreground/60 lg:inline">/</span>
      <span className="hidden shrink-0 whitespace-nowrap text-muted-foreground lg:inline">{lessonLabel}</span>
    </nav>
  );
}