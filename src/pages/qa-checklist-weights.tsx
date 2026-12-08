import { useCallback, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { QaModuleNav, useQaModuleNav } from "@/components/qa-module-nav";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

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

type HistoryRow = {
  fromVersion: number;
  toVersion: number;
  changedByName: string;
  changedByRoleKey: string;
  changedAt: string;
  changedWeights: Array<{
    categoryKey: string;
  categoryLabel: string;
    checkpointKey: string;
    title: string;
    from: number;
    to: number;
  }>;
};

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function isValidPoints2dp(value: number) {
  return Math.abs(value * 100 - Math.round(value * 100)) < 1e-9;
}

function parseWeightInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0 || !isValidPoints2dp(n)) return null;
  return n;
}

function categoryTotals(
  categories: CategoryDef[],
  weights: Record<string, string>,
  categoryMaximums: Record<string, number>,
) {
  return categories.map((cat) => {
    const max = categoryMaximums[cat.key] ?? 0;
    let allocated = 0;
    let valid = true;
    let hasNegativeParse = false;
    for (const cp of cat.checkpoints) {
      const parsed = parseWeightInput(weights[cp.key] ?? String(cp.maxPoints));
      if (parsed === null) {
        valid = false;
        const n = Number(weights[cp.key]);
        if (Number.isFinite(n) && n < 0) hasNegativeParse = true;
      } else {
        allocated += parsed;
      }
    }
    allocated = round2(allocated);
    const delta = round2(max - allocated);
    const matches = valid && delta === 0;
    return { key: cat.key, max, allocated, delta, valid, matches, hasNegativeParse };
  });
}

export function QaChecklistWeightsPage({ embed = false }: { embed?: boolean } = {}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { can } = useAuth();
  const { showNav } = useQaModuleNav();
  const canConfigure = can("qa.rubric.configure");

  const rubricQuery = useQuery({
    queryKey: ["qa-checklist-rubric"],
    queryFn: () => api<RubricResponse>("/api/qa/checklist/v1/rubric"),
    enabled: canConfigure,
  });

  const historyQuery = useQuery({
    queryKey: ["qa-checklist-rubric-history"],
    queryFn: () => api<{ history: HistoryRow[] }>("/api/qa/checklist/v1/rubric/history?limit=15"),
    enabled: canConfigure,
  });

  const [weights, setWeights] = useState<Record<string, string> | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [concurrencyMsg, setConcurrencyMsg] = useState<string | null>(null);

  const categories = rubricQuery.data?.categories ?? [];
  const categoryMaximums = rubricQuery.data?.categoryMaximums ?? {};
  const configVersion = rubricQuery.data?.configVersion ?? 0;

  const effectiveWeights = useMemo(() => {
    if (weights) return weights;
    const map: Record<string, string> = {};
    for (const cat of categories) {
      for (const cp of cat.checkpoints) map[cp.key] = String(cp.maxPoints);
    }
    return map;
  }, [weights, categories]);

  const totals = useMemo(
    () => categoryTotals(categories, effectiveWeights, categoryMaximums),
    [categories, effectiveWeights, categoryMaximums],
  );

  const formValid = totals.length > 0 && totals.every((t) => t.matches);

  const resetFromServer = useCallback((data: RubricResponse) => {
    const map: Record<string, string> = {};
    for (const cat of data.categories) {
      for (const cp of cat.checkpoints) map[cp.key] = String(cp.maxPoints);
    }
    setWeights(map);
    setConcurrencyMsg(null);
  }, []);

  if (!canConfigure) {
    return (
      <div className="space-y-4">
        <PageHeader title="QA checklist weights" description="Checkpoint weight configuration." />
        <p className="text-sm text-muted-foreground">You do not have permission to configure QA checklist weights.</p>
        <Button variant="outline" asChild>
          <Link to="/qa">Back to QA</Link>
        </Button>
      </div>
    );
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const checkpointWeights: Record<string, number> = {};
      for (const cat of categories) {
        for (const cp of cat.checkpoints) {
          const parsed = parseWeightInput(effectiveWeights[cp.key] ?? "");
          if (parsed === null) throw new Error(`Invalid weight for ${cp.title}`);
          checkpointWeights[cp.key] = parsed;
        }
      }
      return api<RubricResponse>("/api/qa/checklist/v1/rubric", {
        method: "PUT",
        body: JSON.stringify({ expectedVersion: configVersion, checkpointWeights }),
      });
    },
    onSuccess: (data) => {
      setConfirmOpen(false);
      queryClient.setQueryData(["qa-checklist-rubric"], data);
      resetFromServer(data);
      void queryClient.invalidateQueries({ queryKey: ["qa-checklist-rubric-history"] });
      void queryClient.invalidateQueries({ queryKey: ["qa", "checklist", "definition"] });
    },
    onError: (err: unknown) => {
      setConfirmOpen(false);
      if (err instanceof ApiError && err.status === 409) {
        setConcurrencyMsg(err.message || "Configuration changed. Reload the latest weights before saving.");
      }
    },
  });

  return (
    <div className={cn("space-y-5", embed && "min-w-[52rem] max-w-full")}>
      {embed ? null : (
        <PageHeader
          title="Manage QA Checklist Weights"
          description="Category maximums are fixed at 40 / 30 / 10 / 20 (100 total). Redistribute points between checkpoints within each category only."
          className="mb-2"
        />
      )}
      {showNav && !embed ? <QaModuleNav /> : null}

      {concurrencyMsg ? (
        <div className="rounded-md border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-100">
          {concurrencyMsg}{" "}
          <button
            type="button"
            className="font-medium underline"
            onClick={() => {
              void rubricQuery.refetch().then((r) => {
                if (r.data) resetFromServer(r.data);
              });
            }}
          >
            Reload configuration
          </button>
        </div>
      ) : null}

      {rubricQuery.isLoading ? <LoadingBlock label="Loading rubric" /> : null}
      {rubricQuery.isError ? <ErrorBlock message="Could not load checklist rubric." /> : null}

      {rubricQuery.data ? (
        <>
          <p className="text-sm text-muted-foreground">
            Current rubric version: <span className="font-medium text-foreground">v{rubricQuery.data.configVersion}</span>
            {" · "}
            Engine {rubricQuery.data.checklistEngineVersion}
          </p>

          <div className="space-y-6">
            {categories.map((cat) => {
              const summary = totals.find((t) => t.key === cat.key);
              const max = categoryMaximums[cat.key] ?? 0;
              const allocated = summary?.allocated ?? 0;
              const delta = summary?.delta ?? max;
              const catValid = summary?.matches ?? false;
              return (
                <section key={cat.key} className="rounded-lg border border-border/80 bg-card/50 p-4 shadow-sm">
                  <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="text-base font-semibold">
                      {cat.label} — {max} points
                    </h2>
                    <p
                      className={cn(
                        "text-sm",
                        catValid ? "text-emerald-700 dark:text-emerald-300" : "text-amber-700 dark:text-amber-300",
                      )}
                    >
                      {summary && !summary.valid
                        ? "Enter valid non-negative numbers (up to 2 decimal places) for every checkpoint."
                        : delta === 0
                          ? `Category maximum: ${max} · Allocated: ${allocated} · Valid`
                          : delta > 0
                            ? `Category maximum: ${max} · Allocated: ${allocated} · Remaining: ${delta}`
                            : `Category maximum: ${max} · Allocated: ${allocated} · Exceeded by: ${Math.abs(delta)}`}
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[32rem] text-sm">
                      <thead>
                        <tr className="border-b text-left text-muted-foreground">
                          <th className="pb-2 pr-3 font-medium">Checkpoint</th>
                          <th className="w-28 pb-2 font-medium">Points</th>
                        </tr>
                      </thead>
                      <tbody>
                        {cat.checkpoints.map((cp) => (
                          <tr key={cp.key} className="border-b border-border/40 last:border-0">
                            <td className="py-2 pr-3 align-top">
                              <div className="font-medium">{cp.title}</div>
                              <div className="text-xs text-muted-foreground">{cp.guidance}</div>
                            </td>
                            <td className="py-2 align-top">
                              <Input
                                className="h-8 w-24 tabular-nums"
                                inputMode="decimal"
                                aria-label={`Points for ${cp.title}`}
                                value={effectiveWeights[cp.key] ?? ""}
                                onChange={(e) =>
                                  setWeights((prev) => ({
                                    ...(prev ?? effectiveWeights),
                                    [cp.key]: e.target.value,
                                  }))
                                }
                              />
                            </td>
                          </tr>
                        ))}
                        <tr>
                          <td className="pt-2 font-medium">Total</td>
                          <td className="pt-2 font-medium tabular-nums">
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

          <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-4">
            <Button type="button" disabled={!formValid || saveMutation.isPending} onClick={() => setConfirmOpen(true)}>
              Save changes
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (rubricQuery.data) resetFromServer(rubricQuery.data);
                else navigate("/qa");
              }}
            >
              Cancel
            </Button>
            {!formValid ? (
              <span className="text-sm text-muted-foreground">Fix all category totals before saving.</span>
            ) : (
              <span className="text-sm text-emerald-700 dark:text-emerald-300">All categories valid — ready to save.</span>
            )}
          </div>

          <section className="space-y-3 pt-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Configuration history</h2>
            {historyQuery.isLoading ? <LoadingBlock label="History" /> : null}
            {historyQuery.data?.history.length === 0 ? (
              <p className="text-sm text-muted-foreground">No changes recorded yet.</p>
            ) : (
              <ul className="space-y-3 text-sm">
                {historyQuery.data?.history.map((row) => (
                  <li key={row.toVersion} className="rounded-md border border-border/60 bg-muted/20 px-3 py-2">
                    <p className="font-medium">
                      v{row.fromVersion} → v{row.toVersion} · {row.changedByName} ({row.changedByRoleKey}) ·{" "}
                      {new Date(row.changedAt).toLocaleString()}
                    </p>
                    {row.changedWeights.length > 0 ? (
                      <ul className="mt-1 list-inside list-disc text-muted-foreground">
                        {row.changedWeights.map((c) => (
                          <li key={c.checkpointKey}>
                            {c.categoryLabel} — {c.title}: {c.from} → {c.to}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-muted-foreground">No checkpoint weight changes recorded.</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Apply new checklist weights?</DialogTitle>
            <DialogDescription>
              This creates rubric version v{configVersion + 1}. Only new QA evaluations will use these weights. Existing
              evaluations keep their original snapshot.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setConfirmOpen(false)}>
              Back
            </Button>
            <Button type="button" disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              Confirm and save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}