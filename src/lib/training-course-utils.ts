import type { TrainingPlayerResponse } from "@/lib/training-player-types";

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

export function quizForRef(data: TrainingPlayerResponse, scope: string, refId: string) {
  return data.quizzes.find((q) => q.scope === scope && q.refId === refId);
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

export function moduleStatus(data: TrainingPlayerResponse, moduleId: string): ModuleStatus {
  const ms = data.moduleStates[moduleId];
  if (ms?.locked) return "locked";
  const { done, pct } = moduleProgress(data, moduleId);
  if (pct >= 100 && ms?.quizPassed !== false) return "completed";
  if (done === 0) return "not_started";
  if (pct < 100) return "in_progress";
  return "in_progress";
}

export function moduleUnlockHint(data: TrainingPlayerResponse, moduleIndex: number) {
  if (moduleIndex <= 0) return null;
  const prev = data.outline[moduleIndex - 1];
  if (!prev) return "Complete the previous module to unlock";
  const prevQuiz = quizForRef(data, "module", prev.id);
  const prevNum = prev.order + 1;
  if (prevQuiz?.gated) return `Pass Module ${prevNum} quiz to unlock`;
  return `Complete Module ${prevNum} to unlock`;
}

export function findContinueTarget(data: TrainingPlayerResponse): { kind: "lesson"; lessonId: string; title: string } | { kind: "quiz"; quizId: string; title: string } | null {
  for (const mod of data.outline) {
    const ms = data.moduleStates[mod.id];
    if (ms?.locked) continue;
    for (const sec of mod.sections) {
      const ss = data.sectionStates[sec.id];
      if (ss?.locked) continue;
      for (const les of sec.lessons) {
        const ls = data.lessonStates[les.id];
        if (!ls?.locked && !ls?.completed) {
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
      return { kind: "quiz", quizId: modQuiz, title: q?.title || "Module quiz" };
    }
  }
  const first = data.outline[0]?.sections[0]?.lessons[0];
  if (first && !data.lessonStates[first.id]?.locked) {
    return { kind: "lesson", lessonId: first.id, title: first.title };
  }
  return null;
}

export function learningBullets(data: TrainingPlayerResponse, max = 5): string[] {
  const bullets: string[] = [];
  for (const mod of data.outline) {
    const d = mod.description?.trim();
    if (d) bullets.push(d);
    if (bullets.length >= max) break;
  }
  return bullets.slice(0, max);
}