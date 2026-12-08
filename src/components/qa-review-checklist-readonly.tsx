import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, X } from "lucide-react";
import { LoadingBlock } from "@/components/bits";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Review } from "@/pages/qa-types";

type CheckpointRow = NonNullable<NonNullable<Review["checklistEvaluation"]>["checkpoints"]>[number];

type RubricCategory = {
  key: string;
  label: string;
  checkpoints: Array<{ key: string; title: string; guidance: string; maxPoints: number }>;
};

export function useQaRubricTitleMap() {
  const rubricQ = useQuery({
    queryKey: ["qa-checklist-rubric"],
    queryFn: () => api<{ categories: RubricCategory[] }>("/api/qa/checklist/v1/rubric"),
  });
  return useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of rubricQ.data?.categories ?? []) {
      for (const cp of cat.checkpoints) map.set(cp.key, cp.title);
    }
    return map;
  }, [rubricQ.data]);
}

export function QaReviewChecklistReadonly({
  checkpoints,
  additionalDeductions,
}: {
  checkpoints: CheckpointRow[];
  additionalDeductions?: Array<{ categoryKey: string; amount: number; explanation: string }>;
}) {
  const titleByKey = useQaRubricTitleMap();

  if (!checkpoints.length && !additionalDeductions?.length) {
    return <p className="text-sm text-muted-foreground">No checklist on this review.</p>;
  }

  return (
    <div className="space-y-2">
      {checkpoints.map((cp) => {
        const awarded = cp.awardedPoints ?? cp.customPoints ?? 0;
        const max = cp.maxPoints ?? 0;
        const pass = cp.answer === "yes" || (typeof awarded === "number" && max > 0 && awarded >= max);
        const fail = cp.answer === "no" || (typeof awarded === "number" && max > 0 && awarded < max);
        return (
          <div
            key={cp.key}
            className={cn(
              "rounded-md border border-border/50 px-2.5 py-2 text-xs",
              fail && "border-rose-500/30 bg-rose-500/5",
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="font-medium text-foreground">{titleByKey.get(cp.key) ?? cp.key}</span>
              <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
                {pass ? <Check className="size-3 text-emerald-600" /> : fail ? <X className="size-3 text-rose-600" /> : null}
                {awarded}/{max}
              </span>
            </div>
            {cp.comment ? <p className="mt-1 text-muted-foreground">{cp.comment}</p> : null}
            {cp.naReason ? <p className="mt-0.5 text-muted-foreground">N/A: {cp.naReason}</p> : null}
          </div>
        );
      })}
      {(additionalDeductions ?? []).map((d, i) => (
        <div key={i} className="rounded-md border border-rose-500/40 bg-rose-500/8 px-2.5 py-2 text-xs">
          <span className="font-medium text-rose-800">Deduction −{d.amount}</span>
          <p className="text-muted-foreground">{d.explanation}</p>
        </div>
      ))}
    </div>
  );
}

export function QaReviewCategoryCards({ review }: { review: Review }) {
  const rubricQ = useQuery({
    queryKey: ["qa-checklist-rubric"],
    queryFn: () =>
      api<{ categories: RubricCategory[]; categoryMaximums: Record<string, number> }>(
        "/api/qa/checklist/v1/rubric",
      ),
  });
  if (rubricQ.isLoading) return <LoadingBlock label="Loading checklist…" />;
  const categories = rubricQ.data?.categories ?? [];
  const checkpoints = review.checklistEvaluation?.checkpoints ?? [];
  const byKey = new Map(checkpoints.map((c) => [c.key, c]));
  const categoryScores = review.checklistEvaluation?.categoryScores ?? [];
  const deductions = review.checklistEvaluation?.additionalDeductions ?? [];

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {categories.map((cat) => {
        const catScore = categoryScores.find((c) => c.categoryKey === cat.key);
        const earned = catScore && !catScore.na ? catScore.scoreOutOf10 : null;
        const catCheckpoints = cat.checkpoints.map((cp) => byKey.get(cp.key)).filter(Boolean) as CheckpointRow[];
        const catDeductions = deductions.filter((d) => d.categoryKey === cat.key);
        return (
          <CategoryCardExpand
            key={cat.key}
            label={cat.label}
            earned={earned}
            maxPts={rubricQ.data?.categoryMaximums[cat.key]}
            catCheckpoints={catCheckpoints}
            catDeductions={catDeductions}
          />
        );
      })}
    </div>
  );
}

function CategoryCardExpand({
  label,
  earned,
  maxPts,
  catCheckpoints,
  catDeductions,
}: {
  label: string;
  earned: number | null;
  maxPts?: number;
  catCheckpoints: CheckpointRow[];
  catDeductions: Array<{ categoryKey: string; amount: number; explanation: string }>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg border border-border/60 bg-card/50">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="text-sm font-medium">{label}</span>
        <span className="flex items-center gap-2 text-xs tabular-nums text-muted-foreground">
          {earned != null ? (
            <span className="rounded-full bg-muted px-1.5 py-0.5 font-medium text-foreground">{earned}/10</span>
          ) : null}
          {maxPts != null ? <span>{maxPts} pts</span> : null}
        </span>
      </button>
      {open ? (
        <div className="border-t border-border/40 px-3 pb-3 pt-2">
          <QaReviewChecklistReadonly checkpoints={catCheckpoints} additionalDeductions={catDeductions} />
        </div>
      ) : null}
    </div>
  );
}