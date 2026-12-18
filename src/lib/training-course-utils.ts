import type { TrainingPlayerResponse } from "@/lib/training-player-types";
import { pluralize } from "@/lib/training-content-utils";

const COVER_GRADIENTS = [
  "from-blue-500/90 via-blue-600/80 to-indigo-600/90",
  "from-teal-500/90 via-emerald-500/80 to-green-600/90",
  "from-amber-500/90 via-orange-500/80 to-orange-600/90",
  "from-violet-500/90 via-purple-500/80 to-indigo-600/90",
] as const;

export function courseCoverGradient(courseId: string) {
  let h = 0;
  for (let i = 0; i < courseId.length; i++) h = (h + courseId.charCodeAt(i)) % COVER_GRADIENTS.length;
  return COVER_GRADIENTS[h]!;
}

export function formatEstDuration(totalMinutes: number) {
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export type CourseStatsSummary = {
  moduleCount: number;
  lessonCount: number;
  estMinutes: number;
  quizCount?: number;
};

export function formatCourseStatsLine(stats: CourseStatsSummary, opts?: { includeQuizzes?: boolean }) {
  const base = `${pluralize(stats.moduleCount, "module", "modules")} · ${pluralize(stats.lessonCount, "lesson", "lessons")} · ${formatEstDuration(stats.estMinutes)}`;
  if (opts?.includeQuizzes && stats.quizCount != null) {
    return `${base} · ${pluralize(stats.quizCount, "quiz", "quizzes")}`;
  }
  return base;
}

export function quizForRef(data: TrainingPlayerResponse, scope: string, refId: string) {
  return data.quizzes.find((q) => q.scope === scope && q.refId === refId);
}

export function courseQuizPassStats(data: TrainingPlayerResponse) {
  let total = 0;
  let passed = 0;
  for (const q of data.quizzes) {
    if (q.scope === "lesson") continue;
    total += 1;
    const st =
      q.scope === "module"
        ? data.moduleStates[q.refId]?.quizPassed
        : data.sectionStates[q.refId]?.quizPassed;
    if (st) passed += 1;
  }
  return { passed, total };
}

export function lessonPositionInCourse(data: TrainingPlayerResponse, lessonId: string) {
  let index = 0;
  for (const mod of data.outline) {
    for (const sec of mod.sections) {
      for (const les of sec.lessons) {
        index += 1;
        if (les.id === lessonId) return { index, total: data.stats.lessonCount, title: les.title };
      }
    }
  }
  return null;
}

export function courseProgressPct(data: TrainingPlayerResponse) {
  let total = 0;
  let done = 0;
  for (const mod of data.outline) {
    for (const sec of mod.sections) {
      for (const les of sec.lessons) {
        total += 1;
        if (data.lessonStates[les.id]?.completed) done += 1;
      }
    }
  }
  return total ? Math.round((done / total) * 100) : 0;
}

export function sectionProgress(
  data: TrainingPlayerResponse,
  section: { id: string; lessons: { id: string }[] },
) {
  let total = section.lessons.length;
  let done = 0;
  for (const les of section.lessons) {
    if (data.lessonStates[les.id]?.completed) done += 1;
  }
  return { done, total };
}

export function moduleProgress(data: TrainingPlayerResponse, moduleId: string) {
  const mod = data.outline.find((m) => m.id === moduleId);
  if (!mod) return { done: 0, total: 0, pct: 0 };
  let total = 0;
  let done = 0;
  for (const sec of mod.sections) {
    for (const les of sec.lessons) {
      total += 1;
      if (data.lessonStates[les.id]?.completed) done += 1;
    }
  }
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

export type ModuleStatus = "locked" | "not_started" | "in_progress" | "completed";

export function progressionLocked(data: TrainingPlayerResponse, locked?: boolean) {
  return Boolean(locked && !data.progressionLocksOff);
}

export function moduleStatus(data: TrainingPlayerResponse, moduleId: string): ModuleStatus {
  const ms = data.moduleStates[moduleId];
  if (progressionLocked(data, ms?.locked)) return "locked";
  const { done, pct } = moduleProgress(data, moduleId);
  if (pct >= 100 && ms?.quizPassed !== false) return "completed";
  if (done === 0) return "not_started";
  if (pct < 100) return "in_progress";
  return "in_progress";
}

export function moduleUnlockHint(data: TrainingPlayerResponse, moduleIndex: number, moduleId?: string) {
  const hint = moduleId ? data.moduleStates[moduleId]?.lockHint : undefined;
  if (hint) return hint;
  if (moduleIndex <= 0) return null;
  const prev = data.outline[moduleIndex - 1];
  if (!prev) return "Complete the previous module to unlock";
  const prevQuiz = quizForRef(data, "module", prev.id);
  const prevNum = prev.order + 1;
  if (prevQuiz?.gated) return `Pass Module ${prevNum} quiz to unlock`;
  return `Complete Module ${prevNum} to unlock`;
}

export function findContinueTarget(
  data: TrainingPlayerResponse,
):
  | { kind: "lesson"; lessonId: string; title: string }
  | { kind: "quiz"; quizId: string; title: string; scope?: string }
  | null {
  for (const mod of data.outline) {
    const ms = data.moduleStates[mod.id];
    if (progressionLocked(data, ms?.locked)) continue;
    for (const sec of mod.sections) {
      const ss = data.sectionStates[sec.id];
      if (progressionLocked(data, ss?.locked)) continue;
      for (const les of sec.lessons) {
        const ls = data.lessonStates[les.id];
        if (!progressionLocked(data, ls?.locked) && !ls?.completed) {
          return { kind: "lesson", lessonId: les.id, title: les.title };
        }
      }
      if (ss?.lessonsComplete && ss.quizId && !ss.quizPassed) {
        const q = data.quizzes.find((x) => x.id === ss.quizId);
        return { kind: "quiz", quizId: ss.quizId, title: q?.title || "Section quiz" };
      }
    }
    const modQuiz = ms?.quizId;
    if (modQuiz && ms.quizPassed === false) {
      const q = data.quizzes.find((x) => x.id === modQuiz);
      return { kind: "quiz", quizId: modQuiz, title: q?.title || "Module quiz", scope: q?.scope };
    }
    const finalQ = data.quizzes.find((q) => q.scope === "final" && q.refId === mod.id);
    if (finalQ) {
      const att = data.quizAttempts[finalQ.id];
      if (!att?.passed) {
        const allModsPassed = data.outline.every((m) => {
          if (m.id === mod.id) return true;
          const mq = data.quizzes.find((q) => q.scope === "module" && q.refId === m.id);
          if (!mq?.gated) return true;
          return data.moduleStates[m.id]?.quizPassed;
        });
        if (allModsPassed && !progressionLocked(data, ms?.locked)) {
          return { kind: "quiz", quizId: finalQ.id, title: finalQ.title || "Final assessment", scope: "final" };
        }
      }
    }
  }
  const first = data.outline[0]?.sections[0]?.lessons[0];
  if (first && !progressionLocked(data, data.lessonStates[first.id]?.locked)) {
    return { kind: "lesson", lessonId: first.id, title: first.title };
  }
  return null;
}

export function moduleQuizShortLabel(moduleDisplayIndex: number) {
  return `Module ${moduleDisplayIndex} Quiz`;
}

export function flattenLessons(data: TrainingPlayerResponse) {
  const flat: { id: string; title: string; moduleId: string }[] = [];
  for (const mod of data.outline) {
    for (const sec of mod.sections) {
      for (const les of sec.lessons) flat.push({ id: les.id, title: les.title, moduleId: mod.id });
    }
  }
  return flat;
}

export function adjacentLessonTitles(data: TrainingPlayerResponse, lessonId: string) {
  const flat = flattenLessons(data);
  const idx = flat.findIndex((l) => l.id === lessonId);
  return {
    prev: idx > 0 ? flat[idx - 1] : null,
    next: idx >= 0 && idx < flat.length - 1 ? flat[idx + 1] : null,
  };
}

export function moduleQuizCount(data: TrainingPlayerResponse, moduleId: string) {
  let n = 0;
  if (quizForRef(data, "final", moduleId)) return 1;
  if (quizForRef(data, "module", moduleId)) n += 1;
  const mod = data.outline.find((m) => m.id === moduleId);
  for (const sec of mod?.sections || []) {
    if (quizForRef(data, "section", sec.id)) n += 1;
  }
  return n;
}

export function moduleLearningOutcome(description?: string): string {
  const d = description?.trim();
  if (!d) return "";
  const line = d
    .split(/\n+/)
    .map((s) => s.trim())
    .find((s) => s.length > 0 && !/^estimated module time/i.test(s));
  return line || "";
}

export function learningBullets(data: TrainingPlayerResponse, max = 8): string[] {
  const bullets: string[] = [];
  for (const mod of data.outline) {
    const d = mod.description?.trim();
    if (!d) continue;
    const parts = d
      .split(/\n+/)
      .flatMap((line) => line.split(/(?<=[.!?])\s+/))
      .map((s) => s.trim())
      .filter((s) => s.length > 12 && !/^estimated module time/i.test(s));
    for (const p of parts) {
      bullets.push(p);
      if (bullets.length >= max) return bullets;
    }
  }
  return bullets.slice(0, max);
}