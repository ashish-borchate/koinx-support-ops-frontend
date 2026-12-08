import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { toast } from "sonner";
import { QaModuleNav } from "@/components/qa-module-nav";
import { LoadingBlock } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  configMarksTotal,
  validateScorecardConfig,
  type SeniorAgentScorecardConfig,
} from "@/lib/senior-agent-scorecard-config";

const BAND_HELP =
  "Below the lower band scores 0; between lower band and target scores proportionally; at or above target earns full section points.";

function num(v: string) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

type HistoryRow = {
  effectiveFromWeekStartIst: string;
  changeNote: string;
  createdAt: string;
  changedByName?: string;
};

function InfoTip({ text }: { text: string }) {
  return (
    <span className="inline-flex align-middle text-muted-foreground" title={text}>
      <Info className="size-3.5" aria-hidden />
      <span className="sr-only">{text}</span>
    </span>
  );
}

const inputCell = "h-8 w-[5rem] px-2 text-sm tabular-nums";

function MetricTable({
  rows,
  readOnly,
}: {
  readOnly: boolean;
  rows: Array<{
    label: string;
    max: number;
    target: number;
    lowerBand: number;
    onMax: (v: number) => void;
    onTarget: (v: number) => void;
    onLower: (v: number) => void;
  }>;
}) {
  return (
    <div className="overflow-x-auto -mx-1 px-1">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            <th className="pb-2 font-medium">Metric</th>
            <th className="pb-2 font-medium w-[5.5rem]">Max</th>
            <th className="pb-2 font-medium w-[5.5rem]">Target %</th>
            <th className="pb-2 font-medium w-[5.5rem]">Lower %</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-t border-border/40">
              <td className="py-2 pr-2 text-xs font-medium">{row.label}</td>
              <td className="py-2">
                <Input
                  type="number"
                  className={inputCell}
                  value={row.max}
                  disabled={readOnly}
                  onChange={(e) => row.onMax(num(e.target.value))}
                />
              </td>
              <td className="py-2">
                <Input
                  type="number"
                  className={inputCell}
                  value={row.target}
                  disabled={readOnly}
                  onChange={(e) => row.onTarget(num(e.target.value))}
                />
              </td>
              <td className="py-2">
                <Input
                  type="number"
                  className={inputCell}
                  value={row.lowerBand}
                  disabled={readOnly}
                  onChange={(e) => row.onLower(num(e.target.value))}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type AgentRosterRow = { id: string; name: string; isSupportAgent: boolean };

function SupportAgentsRoster({ readOnly }: { readOnly: boolean }) {
  const qc = useQueryClient();
  const agentsQ = useQuery({
    queryKey: ["support-agents-roster"],
    queryFn: () => api<{ agents: AgentRosterRow[] }>("/api/senior-agent-scorecard/support-agents"),
  });
  const [pending, setPending] = useState<Record<string, boolean>>({});
  useEffect(() => {
    const map: Record<string, boolean> = {};
    for (const a of agentsQ.data?.agents ?? []) map[a.id] = a.isSupportAgent;
    setPending(map);
  }, [agentsQ.data]);
  const save = useMutation({
    mutationFn: () => {
      const updates = Object.entries(pending).map(([userId, isSupportAgent]) => ({ userId, isSupportAgent }));
      return api("/api/senior-agent-scorecard/support-agents", { method: "PATCH", body: JSON.stringify({ updates }) });
    },
    onSuccess: () => {
      toast.success("Support agent scope saved");
      void qc.invalidateQueries({ queryKey: ["support-agents-roster"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const inScope = Object.values(pending).filter(Boolean).length;
  const targetReviews = inScope * 8;
  return (
    <section className="rounded-lg border bg-card p-4 space-y-3 min-[1200px]:col-span-2">
      <div className="flex items-center gap-2">
        <h2 className="font-medium">Support agent scope</h2>
        <InfoTip text="Excluded agents are omitted from QA coverage, guide audits, callbacks, KPI agent lists, and scorecard team counts." />
      </div>
      <p className="text-xs text-muted-foreground">
        In scope: {inScope} agents · weekly coverage target ≈ {inScope} × 8 = {targetReviews} reviews
      </p>
      {agentsQ.isLoading ? <LoadingBlock label="Loading agents…" /> : null}
      <ul className="space-y-1 text-sm max-h-64 overflow-y-auto">
        {(agentsQ.data?.agents ?? []).map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-2 border-b border-border/30 py-1.5">
            <span>{a.name}</span>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={pending[a.id] ?? a.isSupportAgent}
                disabled={readOnly}
                onChange={(e) => setPending((prev) => ({ ...prev, [a.id]: e.target.checked }))}
              />
              Support agent
            </label>
          </li>
        ))}
      </ul>
      {!readOnly ? (
        <Button type="button" size="sm" disabled={save.isPending} onClick={() => save.mutate()}>
          Save roster
        </Button>
      ) : null}
    </section>
  );
}

export function SeniorAgentScorecardSettingsPage() {
  const { readOnly, can } = useAuth();
  const qc = useQueryClient();
  const configQ = useQuery({
    queryKey: ["sr-scorecard-config"],
    queryFn: () => api<{ config: SeniorAgentScorecardConfig }>("/api/senior-agent-scorecard/config"),
  });
  const historyQ = useQuery({
    queryKey: ["sr-scorecard-config-history"],
    queryFn: () => api<{ history: HistoryRow[] }>("/api/senior-agent-scorecard/config/history"),
  });
  const [config, setConfig] = useState<SeniorAgentScorecardConfig | null>(null);
  const [changeNote, setChangeNote] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [rawJson, setRawJson] = useState("");

  useEffect(() => {
    if (configQ.data?.config && !config) {
      setConfig(structuredClone(configQ.data.config));
      setRawJson(JSON.stringify(configQ.data.config, null, 2));
    }
  }, [configQ.data, config]);

  const validationError = useMemo(() => (config ? validateScorecardConfig(config) : "Loading…"), [config]);
  const total = config ? configMarksTotal(config) : 0;
  const canSave = !readOnly && total === 100 && !validationError;

  const save = useMutation({
    mutationFn: () => {
      const payload = advancedOpen ? (JSON.parse(rawJson) as SeniorAgentScorecardConfig) : config!;
      return api("/api/senior-agent-scorecard/config", {
        method: "POST",
        body: JSON.stringify({ config: payload, changeNote }),
      });
    },
    onSuccess: () => {
      toast.success("Config saved — applies from next IST week");
      void qc.invalidateQueries({ queryKey: ["sr-scorecard-config"] });
      void qc.invalidateQueries({ queryKey: ["sr-scorecard-config-history"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (configQ.isLoading || !config) return <LoadingBlock page label="Loading config…" />;

  const s = config.sections;

  return (
    <div className="space-y-6 w-full max-w-none">
      <QaModuleNav />
      <div className="sticky top-0 z-20 -mx-1 border-b border-border/60 bg-background/95 px-1 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">Sr Agent QA Metric</h1>
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              Total marks = 100 · effective next IST week
              <InfoTip text="Finalised weeks keep their snapshot. Band scoring: below lower = 0; between lower and target = proportional; at/above target = full section marks." />
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <p className={cnTotal(total)}>
              Total: <strong>{total}</strong>/100
            </p>
            <Button asChild variant="outline" size="sm">
              <Link to="/qa/sr-agent-scorecard">Back</Link>
            </Button>
            {!readOnly ? (
              <Button type="button" size="sm" onClick={() => save.mutate()} disabled={!canSave || save.isPending}>
                Save
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="grid gap-4 min-[1200px]:grid-cols-2">
      <section className="rounded-lg border bg-card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="font-medium">Team KPI</h2>
          <InfoTip text={BAND_HELP} />
        </div>
        <MetricTable
          readOnly={readOnly}
          rows={[
            {
              label: "Team weekly KPI composite",
              max: s.teamKpi.max,
              target: s.teamKpi.target,
              lowerBand: s.teamKpi.lowerBand,
              onMax: (v) => setConfig({ ...config, sections: { ...s, teamKpi: { ...s.teamKpi, max: v } } }),
              onTarget: (v) => setConfig({ ...config, sections: { ...s, teamKpi: { ...s.teamKpi, target: v } } }),
              onLower: (v) => setConfig({ ...config, sections: { ...s, teamKpi: { ...s.teamKpi, lowerBand: v } } }),
            },
          ]}
        />
      </section>

      <section className="rounded-lg border bg-card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="font-medium">Calls</h2>
          <InfoTip text={BAND_HELP} />
        </div>
        <MetricTable
          readOnly={readOnly}
          rows={[
            {
              label: "Inbound pickup rate",
              max: s.calls.inbound.max,
              target: s.calls.inbound.target,
              lowerBand: s.calls.inbound.lowerBand,
              onMax: (v) =>
                setConfig({
                  ...config,
                  sections: { ...s, calls: { ...s.calls, inbound: { ...s.calls.inbound, max: v } } },
                }),
              onTarget: (v) =>
                setConfig({
                  ...config,
                  sections: { ...s, calls: { ...s.calls, inbound: { ...s.calls.inbound, target: v } } },
                }),
              onLower: (v) =>
                setConfig({
                  ...config,
                  sections: { ...s, calls: { ...s.calls, inbound: { ...s.calls.inbound, lowerBand: v } } },
                }),
            },
            {
              label: "Callback rate (excl. customer reconnected)",
              max: s.calls.callback.max,
              target: s.calls.callback.target,
              lowerBand: s.calls.callback.lowerBand,
              onMax: (v) =>
                setConfig({
                  ...config,
                  sections: { ...s, calls: { ...s.calls, callback: { ...s.calls.callback, max: v } } },
                }),
              onTarget: (v) =>
                setConfig({
                  ...config,
                  sections: { ...s, calls: { ...s.calls, callback: { ...s.calls.callback, target: v } } },
                }),
              onLower: (v) =>
                setConfig({
                  ...config,
                  sections: { ...s, calls: { ...s.calls, callback: { ...s.calls.callback, lowerBand: v } } },
                }),
            },
          ]}
        />
      </section>

      <section className="rounded-lg border bg-card p-4 space-y-3">
        <h2 className="font-medium">QA coverage</h2>
        <Label className="text-xs">Section max marks</Label>
        <Input
          type="number"
          className="max-w-[8rem]"
          value={s.qaCoverage.max}
          disabled={readOnly}
          onChange={(e) =>
            setConfig({
              ...config,
              sections: { ...s, qaCoverage: { ...s.qaCoverage, max: num(e.target.value) } },
            })
          }
        />
        <div className="grid gap-2 sm:grid-cols-3">
          <div>
            <Label className="text-xs">Reviews per agent — max marks</Label>
            <Input
              type="number"
              value={s.qaCoverage.reviewsPerAgent.max}
              disabled={readOnly}
              onChange={(e) =>
                setConfig({
                  ...config,
                  sections: {
                    ...s,
                    qaCoverage: {
                      ...s.qaCoverage,
                      reviewsPerAgent: { ...s.qaCoverage.reviewsPerAgent, max: num(e.target.value) },
                    },
                  },
                })
              }
            />
          </div>
          <div>
            <Label className="text-xs">Target reviews / agent / week</Label>
            <Input
              type="number"
              value={s.qaCoverage.reviewsPerAgent.target}
              disabled={readOnly}
              onChange={(e) =>
                setConfig({
                  ...config,
                  sections: {
                    ...s,
                    qaCoverage: {
                      ...s.qaCoverage,
                      reviewsPerAgent: { ...s.qaCoverage.reviewsPerAgent, target: num(e.target.value) },
                    },
                  },
                })
              }
            />
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-3 border-b border-border/40 pb-3">
          <div>
            <Label className="text-xs">Spread rule — max marks</Label>
            <Input
              type="number"
              value={s.qaCoverage.spread.max}
              disabled={readOnly}
              onChange={(e) =>
                setConfig({
                  ...config,
                  sections: {
                    ...s,
                    qaCoverage: { ...s.qaCoverage, spread: { ...s.qaCoverage.spread, max: num(e.target.value) } },
                  },
                })
              }
            />
          </div>
          <div>
            <Label className="text-xs">Min reviews per active agent</Label>
            <Input
              type="number"
              value={s.qaCoverage.spread.minPerAgent}
              disabled={readOnly}
              onChange={(e) =>
                setConfig({
                  ...config,
                  sections: {
                    ...s,
                    qaCoverage: {
                      ...s.qaCoverage,
                      spread: { ...s.qaCoverage.spread, minPerAgent: num(e.target.value) },
                    },
                  },
                })
              }
            />
          </div>
          <div>
            <Label className="text-xs">Deduct per agent below min</Label>
            <Input
              type="number"
              value={s.qaCoverage.spread.deductPerAgentBelow}
              disabled={readOnly}
              onChange={(e) =>
                setConfig({
                  ...config,
                  sections: {
                    ...s,
                    qaCoverage: {
                      ...s.qaCoverage,
                      spread: { ...s.qaCoverage.spread, deductPerAgentBelow: num(e.target.value) },
                    },
                  },
                })
              }
            />
          </div>
        </div>
        <MetricTable
          readOnly={readOnly}
          rows={[
            {
              label: "Daily guide audits on time",
              max: s.qaCoverage.guideOnTime.max,
              target: s.qaCoverage.guideOnTime.target,
              lowerBand: s.qaCoverage.guideOnTime.lowerBand,
              onMax: (v) =>
                setConfig({
                  ...config,
                  sections: {
                    ...s,
                    qaCoverage: { ...s.qaCoverage, guideOnTime: { ...s.qaCoverage.guideOnTime, max: v } },
                  },
                }),
              onTarget: (v) =>
                setConfig({
                  ...config,
                  sections: {
                    ...s,
                    qaCoverage: { ...s.qaCoverage, guideOnTime: { ...s.qaCoverage.guideOnTime, target: v } },
                  },
                }),
              onLower: (v) =>
                setConfig({
                  ...config,
                  sections: {
                    ...s,
                    qaCoverage: { ...s.qaCoverage, guideOnTime: { ...s.qaCoverage.guideOnTime, lowerBand: v } },
                  },
                }),
            },
          ]}
        />
      </section>

      <section className="rounded-lg border bg-card p-4 space-y-3">
        <h2 className="font-medium">Random audit &amp; appeals</h2>
        <Label className="text-xs">Section max marks (starting score before deductions)</Label>
        <Input
          type="number"
          className="max-w-[8rem]"
          value={s.randomAuditAppeals.max}
          disabled={readOnly}
          onChange={(e) =>
            setConfig({
              ...config,
              sections: { ...s, randomAuditAppeals: { ...s.randomAuditAppeals, max: num(e.target.value) } },
            })
          }
        />
        <DeductionField label="Random audit minor" value={s.randomAuditAppeals.randomAuditMinor} readOnly={readOnly} onChange={(v) => patchRandom(config, setConfig, { randomAuditMinor: v })} />
        <DeductionField label="Random audit major" value={s.randomAuditAppeals.randomAuditMajor} readOnly={readOnly} onChange={(v) => patchRandom(config, setConfig, { randomAuditMajor: v })} />
        <DeductionField label="Appeal overturned after Senior rejection" value={s.randomAuditAppeals.appealOverturn} readOnly={readOnly} onChange={(v) => patchRandom(config, setConfig, { appealOverturn: v })} />
        <DeductionField label="Missed catch minor" value={s.randomAuditAppeals.missedCatchMinor} readOnly={readOnly} onChange={(v) => patchRandom(config, setConfig, { missedCatchMinor: v })} />
        <DeductionField label="Missed catch major" value={s.randomAuditAppeals.missedCatchMajor} readOnly={readOnly} onChange={(v) => patchRandom(config, setConfig, { missedCatchMajor: v })} />
      </section>

      <section className="rounded-lg border bg-card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="font-medium">DSAT &amp; coaching</h2>
          <InfoTip text={BAND_HELP} />
        </div>
        <MetricTable
          readOnly={readOnly}
          rows={[
            {
              label: "Average on-time % (3 clocks)",
              max: s.dsatCoaching.max,
              target: s.dsatCoaching.target,
              lowerBand: s.dsatCoaching.lowerBand,
              onMax: (v) => setConfig({ ...config, sections: { ...s, dsatCoaching: { ...s.dsatCoaching, max: v } } }),
              onTarget: (v) =>
                setConfig({ ...config, sections: { ...s, dsatCoaching: { ...s.dsatCoaching, target: v } } }),
              onLower: (v) =>
                setConfig({ ...config, sections: { ...s, dsatCoaching: { ...s.dsatCoaching, lowerBand: v } } }),
            },
          ]}
        />
      </section>

      {can("senior_agent_scorecard.configure") ? <SupportAgentsRoster readOnly={readOnly} /> : null}
      </div>

      {validationError ? <p className="text-sm text-destructive">{validationError}</p> : null}

      <div className="space-y-2">
        <Label>Change note</Label>
        <Input value={changeNote} onChange={(e) => setChangeNote(e.target.value)} disabled={readOnly} />
      </div>

      {can("senior_agent_scorecard.configure") ? (
        <div className="space-y-2">
          <button
            type="button"
            className="text-sm text-primary hover:underline"
            onClick={() => setAdvancedOpen((o) => !o)}
          >
            {advancedOpen ? "Hide" : "Show"} advanced JSON
          </button>
          {advancedOpen ? (
            <Textarea
              className="font-mono text-xs min-h-[16rem]"
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
              disabled={readOnly}
            />
          ) : null}
        </div>
      ) : null}

      <section>
        <h3 className="text-sm font-semibold mb-2">Change history</h3>
        <ul className="text-sm space-y-2">
          {(historyQ.data?.history ?? []).map((h, i) => (
            <li key={i} className="border-b border-border/40 pb-2 text-muted-foreground">
              <span className="font-medium text-foreground">
                Effective week {h.effectiveFromWeekStartIst}
              </span>
              {h.changedByName ? ` · ${h.changedByName}` : null}
              {h.createdAt ? ` · ${new Date(h.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}` : null}
              <br />
              {h.changeNote || "(no note)"}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function cnTotal(total: number) {
  return total === 100 ? "text-sm text-emerald-700" : "text-sm text-destructive";
}

function DeductionField({
  label,
  value,
  onChange,
  readOnly,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  readOnly: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-sm">{label}</span>
      <Input
        type="number"
        className="w-24"
        value={value}
        disabled={readOnly}
        onChange={(e) => onChange(num(e.target.value))}
      />
    </div>
  );
}

function patchRandom(
  config: SeniorAgentScorecardConfig,
  setConfig: (c: SeniorAgentScorecardConfig) => void,
  patch: Partial<SeniorAgentScorecardConfig["sections"]["randomAuditAppeals"]>,
) {
  const s = config.sections;
  setConfig({
    ...config,
    sections: { ...s, randomAuditAppeals: { ...s.randomAuditAppeals, ...patch } },
  });
}