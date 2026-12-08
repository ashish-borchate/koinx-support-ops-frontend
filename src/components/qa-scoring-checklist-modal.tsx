import { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { LoadingBlock } from "@/components/bits";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

type CheckpointDef = { key: string; title: string; guidance: string; maxPoints: number };
type CategoryDef = { key: string; label: string; checkpoints: CheckpointDef[] };
type RubricResponse = {
  configVersion: number;
  effectiveAt: string;
  categoryMaximums: Record<string, number>;
  categories: CategoryDef[];
};

const CAT_COLORS = ["bg-sky-500", "bg-violet-500", "bg-amber-500", "bg-emerald-500"];

function parseWeightInput(raw: string): number | null {
  const n = Number(raw.trim());
  if (!Number.isFinite(n) || n < 0) return null;
  if (Math.abs(n * 100 - Math.round(n * 100)) >= 1e-9) return null;
  return n;
}

export function QaScoringChecklistModal({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { can } = useAuth();
  const qc = useQueryClient();
  const canConfigure = can("qa.rubric.configure");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [draft, setDraft] = useState<Record<string, string> | null>(null);

  const rubricQ = useQuery({
    queryKey: ["qa-checklist-rubric"],
    queryFn: () => api<RubricResponse>("/api/qa/checklist/v1/rubric"),
    enabled: open,
  });

  const categories = rubricQ.data?.categories ?? [];
  const categoryMaximums = rubricQ.data?.categoryMaximums ?? {};
  const activeKey = selectedKey ?? categories[0]?.key ?? null;
  const activeCat = categories.find((c) => c.key === activeKey);

  const weightMap = useMemo(() => {
    if (draft) return draft;
    const map: Record<string, string> = {};
    for (const cat of categories) {
      for (const cp of cat.checkpoints) map[cp.key] = String(cp.maxPoints);
    }
    return map;
  }, [draft, categories]);

  const resetDraft = useCallback(() => {
    if (!rubricQ.data) return;
    const map: Record<string, string> = {};
    for (const cat of rubricQ.data.categories) {
      for (const cp of cat.checkpoints) map[cp.key] = String(cp.maxPoints);
    }
    setDraft(map);
  }, [rubricQ.data]);

  const save = useMutation({
    mutationFn: async () => {
      const checkpointWeights: Record<string, number> = {};
      for (const cat of categories) {
        for (const cp of cat.checkpoints) {
          const parsed = parseWeightInput(weightMap[cp.key] ?? "");
          if (parsed === null) throw new Error(`Invalid weight for ${cp.title}`);
          checkpointWeights[cp.key] = parsed;
        }
      }
      for (const cat of categories) {
        const max = categoryMaximums[cat.key] ?? 0;
        let sum = 0;
        for (const cp of cat.checkpoints) sum += checkpointWeights[cp.key] ?? 0;
        if (Math.round(sum * 100) !== Math.round(max * 100)) {
          throw new Error(`${cat.label} must total ${max} points`);
        }
      }
      return api<RubricResponse>("/api/qa/checklist/v1/rubric", {
        method: "PUT",
        body: JSON.stringify({ expectedVersion: rubricQ.data!.configVersion, checkpointWeights }),
      });
    },
    onSuccess: (data) => {
      toast.success("Weightage saved");
      qc.setQueryData(["qa-checklist-rubric"], data);
      setDraft(null);
      setEditMode(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const totalMax = useMemo(
    () => categories.reduce((s, c) => s + (categoryMaximums[c.key] ?? 0), 0),
    [categories, categoryMaximums],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] w-[min(1200px,80vw)] max-w-none flex-col gap-0 overflow-hidden rounded-2xl p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 px-6 py-4 pr-14">
          <div>
            <h2 className="text-base font-semibold">Scoring checklist</h2>
            {rubricQ.data ? (
              <p className="text-xs text-muted-foreground">
                v{rubricQ.data.configVersion}
                {rubricQ.data.effectiveAt
                  ? ` · Effective ${new Date(rubricQ.data.effectiveAt).toLocaleDateString("en-IN")}`
                  : ""}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {canConfigure && !editMode ? (
              <Button type="button" size="sm" variant="outline" className="h-8" onClick={() => { resetDraft(); setEditMode(true); }}>
                Edit weightage
              </Button>
            ) : null}
            {editMode ? (
              <>
                <Button type="button" size="sm" variant="ghost" className="h-8" onClick={() => { setEditMode(false); setDraft(null); }}>
                  Cancel
                </Button>
                <Button type="button" size="sm" className="h-8" disabled={save.isPending} onClick={() => save.mutate()}>
                  Save
                </Button>
              </>
            ) : null}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {rubricQ.isLoading ? <LoadingBlock label="Loading checklist…" /> : null}
          {rubricQ.data ? (
            <>
              <div className="space-y-2">
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
                  {categories.map((cat, i) => {
                    const max = categoryMaximums[cat.key] ?? 0;
                    const pct = totalMax > 0 ? (max / totalMax) * 100 : 25;
                    return (
                      <div
                        key={cat.key}
                        className={cn(CAT_COLORS[i % CAT_COLORS.length], "h-full")}
                        style={{ width: `${pct}%` }}
                        title={`${cat.label} ${max}`}
                      />
                    );
                  })}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  {categories.map((cat, i) => (
                    <span key={cat.key} className="inline-flex items-center gap-1.5">
                      <span className={cn("size-2 rounded-sm", CAT_COLORS[i % CAT_COLORS.length])} />
                      {cat.label} {categoryMaximums[cat.key]}
                    </span>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 min-[1200px]:grid-cols-4">
                {categories.map((cat, i) => {
                  const max = categoryMaximums[cat.key] ?? 0;
                  const selected = cat.key === activeKey;
                  let allocated = 0;
                  for (const cp of cat.checkpoints) {
                    const p = parseWeightInput(weightMap[cp.key] ?? String(cp.maxPoints));
                    if (p != null) allocated += p;
                  }
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setSelectedKey(cat.key)}
                      className={cn(
                        "rounded-xl border p-3 text-left transition-colors",
                        selected ? "border-primary bg-card shadow-sm" : "border-border/60 bg-muted/20 hover:bg-muted/40",
                      )}
                    >
                      <p className="text-sm font-medium text-foreground">{cat.label}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {max} pts · {cat.checkpoints.length} checkpoints
                      </p>
                      <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-muted">
                        {cat.checkpoints.map((cp) => {
                          const pts = parseWeightInput(weightMap[cp.key] ?? String(cp.maxPoints)) ?? cp.maxPoints;
                          return (
                            <div
                              key={cp.key}
                              className={cn(CAT_COLORS[i % CAT_COLORS.length], "h-full opacity-80")}
                              style={{ width: `${max > 0 ? (pts / max) * 100 : 0}%` }}
                            />
                          );
                        })}
                      </div>
                      {editMode ? (
                        <p className={cn("mt-1 text-[11px] tabular-nums", Math.round(allocated) === max ? "text-emerald-700" : "text-amber-800")}>
                          Total {allocated.toFixed(2)}/{max}
                        </p>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              {activeCat ? (
                <div className="overflow-x-auto rounded-xl border border-border/60 bg-card">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead className="bg-muted/30 text-left text-xs text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Checkpoint</th>
                        <th className="px-3 py-2.5 font-medium">Question</th>
                        <th className="w-24 px-3 py-2.5 font-medium text-right">Max pts</th>
                        <th className="w-28 px-3 py-2.5 font-medium text-right">% of category</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeCat.checkpoints.map((cp) => {
                        const maxCat = categoryMaximums[activeCat.key] ?? 1;
                        const pts = parseWeightInput(weightMap[cp.key] ?? String(cp.maxPoints)) ?? cp.maxPoints;
                        const pct = maxCat > 0 ? Math.round((pts / maxCat) * 1000) / 10 : 0;
                        return (
                          <tr key={cp.key} className="border-t border-border/40">
                            <td className="px-4 py-2.5 align-top font-medium">{cp.title}</td>
                            <td className="px-3 py-2.5 align-top text-xs text-muted-foreground">{cp.guidance}</td>
                            <td className="px-3 py-2.5 align-top text-right tabular-nums">
                              {editMode ? (
                                <Input
                                  className="ml-auto h-8 w-20 text-right tabular-nums"
                                  value={weightMap[cp.key] ?? ""}
                                  onChange={(e) =>
                                    setDraft((prev) => ({
                                      ...(prev ?? weightMap),
                                      [cp.key]: e.target.value,
                                    }))
                                  }
                                />
                              ) : (
                                pts
                              )}
                            </td>
                            <td className="px-3 py-2.5 align-top text-right tabular-nums text-muted-foreground">{pct}%</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}