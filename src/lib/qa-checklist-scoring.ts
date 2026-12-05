export type ChecklistAnswer = "yes" | "partial" | "no" | "na" | "custom";

export type CheckpointAnswer = {
  key: string;
  answer: ChecklistAnswer | "";
  comment: string;
  naReason: string;
  customPoints: string;
};

export type AdditionalDeduction = {
  categoryKey: string;
  amount: string;
  explanation: string;
};

export type CategoryScore = {
  categoryKey: string;
  label: string;
  categoryMaxPoints: number;
  applicableMaxPoints: number;
  earnedPoints: number;
  applicableCount: number;
  noCount: number;
  standardDeductionPoints: number;
  additionalDeductionPoints: number;
  scoreOutOf10: number | null;
  na: boolean;
  completed: number;
};

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function isValidPoints2dp(value: number) {
  return Math.abs(value * 100 - Math.round(value * 100)) < 1e-9;
}

export function previewAwardedPoints(
  maxPoints: number,
  row: Pick<CheckpointAnswer, "answer" | "customPoints">,
): number | null {
  if (!row.answer || row.answer === "na") return null;
  if (row.answer === "yes") return round2(maxPoints);
  if (row.answer === "no") return 0;
  if (row.answer === "partial") return round2(maxPoints / 2);
  if (row.answer === "custom") {
    const p = Number(row.customPoints);
    if (!Number.isFinite(p) || p < 0 || p > maxPoints || !isValidPoints2dp(p)) return null;
    return round2(p);
  }
  return null;
}

export function scoreChecklist(
  categories: Array<{ key: string; label: string; checkpoints: Array<{ key: string; maxPoints: number }> }>,
  answers: Map<string, CheckpointAnswer>,
  deductions: AdditionalDeduction[],
): { categories: CategoryScore[]; overallOutOf10: number | null; overallOutOf100: number | null } {
  const extraByCat = new Map<string, number>();
  for (const d of deductions) {
    const amt = Number(d.amount);
    if (!d.categoryKey || !Number.isFinite(amt) || amt <= 0) continue;
    extraByCat.set(d.categoryKey, (extraByCat.get(d.categoryKey) ?? 0) + amt);
  }

  const KOINX_WEIGHTS: Record<string, number> = {
    solution_accuracy: 40,
    investigation_sop: 30,
    communication: 10,
    case_management: 20,
  };

  const out: CategoryScore[] = [];
  for (const cat of categories) {
    const categoryMaxPoints = KOINX_WEIGHTS[cat.key] ?? cat.checkpoints.reduce((s, cp) => s + cp.maxPoints, 0);
    let applicableMaxPoints = 0;
    let earnedPoints = 0;
    let applicable = 0;
    let noCount = 0;
    let completed = 0;

    for (const cp of cat.checkpoints) {
      const row = answers.get(cp.key);
      if (!row?.answer) continue;
      completed += 1;
      if (row.answer === "na") continue;
      applicable += 1;
      applicableMaxPoints += cp.maxPoints;
      const awarded = previewAwardedPoints(cp.maxPoints, row);
      if (awarded == null) continue;
      earnedPoints += awarded;
      if (row.answer === "no") noCount += 1;
    }

    if (applicable === 0) {
      out.push({
        categoryKey: cat.key,
        label: cat.label,
        categoryMaxPoints,
        applicableMaxPoints: 0,
        earnedPoints: 0,
        applicableCount: 0,
        noCount,
        standardDeductionPoints: 0,
        additionalDeductionPoints: 0,
        scoreOutOf10: null,
        na: completed === cat.checkpoints.length && applicable === 0,
        completed,
      });
      continue;
    }

    const extra = extraByCat.get(cat.key) ?? 0;
    const afterDeduction = round2(Math.max(0, earnedPoints - extra));
    const scoreOutOf10 = round2((afterDeduction / applicableMaxPoints) * 10);

    out.push({
      categoryKey: cat.key,
      label: cat.label,
      categoryMaxPoints,
      applicableMaxPoints: round2(applicableMaxPoints),
      earnedPoints: round2(earnedPoints),
      applicableCount: applicable,
      noCount,
      standardDeductionPoints: round2(applicableMaxPoints - earnedPoints),
      additionalDeductionPoints: round2(extra),
      scoreOutOf10,
      na: false,
      completed,
    });
  }

  const scored = out.filter((c) => !c.na && c.scoreOutOf10 != null);
  const overallOutOf10 =
    scored.length === 0 ? null : round2(scored.reduce((s, c) => s + (c.scoreOutOf10 as number), 0) / scored.length);
  const overallOutOf100 = koinxOverallOutOf100FromChecklist(out);
  return { categories: out, overallOutOf10, overallOutOf100 };
}

function weightedPoints(rating: number, maxScore: number) {
  return round2((rating / 10) * maxScore);
}

export function koinxOverallOutOf100FromChecklist(categories: CategoryScore[]): number | null {
  const KOINX_WEIGHTS: Record<string, number> = {
    solution_accuracy: 40,
    investigation_sop: 30,
    communication: 10,
    case_management: 20,
  };
  let sum = 0;
  for (const [key, max] of Object.entries(KOINX_WEIGHTS)) {
    const cat = categories.find((c) => c.categoryKey === key);
    if (!cat || cat.na || cat.scoreOutOf10 == null) return null;
    sum += weightedPoints(cat.scoreOutOf10, max);
  }
  return round2(sum);
}

export function validationBlockingSubmit(
  categories: Array<{ checkpoints: Array<{ key: string; title: string; maxPoints?: number }> }>,
  answers: Map<string, CheckpointAnswer>,
): string | null {
  for (const cat of categories) {
    for (const cp of cat.checkpoints) {
      const row = answers.get(cp.key);
      if (!row?.answer) return `Complete “${cp.title}”.`;
      if (row.answer === "no" && row.comment.trim().length < 3) {
        return `Add a comment for “${cp.title}” (No).`;
      }
      if (row.answer === "partial" && row.comment.trim().length < 3) {
        return `Add a comment for “${cp.title}” (Partial).`;
      }
      if (row.answer === "custom") {
        if (row.comment.trim().length < 3) return `Add an explanation for “${cp.title}” (Custom).`;
        const max = cp.maxPoints ?? 0;
        if (previewAwardedPoints(max, row) == null) {
          return `Enter valid custom points (0–${max}) for “${cp.title}”.`;
        }
      }
      if (row.answer === "na" && row.naReason.trim().length < 3) {
        return `Add a reason for “${cp.title}” (N/A).`;
      }
    }
  }
  return null;
}