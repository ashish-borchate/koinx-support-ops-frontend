import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { weightedPointsFromRating, type QaCriterionMeta } from "@/lib/qa-rubric";
import {
  previewAwardedPoints,
  type AdditionalDeduction,
  type CategoryScore,
  type CheckpointAnswer,
} from "@/lib/qa-checklist-scoring";

type CheckpointDef = { key: string; title: string; guidance: string; maxPoints: number };

type Props = {
  criterion: QaCriterionMeta;
  categoryDef: { key: string; label: string; checkpoints: CheckpointDef[] };
  score: CategoryScore | undefined;
  answers: Map<string, CheckpointAnswer>;
  onAnswer: (key: string, patch: Partial<CheckpointAnswer>) => void;
  deductions: AdditionalDeduction[];
  onDeductionsChange: (rows: AdditionalDeduction[]) => void;
  defaultOpen?: boolean;
};

function answerBtn(active: boolean, tone: "pass" | "partial" | "fail" | "na" | "custom") {
  return cn(
    "h-7 px-2 text-xs font-medium rounded-md border",
    active && tone === "pass" && "border-emerald-600 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
    active && tone === "partial" && "border-amber-500/70 bg-amber-500/12 text-amber-950 dark:text-amber-100",
    active && tone === "fail" && "border-rose-600 bg-rose-500/15 text-rose-800 dark:text-rose-200",
    active && tone === "na" && "border-slate-500/50 bg-slate-500/10 text-slate-800 dark:text-slate-200",
    active && tone === "custom" && "border-sky-600/60 bg-sky-500/10 text-sky-950 dark:text-sky-100",
    !active && "border-border/60 text-muted-foreground hover:bg-muted/40",
  );
}

function emptyRow(key: string): CheckpointAnswer {
  return { key, answer: "", comment: "", naReason: "", customPoints: "" };
}

export function QaChecklistCriterionSection({
  criterion,
  categoryDef,
  score,
  answers,
  onAnswer,
  deductions,
  onDeductionsChange,
  defaultOpen = true,
}: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const [showExtraDeduction, setShowExtraDeduction] = useState(false);
  const rating = score?.na ? null : score?.scoreOutOf10;
  const weighted =
    rating != null && Number.isFinite(rating) ? weightedPointsFromRating(rating, criterion.maxScore) : null;
  const netCategoryPoints =
    score && !score.na
      ? Math.max(0, score.earnedPoints - score.additionalDeductionPoints)
      : null;
  const catDeductions = deductions.filter((d) => d.categoryKey === categoryDef.key);

  return (
    <div className="rounded-lg border border-border/60 bg-card/50">
      <button
        type="button"
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left"
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <ChevronDown className="size-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground">{criterion.label}</p>
          <p className="text-xs text-muted-foreground">
            {netCategoryPoints != null ? (
              <>
                <span className="tabular-nums font-medium text-foreground">
                  {netCategoryPoints} / {score!.applicableMaxPoints}
                </span>
                <span className="text-muted-foreground"> points</span>
                <span className="text-muted-foreground">
                  {" "}
                  · Score {rating} / 10
                </span>
              </>
            ) : (
              <span>Score: — / 10</span>
            )}
            {weighted != null ? (
              <span className="text-muted-foreground">
                {" "}
                · {weighted} / {criterion.maxScore} toward overall /100
              </span>
            ) : null}
          </p>
        </div>
      </button>
      {open ? (
        <div className="space-y-3 border-t border-border/50 px-3 pb-3 pt-2">
          {categoryDef.checkpoints.map((cp) => {
            const row = answers.get(cp.key) ?? emptyRow(cp.key);
            const awarded = previewAwardedPoints(cp.maxPoints, row);
            return (
              <div key={cp.key} className="space-y-1.5 border-b border-border/30 pb-2 last:border-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-0 flex-1 text-xs font-medium text-foreground">{cp.guidance}</p>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {cp.maxPoints} {cp.maxPoints === 1 ? "Point" : "Points"}
                  </span>
                </div>
                {row.answer ? (
                  <p className="text-[11px] tabular-nums text-muted-foreground">
                    Awarded:{" "}
                    <span className="font-medium text-foreground">
                      {awarded == null ? "—" : `${awarded} / ${cp.maxPoints}`}
                    </span>
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ["yes", "Yes", "pass"],
                      ["partial", "Partial", "partial"],
                      ["no", "No", "fail"],
                      ["na", "N/A", "na"],
                      ["custom", "Custom Points", "custom"],
                    ] as const
                  ).map(([value, label, tone]) => (
                    <Button
                      key={value}
                      type="button"
                      size="sm"
                      variant="ghost"
                      className={answerBtn(row.answer === value, tone)}
                      onClick={() => {
                        if (value === "yes") {
                          onAnswer(cp.key, { key: cp.key, answer: "yes", comment: "", naReason: "", customPoints: "" });
                        } else if (value === "na") {
                          onAnswer(cp.key, { key: cp.key, answer: "na" });
                        } else {
                          onAnswer(cp.key, { key: cp.key, answer: value });
                        }
                      }}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
                {row.answer === "custom" ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Label className="text-[11px]">Points (0–{cp.maxPoints})</Label>
                    <Input
                      className="h-8 w-24 text-xs tabular-nums"
                      type="number"
                      min={0}
                      max={cp.maxPoints}
                      step={0.01}
                      value={row.customPoints}
                      onChange={(e) => onAnswer(cp.key, { customPoints: e.target.value })}
                    />
                  </div>
                ) : null}
                {row.answer === "no" || row.answer === "partial" || row.answer === "custom" ? (
                  <Textarea
                    className="min-h-14 text-xs"
                    placeholder={
                      row.answer === "partial"
                        ? "What was done well and what was missing?"
                        : row.answer === "custom"
                          ? "Why is this custom score justified?"
                          : "What was wrong or missing?"
                    }
                    value={row.comment}
                    onChange={(e) => onAnswer(cp.key, { comment: e.target.value })}
                    rows={2}
                  />
                ) : null}
                {row.answer === "na" ? (
                  <Textarea
                    className="min-h-14 text-xs"
                    placeholder="Why is this checkpoint not applicable?"
                    value={row.naReason}
                    onChange={(e) => onAnswer(cp.key, { naReason: e.target.value })}
                    rows={2}
                  />
                ) : null}
              </div>
            );
          })}
          <div className="border-t border-border/40 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">Additional human review deduction (optional)</p>
              <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setShowExtraDeduction((v) => !v)}>
                {showExtraDeduction ? "Hide" : "Add deduction"}
              </Button>
            </div>
            {showExtraDeduction ? (
              <div className="mt-2 grid gap-2 sm:grid-cols-[5rem_1fr]">
                <div className="space-y-1">
                  <Label className="text-xs">Points (max {criterion.maxScore})</Label>
                  <Input
                    className="h-8"
                    type="number"
                    min={0}
                    max={criterion.maxScore}
                    step={0.5}
                    placeholder="0"
                    value={catDeductions[0]?.amount ?? ""}
                    onChange={(e) => {
                      const amount = e.target.value;
                      const rest = deductions.filter((d) => d.categoryKey !== categoryDef.key);
                      if (!amount) {
                        onDeductionsChange(rest);
                        return;
                      }
                      onDeductionsChange([
                        ...rest,
                        {
                          categoryKey: categoryDef.key,
                          amount,
                          explanation: catDeductions[0]?.explanation ?? "",
                        },
                      ]);
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Explanation (required)</Label>
                  <Textarea
                    className="min-h-14 text-xs"
                    placeholder="Material issue not covered by the checklist"
                    value={catDeductions[0]?.explanation ?? ""}
                    onChange={(e) => {
                      const rest = deductions.filter((d) => d.categoryKey !== categoryDef.key);
                      const amount = catDeductions[0]?.amount ?? "";
                      if (!amount && !e.target.value.trim()) {
                        onDeductionsChange(rest);
                        return;
                      }
                      onDeductionsChange([
                        ...rest,
                        {
                          categoryKey: categoryDef.key,
                          amount: amount || "0",
                          explanation: e.target.value,
                        },
                      ]);
                    }}
                    rows={2}
                  />
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}