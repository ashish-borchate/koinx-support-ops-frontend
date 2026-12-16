import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import type { TrainingPlayerResponse } from "@/lib/training-player-types";
import { quizForRef } from "@/lib/training-course-utils";

export function lessonHref(courseId: string, lessonId: string) {
  return `/training/courses/${courseId}/lessons/${lessonId}`;
}

export function quizHref(courseId: string, quizId: string) {
  return `/training/quizzes/${quizId}?course=${courseId}`;
}

export function useTrainingOutlineNav(courseId: string, data: TrainingPlayerResponse) {
  const location = useLocation();

  const activePlacement = useMemo(() => {
    const path = location.pathname;
    for (const mod of data.outline) {
      for (const sec of mod.sections) {
        for (const les of sec.lessons) {
          if (path === lessonHref(courseId, les.id)) {
            return { moduleId: mod.id, sectionId: sec.id, lessonId: les.id, quizId: null as string | null };
          }
        }
        const sq = quizForRef(data, "section", sec.id);
        if (sq && path === `/training/quizzes/${sq.id}`) {
          return { moduleId: mod.id, sectionId: sec.id, lessonId: null, quizId: sq.id };
        }
      }
      const mq = quizForRef(data, "module", mod.id);
      if (mq && path === `/training/quizzes/${mq.id}`) {
        return { moduleId: mod.id, sectionId: mod.sections[0]?.id, lessonId: null, quizId: mq.id };
      }
    }
    return { moduleId: data.outline[0]?.id, sectionId: data.outline[0]?.sections[0]?.id, lessonId: null, quizId: null };
  }, [courseId, data, location.pathname]);

  const [openModules, setOpenModules] = useState<Record<string, boolean>>({});
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const { moduleId, sectionId } = activePlacement;
    if (moduleId) setOpenModules((m) => ({ ...m, [moduleId]: true }));
    if (sectionId) setOpenSections((s) => ({ ...s, [sectionId]: true }));
  }, [activePlacement.moduleId, activePlacement.sectionId]);

  const isLessonActive = (lessonId: string) => location.pathname === lessonHref(courseId, lessonId);
  const isQuizActive = (quizId: string) => location.pathname === `/training/quizzes/${quizId}`;

  return {
    activePlacement,
    openModules,
    setOpenModules,
    openSections,
    setOpenSections,
    isLessonActive,
    isQuizActive,
    pathname: location.pathname,
  };
}