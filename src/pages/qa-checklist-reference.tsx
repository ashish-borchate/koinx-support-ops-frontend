import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ErrorBlock, LoadingBlock } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { QaSectionShell } from "@/components/qa-section-shell";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

type CheckpointDef = {
  key: string;
  title: string;
  guidance: string;
  maxPoints: number;
};

type CategoryDef = {
  key: string;
  label: string;
  checkpoints: CheckpointDef[];
};

type RubricResponse = {
  configVersion: number;
  effectiveAt: string;
  checklistEngineVersion: string;
  categoryMaximums: Record<string, number>;
  categories: CategoryDef[];
};

export function QaChecklistReferencePage() {
  const { can } = useAuth();
  const canView =
    can("qa.view_own") || can("qa.view_team") || can("qa.create") || can("qa.rubric.configure");

  const rubricQuery = useQuery({
    queryKey: ["qa-checklist-rubric"],
    queryFn: () => api<RubricResponse>("/api/qa/checklist/v1/rubric"),
    enabled: canView,
  });

  const categoryMaximums = rubricQuery.data?.categoryMaximums ?? {};
  const categories = rubricQuery.data?.categories ?? [];

  const categoryTotals = useMemo(() => {
    return categories.map((cat) => {
      const max = categoryMaximums[cat.key] ?? 0;
      const allocated = cat.checkpoints.reduce((sum, cp) => sum + (cp.maxPoints || 0), 0);
      return { key: cat.key, max, allocated: Math.round(allocated * 100) / 100 };
    });
  }, [categories, categoryMaximums]);

  if (!canView) {
    return (
      <QaSectionShell sectionTitle="QA scoring checklist">
        <p className="text-sm text-muted-foreground">You do not have permission to view the QA checklist.</p>
        <Button variant="outline" asChild>
          <Link to="/qa">Back to QA</Link>
        </Button>
      </QaSectionShell>
    );
  }

  return (
    <QaSectionShell sectionTitle="QA scoring checklist">
      <p className="text-sm text-muted-foreground">
        Your QA score out of 100 is the sum of checkpoint points across four categories. Reviewers mark each checkpoint
        during evaluation; your review detail shows how you scored on each item. Weights below are the current team
        standard (category totals are fixed at 40 / 30 / 10 / 20).
      </p>

      {rubricQuery.isLoading ? <LoadingBlock label="Loading checklist" /> : null}
      {rubricQuery.isError ? <ErrorBlock message="Could not load the QA scoring checklist." /> : null}

      {rubricQuery.data ? (
        <>
          <p className="text-sm text-muted-foreground">
            Rubric version: <span className="font-medium text-foreground">v{rubricQuery.data.configVersion}</span>
            {" · "}
            Engine {rubricQuery.data.checklistEngineVersion}
            {rubricQuery.data.effectiveAt ? (
              <>
                {" · "}
                Effective {new Date(rubricQuery.data.effectiveAt).toLocaleDateString("en-IN")}
              </>
            ) : null}
          </p>

          <div className="space-y-6">
            {categories.map((cat) => {
              const totals = categoryTotals.find((t) => t.key === cat.key);
              const max = categoryMaximums[cat.key] ?? totals?.max ?? 0;
              const allocated = totals?.allocated ?? 0;
              return (
                <section key={cat.key} className="rounded-lg border border-border/80 bg-card/50 p-4 shadow-sm">
                  <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-base font-semibold">
                      {cat.label} — {max} points
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Category maximum: {max} · Checkpoint weights total: {allocated}
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[32rem] text-sm">
                      <thead>
                        <tr className="border-b text-left text-muted-foreground">
                          <th className="pb-2 pr-3 font-medium">Checkpoint</th>
                          <th className="w-28 pb-2 text-right font-medium">Max points</th>
                        </tr>
                      </thead>
                      <tbody>
                        {cat.checkpoints.map((cp) => (
                          <tr key={cp.key} className="border-b border-border/40 last:border-0">
                            <td className="py-2 pr-3 align-top">
                              <div className="font-medium">{cp.title}</div>
                              <div className="text-xs text-muted-foreground">{cp.guidance}</div>
                            </td>
                            <td className="py-2 align-top text-right tabular-nums font-medium">{cp.maxPoints}</td>
                          </tr>
                        ))}
                        <tr>
                          <td className="pt-2 font-medium">Category total</td>
                          <td className="pt-2 text-right font-medium tabular-nums">
                            {allocated} / {max}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </section>
              );
            })}
          </div>

          <p className="text-xs text-muted-foreground">
            Evaluations completed before a rubric version change keep the weights that were in effect when the review was
            submitted. Open any review from the list above to see your scored checkpoints for that ticket.
          </p>
        </>
      ) : null}
    </QaSectionShell>
  );
}