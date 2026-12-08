import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { LoadingBlock } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import {
  addDays,
  currentWeekStart,
  formatMonth,
  formatWeekPickerLabel,
  monthKey,
  recentMonths,
  recentWeeks,
} from "@/lib/format";
import { PeriodStepper } from "@/components/period-stepper";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SeniorAgentScorecardSectionDrawer } from "@/components/senior-agent-scorecard-section-drawer";
import { SECTION_DISPLAY_LABELS, sectionPlainSummary, type ScorecardSection } from "@/lib/senior-agent-scorecard-format";

type Section = ScorecardSection & { metricLabel?: string; lowerBand?: number | null };

type Deduction = {
  sectionKey?: string;
  label: string;
  points: number;
  at: string;
  sourceUrl?: string;
  reasonCode: string;
};

type TrackedPanel = {
  escalationRatePct?: number | null;
  knowledgeGapsRaised?: number;
  teamAvgQaScore?: number | null;
  teamAvgQaScoreTrend?: Array<{ weekStartIst: string; avgScore: number | null }>;
};

type Scorecard = {
  seniorUserId: string;
  seniorUserName: string;
  weekStartIst: string;
  status: string;
  totalScore: number;
  sections: Section[];
  deductions: Deduction[];
  trackedPanel?: TrackedPanel;
  disputeComment?: string;
};

type ViewMode = "weekly" | "monthly";

function formatDeductionDate(at: string) {
  try {
    return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(
      new Date(at),
    );
  } catch {
    return at;
  }
}

export function SeniorAgentScorecardPanel({
  mode,
  settingsHref = "/qa/sr-agent-scorecard/settings",
}: {
  mode: "own" | "team";
  settingsHref?: string;
}) {
  const { can, effective, readOnly } = useAuth();
  const qc = useQueryClient();
  const weeks = useMemo(() => [...recentWeeks()].reverse(), []);
  const months = useMemo(() => [...recentMonths()].reverse(), []);
  const [viewMode, setViewMode] = useState<ViewMode>("weekly");
  const [week, setWeek] = useState(() => currentWeekStart());
  const [month, setMonth] = useState(() => monthKey());
  const [missedCatchOpen, setMissedCatchOpen] = useState(false);
  const [seniorUserId, setSeniorUserId] = useState("");
  const [disputeComment, setDisputeComment] = useState("");
  const [resolveNote, setResolveNote] = useState("");
  const [adjSection, setAdjSection] = useState("team_kpi");
  const [adjDelta, setAdjDelta] = useState("0");
  const [adjReason, setAdjReason] = useState("");
  const [missAgentId, setMissAgentId] = useState("");
  const [missSeverity, setMissSeverity] = useState<"minor" | "major">("minor");
  const [missNote, setMissNote] = useState("");
  const [missTicket, setMissTicket] = useState("");
  const [drawerSection, setDrawerSection] = useState<string | null>(null);
  const canTeam = mode === "team";
  const canManage = mode === "team" && can("senior_agent_scorecard.manage") && !readOnly;

  const subjectsQ = useQuery({
    queryKey: ["sr-scorecard-subjects"],
    queryFn: () => api<{ subjects: Array<{ id: string; name: string }> }>("/api/senior-agent-scorecard/subjects"),
  });

  const agentsQ = useQuery({
    queryKey: ["users"],
    queryFn: () => api<{ users: Array<{ id: string; name: string; qaSubject?: boolean }> }>("/api/users"),
    enabled: canManage,
  });

  const effectiveSenior =
    mode === "own"
      ? effective?.id ?? ""
      : seniorUserId || subjectsQ.data?.subjects[0]?.id || "";

  const cardQ = useQuery({
    queryKey: ["sr-scorecard", effectiveSenior, week],
    queryFn: () =>
      api<Scorecard>(`/api/senior-agent-scorecard/${encodeURIComponent(effectiveSenior)}?weekStartIst=${week}`),
    enabled: Boolean(effectiveSenior) && viewMode === "weekly",
  });

  const prevWeek = addDays(week, -7);
  const prevCardQ = useQuery({
    queryKey: ["sr-scorecard", effectiveSenior, prevWeek],
    queryFn: () =>
      api<Scorecard>(`/api/senior-agent-scorecard/${encodeURIComponent(effectiveSenior)}?weekStartIst=${prevWeek}`),
    enabled: Boolean(effectiveSenior) && viewMode === "weekly",
  });

  const monthlyQ = useQuery({
    queryKey: ["sr-scorecard-monthly", effectiveSenior, month],
    queryFn: () =>
      api<{
        month: string;
        averageFinalisedScore: number | null;
        weeks: Array<{ weekStartIst: string; label: string; totalScore: number; status: string }>;
      }>(`/api/senior-agent-scorecard/${encodeURIComponent(effectiveSenior)}/monthly?month=${month}`),
    enabled: Boolean(effectiveSenior),
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["sr-scorecard"] });
    void qc.invalidateQueries({ queryKey: ["sr-scorecard-monthly"] });
  };

  const finalise = useMutation({
    mutationFn: () =>
      api(`/api/senior-agent-scorecard/${encodeURIComponent(effectiveSenior)}/finalise`, {
        method: "POST",
        body: JSON.stringify({ weekStartIst: week }),
      }),
    onSuccess: () => {
      toast.success("Week finalised");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const dispute = useMutation({
    mutationFn: () =>
      api(`/api/senior-agent-scorecard/${encodeURIComponent(effectiveSenior)}/dispute`, {
        method: "POST",
        body: JSON.stringify({ weekStartIst: week, comment: disputeComment }),
      }),
    onSuccess: () => {
      toast.success("Dispute submitted");
      setDisputeComment("");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const resolveDispute = useMutation({
    mutationFn: (accept: boolean) =>
      api(`/api/senior-agent-scorecard/${encodeURIComponent(effectiveSenior)}/dispute/resolve`, {
        method: "POST",
        body: JSON.stringify({ weekStartIst: week, accept, resolutionNote: resolveNote }),
      }),
    onSuccess: () => {
      toast.success("Dispute resolved");
      setResolveNote("");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const adjustment = useMutation({
    mutationFn: () =>
      api(`/api/senior-agent-scorecard/${encodeURIComponent(effectiveSenior)}/adjustment`, {
        method: "POST",
        body: JSON.stringify({
          weekStartIst: week,
          sectionKey: adjSection,
          pointsDelta: Number(adjDelta),
          reason: adjReason.trim(),
        }),
      }),
    onSuccess: () => {
      toast.success("Adjustment saved");
      setAdjReason("");
      setAdjDelta("0");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const missedCatch = useMutation({
    mutationFn: () =>
      api(`/api/senior-agent-scorecard/${encodeURIComponent(effectiveSenior)}/missed-catch`, {
        method: "POST",
        body: JSON.stringify({
          weekStartIst: week,
          agentId: missAgentId,
          ticketRef: missTicket.trim(),
          severity: missSeverity,
          note: missNote.trim(),
        }),
      }),
    onSuccess: () => {
      toast.success("Missed catch logged");
      setMissNote("");
      setMissTicket("");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (canTeam && subjectsQ.isLoading) return <LoadingBlock page label="Loading…" />;
  if (canTeam && !subjectsQ.data?.subjects.length) {
    return <p className="text-sm text-muted-foreground">No active Senior Agents are available for the scorecard.</p>;
  }

  const card = cardQ.data;
  const status = card?.status ?? "live";
  const sectionList = Array.isArray(card?.sections)
    ? card.sections
    : card?.sections
      ? Object.values(card.sections as Record<string, Section>)
      : [];
  const qaAgents = (agentsQ.data?.users ?? []).filter((u) => u.qaSubject);

  const trend = card?.trackedPanel?.teamAvgQaScoreTrend ?? [];
  const trendMax = Math.max(100, ...trend.map((t) => t.avgScore ?? 0));
  const scoreDelta =
    card && prevCardQ.data ? Math.round((card.totalScore - prevCardQ.data.totalScore) * 10) / 10 : null;
  const weekIdx = weeks.indexOf(week);
  const monthIdx = months.indexOf(month);
  const periodOptions =
    viewMode === "weekly"
      ? weeks.map((w) => ({ key: w, label: formatWeekPickerLabel(w) }))
      : months.map((m) => ({ key: m, label: formatMonth(m) }));

  const statusChip = (s: string) =>
    cn(
      "rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize",
      s === "live" && "border-emerald-500/40 bg-emerald-500/10 text-emerald-800",
      s === "draft" && "border-amber-500/40 bg-amber-500/10 text-amber-900",
      s === "finalised" && "border-primary/40 bg-primary/10 text-primary",
      s === "disputed" && "border-destructive/40 bg-destructive/10 text-destructive",
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {canTeam ? (
            <select
              className="h-8 max-w-[11rem] rounded-md border bg-card px-2 text-xs sm:text-sm"
              value={effectiveSenior}
              onChange={(e) => setSeniorUserId(e.target.value)}
              aria-label="Senior Agent"
            >
              {(subjectsQ.data?.subjects ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          ) : null}
          <PeriodStepper
            mode={viewMode}
            onModeChange={setViewMode}
            periodKey={viewMode === "weekly" ? week : month}
            periodLabel={viewMode === "weekly" ? formatWeekPickerLabel(week) : formatMonth(month)}
            periodOptions={periodOptions}
            onPeriodChange={(k) => (viewMode === "weekly" ? setWeek(k) : setMonth(k))}
            onStepPrev={() => {
              if (viewMode === "weekly" && weekIdx > 0) setWeek(weeks[weekIdx - 1]!);
              if (viewMode === "monthly" && monthIdx > 0) setMonth(months[monthIdx - 1]!);
            }}
            onStepNext={() => {
              if (viewMode === "weekly" && weekIdx >= 0 && weekIdx < weeks.length - 1) setWeek(weeks[weekIdx + 1]!);
              if (viewMode === "monthly" && monthIdx >= 0 && monthIdx < months.length - 1) setMonth(months[monthIdx + 1]!);
            }}
            canStepPrev={viewMode === "weekly" ? weekIdx > 0 : monthIdx > 0}
            canStepNext={
              viewMode === "weekly" ? weekIdx >= 0 && weekIdx < weeks.length - 1 : monthIdx >= 0 && monthIdx < months.length - 1
            }
          />
          {viewMode === "weekly" ? <span className={statusChip(status)}>{status}</span> : null}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {canManage && viewMode === "weekly" && status === "draft" ? (
            <>
              <Button type="button" size="sm" className="h-8" onClick={() => finalise.mutate()} disabled={finalise.isPending}>
                Finalise
              </Button>
              <Button type="button" size="sm" variant="outline" className="h-8" onClick={() => setMissedCatchOpen(true)}>
                Log missed catch
              </Button>
            </>
          ) : null}
          {canTeam && can("senior_agent_scorecard.configure") ? (
            <Button asChild variant="outline" size="sm" className="h-8">
              <Link to={settingsHref}>Sr Agent QA Metric</Link>
            </Button>
          ) : null}
        </div>
      </div>

      <Dialog open={missedCatchOpen} onOpenChange={setMissedCatchOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Log missed catch</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <select
              className="w-full h-9 rounded-md border bg-card px-2 text-sm"
              value={missAgentId}
              onChange={(e) => setMissAgentId(e.target.value)}
            >
              <option value="">Agent</option>
              {qaAgents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <Input placeholder="Ticket ref" value={missTicket} onChange={(e) => setMissTicket(e.target.value)} />
            <select
              className="w-full h-9 rounded-md border bg-card px-2 text-sm"
              value={missSeverity}
              onChange={(e) => setMissSeverity(e.target.value as "minor" | "major")}
            >
              <option value="minor">Minor</option>
              <option value="major">Major</option>
            </select>
            <Textarea placeholder="Note (min 3 chars)" value={missNote} onChange={(e) => setMissNote(e.target.value)} rows={2} />
            <Button
              type="button"
              size="sm"
              disabled={missedCatch.isPending || !missAgentId || missNote.trim().length < 3}
              onClick={() => {
                missedCatch.mutate();
                setMissedCatchOpen(false);
              }}
            >
              Save
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {viewMode === "monthly" ? (
        monthlyQ.isLoading ? (
          <LoadingBlock label="Loading monthly summary…" />
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border bg-card p-6 text-center">
              <p className="text-sm text-muted-foreground">Average of finalised weeks · {month}</p>
              <p className="mt-1 text-4xl font-bold tabular-nums">
                {monthlyQ.data?.averageFinalisedScore ?? "—"}
              </p>
            </div>
            <div className="rounded-lg border bg-card p-4">
              <h3 className="text-sm font-semibold mb-3">Weekly trend (finalised)</h3>
              <div className="flex items-end gap-2 h-32">
                {(monthlyQ.data?.weeks ?? []).map((w) => (
                  <div key={w.weekStartIst} className="flex-1 flex flex-col items-center gap-1 min-w-0">
                    <ScoreBar score={w.totalScore} />
                    <span className="text-[10px] text-muted-foreground truncate w-full text-center">{w.label}</span>
                  </div>
                ))}
              </div>
              {!monthlyQ.data?.weeks.length ? (
                <p className="text-sm text-muted-foreground mt-2">No finalised weeks in this month yet.</p>
              ) : null}
            </div>
          </div>
        )
      ) : null}

      {viewMode === "weekly" && cardQ.isLoading ? <LoadingBlock label="Loading scorecard…" /> : null}
      {viewMode === "weekly" && card ? (
        <>
          <div className="flex flex-col gap-4 rounded-xl border bg-card p-4 lg:flex-row lg:items-stretch">
            <div className="flex min-w-[9rem] items-center gap-3 lg:border-r lg:border-border/50 lg:pr-4">
              <ScoreRing score={card.totalScore} />
              <div>
                <p className="text-xs text-muted-foreground">{card.seniorUserName}</p>
                <p className="text-4xl font-bold tabular-nums leading-none">{card.totalScore}</p>
                <p className="text-[11px] text-muted-foreground">/ 100</p>
                {scoreDelta != null ? (
                  <p
                    className={cn(
                      "mt-1 text-xs font-medium tabular-nums",
                      scoreDelta >= 0 ? "text-emerald-700" : "text-rose-700",
                    )}
                  >
                    {scoreDelta >= 0 ? "+" : ""}
                    {scoreDelta} vs last week
                  </p>
                ) : null}
              </div>
            </div>
            <div className="grid flex-1 grid-cols-2 gap-2 xl:grid-cols-5">
              {sectionList.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className="rounded-lg border border-border/60 bg-muted/20 p-2.5 text-left transition-colors hover:border-primary/40 hover:bg-card"
                  onClick={() => setDrawerSection(s.key)}
                >
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="text-[11px] font-medium leading-tight text-foreground line-clamp-2">
                      {SECTION_DISPLAY_LABELS[s.key] ?? s.label}
                    </span>
                    <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                      {s.score}/{s.max}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-primary"
                      style={{ width: `${Math.min(100, (s.score / Math.max(s.max, 1)) * 100)}%` }}
                    />
                  </div>
                  <p className="mt-1 line-clamp-2 text-[10px] text-muted-foreground">{sectionPlainSummary(s)}</p>
                </button>
              ))}
            </div>
          </div>

          <SeniorAgentScorecardSectionDrawer
            open={Boolean(drawerSection)}
            onOpenChange={(o) => !o && setDrawerSection(null)}
            seniorUserId={effectiveSenior}
            weekStartIst={week}
            sectionKey={drawerSection ?? ""}
            sectionScore={sectionList.find((s) => s.key === drawerSection)?.score}
            sectionMax={sectionList.find((s) => s.key === drawerSection)?.max}
          />

          {mode === "team" ? (
          <section className="rounded-lg border bg-card p-4 space-y-3">
            <h3 className="text-sm font-semibold">Tracked (not scored)</h3>
            <dl className="grid gap-2 sm:grid-cols-3 text-sm">
              <div>
                <dt className="text-muted-foreground">Escalation rate</dt>
                <dd className="font-medium tabular-nums">
                  {card.trackedPanel?.escalationRatePct != null ? `${card.trackedPanel.escalationRatePct}%` : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Knowledge gaps raised</dt>
                <dd className="font-medium tabular-nums">{card.trackedPanel?.knowledgeGapsRaised ?? 0}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Team avg QA (this week)</dt>
                <dd className="font-medium tabular-nums">{card.trackedPanel?.teamAvgQaScore ?? "—"}</dd>
              </div>
            </dl>
            {trend.length ? (
              <div>
                <p className="text-xs text-muted-foreground mb-2">Team avg QA score (8-week trend)</p>
                <div className="flex items-end gap-1 h-20">
                  {trend.map((t) => (
                    <div key={t.weekStartIst} className="flex-1 flex flex-col items-center justify-end h-full">
                      <div
                        className="w-full bg-muted-foreground/30 rounded-t"
                        style={{
                          height: `${((t.avgScore ?? 0) / trendMax) * 100}%`,
                          minHeight: t.avgScore != null ? "4px" : 0,
                        }}
                        title={t.avgScore != null ? String(t.avgScore) : "n/a"}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
          ) : null}

          <section className="rounded-lg border bg-card p-4">
            <h3 className="text-sm font-semibold mb-3">Monthly score trend (finalised weeks)</h3>
            {monthlyQ.isLoading ? (
              <LoadingBlock label="Loading trend…" />
            ) : (
              <>
                <p className="text-sm text-muted-foreground mb-2">
                  {month} average:{" "}
                  <span className="font-medium text-foreground tabular-nums">
                    {monthlyQ.data?.averageFinalisedScore ?? "—"}
                  </span>
                </p>
                <div className="flex items-end gap-2 h-28">
                  {(monthlyQ.data?.weeks ?? []).map((w) => (
                    <div key={w.weekStartIst} className="flex-1 flex flex-col items-center gap-1 min-w-0">
                      <ScoreBar score={w.totalScore} />
                      <span className="text-[10px] text-muted-foreground truncate w-full text-center">{w.label}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>

          <section className="rounded-lg border bg-card p-4">
            <h3 className="text-sm font-semibold mb-2">All deductions & credits</h3>
            {card.deductions.length ? (
              <ul className="space-y-2 text-sm">
                {card.deductions.map((d, i) => (
                  <li key={i} className="flex flex-wrap justify-between gap-2 border-b border-border/40 pb-2">
                    <span className="min-w-0">
                      {d.sourceUrl ? (
                        <Link to={d.sourceUrl} className="text-primary hover:underline">
                          {d.label}
                        </Link>
                      ) : (
                        d.label
                      )}
                      <span className="block text-xs text-muted-foreground">{formatDeductionDate(d.at)}</span>
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {d.points > 0 ? `−${d.points}` : d.points < 0 ? `+${-d.points}` : "0"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No deductions this week.</p>
            )}
          </section>

          {canManage && status === "draft" ? (
            <div className="grid gap-4 md:grid-cols-2">
              <section className="rounded-lg border bg-card p-4 space-y-2 md:col-span-2 lg:col-span-1 lg:col-start-2">
                <h3 className="text-sm font-semibold">Section adjustment</h3>
                <select
                  className="w-full h-9 rounded-md border bg-card px-2 text-sm"
                  value={adjSection}
                  onChange={(e) => setAdjSection(e.target.value)}
                >
                  {sectionList.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <Input
                  type="number"
                  step="0.5"
                  value={adjDelta}
                  onChange={(e) => setAdjDelta(e.target.value)}
                  placeholder="Points (+ / −)"
                />
                <Textarea
                  placeholder="Reason (required)"
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  rows={2}
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={adjustment.isPending || !adjReason.trim() || adjReason.trim().length < 3}
                  onClick={() => adjustment.mutate()}
                >
                  Apply adjustment
                </Button>
              </section>
            </div>
          ) : null}

          {mode === "own" && status === "finalised" && effective?.id === effectiveSenior ? (
            <div className="space-y-2 max-w-lg">
              <Label>Raise dispute (within 48h of finalise)</Label>
              <Textarea value={disputeComment} onChange={(e) => setDisputeComment(e.target.value)} rows={3} />
              <Button
                type="button"
                variant="outline"
                disabled={!disputeComment.trim() || dispute.isPending}
                onClick={() => dispute.mutate()}
              >
                Submit dispute
              </Button>
            </div>
          ) : null}

          {canManage && status === "disputed" ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 space-y-2 max-w-lg">
              <p className="text-sm font-medium">Dispute review</p>
              {card.disputeComment ? (
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{card.disputeComment}</p>
              ) : null}
              <Textarea
                placeholder="Resolution note (required)"
                value={resolveNote}
                onChange={(e) => setResolveNote(e.target.value)}
                rows={2}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={!resolveNote.trim() || resolveDispute.isPending}
                  onClick={() => resolveDispute.mutate(true)}
                >
                  Accept &amp; re-score
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!resolveNote.trim() || resolveDispute.isPending}
                  onClick={() => resolveDispute.mutate(false)}
                >
                  Reject dispute
                </Button>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function ScoreRing({ score }: { score: number }) {
  const pct = Math.min(100, Math.max(0, score));
  const r = 26;
  const c = 2 * Math.PI * r;
  const dash = (pct / 100) * c;
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" className="shrink-0 -rotate-90" aria-hidden>
      <circle cx="32" cy="32" r={r} fill="none" stroke="currentColor" strokeWidth="6" className="text-muted" />
      <circle
        cx="32"
        cy="32"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="6"
        strokeDasharray={`${dash} ${c}`}
        strokeLinecap="round"
        className="text-primary"
      />
    </svg>
  );
}

function ScoreBar({ score }: { score: number }) {
  return (
    <div
      className="w-full max-w-[3rem] bg-primary rounded-t mx-auto shrink-0"
      style={{ height: `${Math.max(4, score)}px` }}
      title={String(score)}
    />
  );
}