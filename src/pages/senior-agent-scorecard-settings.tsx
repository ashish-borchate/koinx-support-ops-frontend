import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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

function MetricRow({
  label,
  max,
  target,
  lowerBand,
  onMax,
  onTarget,
  onLower,
  readOnly,
}: {
  label: string;
  max: number;
  target: number;
  lowerBand: number;
  onMax: (v: number) => void;
  onTarget: (v: number) => void;
  onLower: (v: number) => void;
  readOnly: boolean;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-4 items-end border-b border-border/40 pb-3">
      <span className="text-sm font-medium sm:col-span-1">{label}</span>
      <div>
        <Label className="text-xs">Max marks</Label>
        <Input type="number" value={max} disabled={readOnly} onChange={(e) => onMax(num(e.target.value))} />
      </div>
      <div>
        <Label className="text-xs">Target %</Label>
        <Input type="number" value={target} disabled={readOnly} onChange={(e) => onTarget(num(e.target.value))} />
      </div>
      <div>
        <Label className="text-xs">Lower band %</Label>
        <Input type="number" value={lowerBand} disabled={readOnly} onChange={(e) => onLower(num(e.target.value))} />
      </div>
    </div>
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
    <div className="space-y-6 max-w-3xl">
      <QaModuleNav />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Sr Agent QA Metric</h1>
        <Button asChild variant="outline" size="sm">
          <Link to="/qa/sr-agent-scorecard">Back to scorecard</Link>
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        Total marks across sections must equal 100. Changes apply from the next IST week only; finalised weeks keep their
        snapshot.
      </p>
      <p className={cnTotal(total)}>
        Total: <strong>{total}</strong> / 100
      </p>

      <section className="rounded-lg border bg-card p-4 space-y-3">
        <h2 className="font-medium">Team KPI</h2>
        <Label className="text-xs">Section max marks</Label>
        <Input
          type="number"
          className="max-w-[8rem]"
          value={s.teamKpi.max}
          disabled={readOnly}
          onChange={(e) =>
            setConfig({
              ...config,
              sections: { ...s, teamKpi: { ...s.teamKpi, max: num(e.target.value) } },
            })
          }
        />
        <MetricRow
          label="Team weekly KPI composite"
          max={s.teamKpi.max}
          target={s.teamKpi.target}
          lowerBand={s.teamKpi.lowerBand}
          readOnly={readOnly}
          onMax={(v) => setConfig({ ...config, sections: { ...s, teamKpi: { ...s.teamKpi, max: v } } })}
          onTarget={(v) => setConfig({ ...config, sections: { ...s, teamKpi: { ...s.teamKpi, target: v } } })}
          onLower={(v) => setConfig({ ...config, sections: { ...s, teamKpi: { ...s.teamKpi, lowerBand: v } } })}
        />
        <p className="text-xs text-muted-foreground">{BAND_HELP}</p>
      </section>

      <section className="rounded-lg border bg-card p-4 space-y-3">
        <h2 className="font-medium">Calls</h2>
        <Label className="text-xs">Section max marks</Label>
        <Input
          type="number"
          className="max-w-[8rem]"
          value={s.calls.max}
          disabled={readOnly}
          onChange={(e) =>
            setConfig({ ...config, sections: { ...s, calls: { ...s.calls, max: num(e.target.value) } } })
          }
        />
        <MetricRow
          label="Inbound pickup rate"
          max={s.calls.inbound.max}
          target={s.calls.inbound.target}
          lowerBand={s.calls.inbound.lowerBand}
          readOnly={readOnly}
          onMax={(v) =>
            setConfig({
              ...config,
              sections: { ...s, calls: { ...s.calls, inbound: { ...s.calls.inbound, max: v } } },
            })
          }
          onTarget={(v) =>
            setConfig({
              ...config,
              sections: { ...s, calls: { ...s.calls, inbound: { ...s.calls.inbound, target: v } } },
            })
          }
          onLower={(v) =>
            setConfig({
              ...config,
              sections: { ...s, calls: { ...s.calls, inbound: { ...s.calls.inbound, lowerBand: v } } },
            })
          }
        />
        <MetricRow
          label="Callback rate (excludes customer reconnected)"
          max={s.calls.callback.max}
          target={s.calls.callback.target}
          lowerBand={s.calls.callback.lowerBand}
          readOnly={readOnly}
          onMax={(v) =>
            setConfig({
              ...config,
              sections: { ...s, calls: { ...s.calls, callback: { ...s.calls.callback, max: v } } },
            })
          }
          onTarget={(v) =>
            setConfig({
              ...config,
              sections: { ...s, calls: { ...s.calls, callback: { ...s.calls.callback, target: v } } },
            })
          }
          onLower={(v) =>
            setConfig({
              ...config,
              sections: { ...s, calls: { ...s.calls, callback: { ...s.calls.callback, lowerBand: v } } },
            })
          }
        />
        <p className="text-xs text-muted-foreground">{BAND_HELP}</p>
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
        <MetricRow
          label="Daily guide audits on time"
          max={s.qaCoverage.guideOnTime.max}
          target={s.qaCoverage.guideOnTime.target}
          lowerBand={s.qaCoverage.guideOnTime.lowerBand}
          readOnly={readOnly}
          onMax={(v) =>
            setConfig({
              ...config,
              sections: {
                ...s,
                qaCoverage: { ...s.qaCoverage, guideOnTime: { ...s.qaCoverage.guideOnTime, max: v } },
              },
            })
          }
          onTarget={(v) =>
            setConfig({
              ...config,
              sections: {
                ...s,
                qaCoverage: { ...s.qaCoverage, guideOnTime: { ...s.qaCoverage.guideOnTime, target: v } },
              },
            })
          }
          onLower={(v) =>
            setConfig({
              ...config,
              sections: {
                ...s,
                qaCoverage: { ...s.qaCoverage, guideOnTime: { ...s.qaCoverage.guideOnTime, lowerBand: v } },
              },
            })
          }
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
        <h2 className="font-medium">DSAT &amp; coaching</h2>
        <MetricRow
          label="Average on-time % (3 clocks)"
          max={s.dsatCoaching.max}
          target={s.dsatCoaching.target}
          lowerBand={s.dsatCoaching.lowerBand}
          readOnly={readOnly}
          onMax={(v) => setConfig({ ...config, sections: { ...s, dsatCoaching: { ...s.dsatCoaching, max: v } } })}
          onTarget={(v) => setConfig({ ...config, sections: { ...s, dsatCoaching: { ...s.dsatCoaching, target: v } } })}
          onLower={(v) => setConfig({ ...config, sections: { ...s, dsatCoaching: { ...s.dsatCoaching, lowerBand: v } } })}
        />
        <p className="text-xs text-muted-foreground">{BAND_HELP}</p>
      </section>

      {validationError ? <p className="text-sm text-destructive">{validationError}</p> : null}

      <div className="space-y-2">
        <Label>Change note</Label>
        <Input value={changeNote} onChange={(e) => setChangeNote(e.target.value)} disabled={readOnly} />
      </div>

      {!readOnly ? (
        <Button type="button" onClick={() => save.mutate()} disabled={!canSave || save.isPending}>
          Save for next week
        </Button>
      ) : null}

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