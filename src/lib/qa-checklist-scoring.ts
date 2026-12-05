export type ChecklistAnswer = "yes" | "no" | "na";

export type CheckpointAnswer = {
  key: string;
  answer: ChecklistAnswer | "";
  comment: string;
  naReason: string;
};

export type AdditionalDeduction = {
  categoryKey: string;
  amount: string;
  explanation: string;
};

export type CategoryScore = {
  categoryKey: string;
  label: string;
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

export function scoreChecklist(
  categories: Array<{ key: string; label: string; checkpoints: Array<{ key: string }> }>,
  answers: Map<string, CheckpointAnswer>,
  deductions: AdditionalDeduction[],
): { categories: CategoryScore[]; overallOutOf10: number | null; overallOutOf100: number | null } {
  const extraByCat = new Map<string, number>();
  for (const d of deductions) {
    const amt = Number(d.amount);
    if (!d.categoryKey || !Number.isFinite(amt) || amt <= 0) continue;
    extraByCat.set(d.categoryKey, (extraByCat.get(d.categoryKey) ?? 0) + amt);
  }

  const out: CategoryScore[] = [];
  for (const cat of categories) {
    let applicable = 0;
    let noCount = 0;
    let completed = 0;
    for (const cp of cat.checkpoints) {
      const row = answers.get(cp.key);
      if (!row?.answer) continue;
      completed += 1;
      if (row.answer === "na") continue;
      applicable += 1;
      if (row.answer === "no") noCount += 1;
    }
    const standardDeductionPoints = noCount * 2;
    if (applicable === 0) {
      out.push({
        categoryKey: cat.key,
        label: cat.label,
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
    const maxPoints = applicable * 2;
    const earned = maxPoints - standardDeductionPoints;
    let scoreOutOf10 = round2((earned / maxPoints) * 10);
    const extra = extraByCat.get(cat.key) ?? 0;
    scoreOutOf10 = round2(Math.max(0, scoreOutOf10 - extra));
    out.push({
      categoryKey: cat.key,
      label: cat.label,
      applicableCount: applicable,
      noCount,
      standardDeductionPoints,
      additionalDeductionPoints: extra,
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

const KOINX_WEIGHTS: Record<string, number> = {
  solution_accuracy: 40,
  investigation_sop: 30,
  communication: 10,
  case_management: 20,
};

function weightedPoints(rating: number, maxScore: number) {
  return round2((rating / 10) * maxScore);
}

/** KOINX weighted overall (40/30/10/20) — all four categories required. */
export function koinxOverallOutOf100FromChecklist(categories: CategoryScore[]): number | null {
  let sum = 0;
  for (const [key, max] of Object.entries(KOINX_WEIGHTS)) {
    const cat = categories.find((c) => c.categoryKey === key);
    if (!cat || cat.na || cat.scoreOutOf10 == null) return null;
    sum += weightedPoints(cat.scoreOutOf10, max);
  }
  return round2(sum);
}

export function validationBlockingSubmit(
  categories: Array<{ checkpoints: Array<{ key: string; title: string }> }>,
  answers: Map<string, CheckpointAnswer>,
): string | null {
  for (const cat of categories) {
    for (const cp of cat.checkpoints) {
      const row = answers.get(cp.key);
      if (!row?.answer) return `Complete “${cp.title}”.`;
      if (row.answer === "no" && row.comment.trim().length < 3) {
        return `Add a comment for “${cp.title}” (No).`;
      }
      if (row.answer === "na" && row.naReason.trim().length < 3) {
        return `Add a reason for “${cp.title}” (N/A).`;
      }
    }
  }
  return null;
}