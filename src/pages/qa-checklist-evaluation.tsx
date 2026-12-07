import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight } from "lucide-react";
import { InlineLoader } from "@/components/ui/KoinXLoader";
import { QaModuleNav } from "@/components/qa-module-nav";
import { PageHeader, ErrorBlock } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { FreshdeskTicketLink } from "@/lib/freshdesk-ticket";
import { cn } from "@/lib/utils";
import {
  scoreChecklist,
  validationBlockingSubmit,
  type CheckpointAnswer,
  type AdditionalDeduction,
} from "@/lib/qa-checklist-scoring";
import { toast } from "sonner";

type CategoryDef = {
  key: string;
  label: string;
  checkpoints: Array<{ key: string; title: string; guidance: string; maxPoints: number }>;
};

type Evidence = {
  ticketId: number;
  ticketNumber: string;
  ticketCreatedAtUtc: string;
  firstMeaningfulAgentResponseAtUtc: string | null;
  firstResponseTimeMinutes: number | null;
  frtTargetMinutes: number;
  frtWithinTarget: boolean | null;
  resolutionAtUtc: string | null;
  assignedHubAgentId: string | null;
  assignedAgentName: string | null;
  fetchedAtUtc: string;
  messages: Array<{
    id: number;
    senderType: "customer" | "agent" | "system";
    timestampUtc: string;
    body: string;
    isPublic: boolean;
    isAutomated: boolean;
    isMeaningfulAgentReply: boolean;
  }>;
};

function ist(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function answerBtn(active: boolean, tone: "pass" | "fail" | "na") {
  return cn(
    "h-8 px-2 text-xs font-medium rounded-md border",
    active && tone === "pass" && "border-emerald-600 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
    active && tone === "fail" && "border-rose-600 bg-rose-500/15 text-rose-800 dark:text-rose-200",
    active && tone === "na" && "border-amber-600 bg-amber-500/15 text-amber-900 dark:text-amber-100",
    !active && "border-border/60 text-muted-foreground hover:bg-muted/40",
  );
}

export function QaChecklistEvaluationPage() {
  const navigate = useNavigate();
  const [ticketInput, setTicketInput] = useState("");
  const [evidence, setEvidence] = useState<Evidence | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingTicket, setLoadingTicket] = useState(false);
  const [agentId, setAgentId] = useState("");
  const [openCats, setOpenCats] = useState<Record<string, boolean>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);

  const definition = useQuery({
    queryKey: ["qa", "checklist", "definition"],
    queryFn: () => api<{ categories: CategoryDef[] }>("/api/qa/checklist/v1/definition"),
  });

  const meta = useQuery({
    queryKey: ["qa", "meta", "agent"],
    queryFn: () => api<{ agents: Array<{ id: string; name: string }> }>("/api/qa/meta"),
  });

  const categories: CategoryDef[] = definition.data?.categories ?? [];

  const [answers, setAnswers] = useState<Map<string, CheckpointAnswer>>(new Map());
  const [deductions, setDeductions] = useState<AdditionalDeduction[]>([]);

  const scores = useMemo(() => scoreChecklist(categories, answers, deductions), [categories, answers, deductions]);

  const progress = useMemo(() => {
    const total = categories.reduce((s, c) => s + c.checkpoints.length, 0);
    let done = 0;
    for (const cat of categories) {
      for (const cp of cat.checkpoints) {
        if (answers.get(cp.key)?.answer) done += 1;
      }
    }
    return { done, total };
  }, [categories, answers]);

  async function loadTicket() {
    const ref = ticketInput.trim();
    if (!ref) return;
    setLoadError(null);
    setLoadingTicket(true);
    try {
      const res = await api<{ evidence: Evidence }>(`/api/qa/checklist/v1/ticket-evidence/${encodeURIComponent(ref)}`);
      setEvidence(res.evidence);
      setAgentId(res.evidence.assignedHubAgentId || "");
      setOpenCats(Object.fromEntries(categories.map((c) => [c.key, true])));
    } catch (err) {
      setEvidence(null);
      setLoadError(err instanceof Error ? err.message : "Could not load ticket");
    } finally {
      setLoadingTicket(false);
    }
  }

  function setAnswer(key: string, patch: Partial<CheckpointAnswer>) {
    setAnswers((prev) => {
      const next = new Map(prev);
      const cur = next.get(key) ?? { key, answer: "", comment: "", naReason: "", customPoints: "" };
      next.set(key, { ...cur, ...patch });
      return next;
    });
  }

  const submit = useMutation({
    mutationFn: () => {
      if (!evidence) throw new Error("Load a ticket first.");
      const block = validationBlockingSubmit(categories, answers);
      if (block) throw new Error(block);
      const payload = {
        ticketRef: ticketInput.trim(),
        agentId: agentId || evidence.assignedHubAgentId || undefined,
        confirmSubmission: true as const,
        timestampEvidence: evidence,
        checkpoints: categories.flatMap((cat) =>
          cat.checkpoints.map((cp) => {
            const row = answers.get(cp.key)!;
            return {
              key: cp.key,
              answer: row.answer,
              comment: row.comment,
              naReason: row.naReason,
            };
          }),
        ),
        additionalDeductions: deductions
          .filter((d) => d.categoryKey && Number(d.amount) > 0)
          .map((d) => ({
            categoryKey: d.categoryKey,
            amount: Number(d.amount),
            explanation: d.explanation.trim(),
          })),
      };
      return api<{ review: { id: string } }>("/api/qa/checklist/v1/evaluations", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    onSuccess: (data) => {
      toast.success("QA evaluation submitted");
      navigate(`/qa/${data.review.id}`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Submission failed"),
  });

  return (
    <div className="space-y-4 pb-8">
      <QaModuleNav />
      <PageHeader
        title="New QA Evaluation"
        description="Enter a Freshdesk ticket number, review timestamps and conversation, then complete the checklist."
      />

      <p className="text-sm">
        <Link to="/qa/new?legacy=1" className="text-primary underline-offset-4 hover:underline">
          Use legacy rating form
        </Link>
      </p>

      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Ticket lookup</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-end gap-2">
              <div className="min-w-[200px] flex-1">
                <Label htmlFor="ticket">Freshdesk ticket number</Label>
                <Input id="ticket" value={ticketInput} onChange={(e) => setTicketInput(e.target.value)} placeholder="e.g. 28345" />
              </div>
              <Button type="button" onClick={loadTicket} disabled={loadingTicket || !ticketInput.trim()}>
                {loadingTicket ? (
                  <>
                    <InlineLoader label={null} className="mr-1.5" />
                    Loading…
                  </>
                ) : (
                  "Load ticket"
                )}
              </Button>
            </CardContent>
            {loadError ? <CardContent className="pt-0"><ErrorBlock message={loadError} /></CardContent> : null}
          </Card>

          {evidence ? (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Evaluation overview</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2 text-sm sm:grid-cols-2">
                <p>
                  Ticket: <FreshdeskTicketLink ticketRef={evidence.ticketNumber} />
                </p>
                <p>
                  Agent:{" "}
                  <strong>{evidence.assignedAgentName || "Unmapped"}</strong>
                </p>
                <p>Ticket created: <strong>{ist(evidence.ticketCreatedAtUtc)}</strong></p>
                <p>First meaningful agent response: <strong>{ist(evidence.firstMeaningfulAgentResponseAtUtc)}</strong></p>
                <p>
                  First response time:{" "}
                  <strong>
                    {evidence.firstResponseTimeMinutes == null ? "—" : `${evidence.firstResponseTimeMinutes} min`}
                  </strong>{" "}
                  (target ≤ {evidence.frtTargetMinutes} min)
                </p>
                <p>Resolution: <strong>{ist(evidence.resolutionAtUtc)}</strong></p>
                <div className="sm:col-span-2">
                  <Label>Evaluated agent</Label>
                  <Select value={agentId} onValueChange={setAgentId}>
                    <SelectTrigger><SelectValue placeholder="Select agent" /></SelectTrigger>
                    <SelectContent>
                      {(meta.data?.agents ?? []).map((a) => (
                        <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {evidence ? (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Conversation evidence</CardTitle></CardHeader>
              <CardContent className="max-h-72 space-y-2 overflow-y-auto text-sm">
                {evidence.messages.map((m) => (
                  <div
                    key={m.id}
                    className={cn(
                      "rounded-md border px-3 py-2",
                      m.isMeaningfulAgentReply && "border-primary/40 bg-primary/5",
                    )}
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-semibold uppercase">{m.senderType}</span>
                      <span>{ist(m.timestampUtc)}</span>
                      <span>{m.isPublic ? "Public" : "Internal note"}</span>
                      {m.isAutomated ? <span>Automated</span> : null}
                      {m.isMeaningfulAgentReply ? <span className="text-primary">Meaningful FRT candidate</span> : null}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap">{m.body || "—"}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          {evidence && categories.length > 0
            ? categories.map((cat) => {
                const catScore = scores.categories.find((c) => c.categoryKey === cat.key);
                const open = openCats[cat.key] ?? true;
                return (
                  <Card key={cat.key}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between px-4 py-3 text-left"
                      onClick={() => setOpenCats((s) => ({ ...s, [cat.key]: !open }))}
                    >
                      <div>
                        <p className="font-medium">{cat.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {catScore?.na
                            ? "N/A"
                            : `${catScore?.scoreOutOf10 ?? "—"}/10 · ${catScore?.completed ?? 0}/${cat.checkpoints.length} answered`}
                        </p>
                      </div>
                      {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </button>
                    {open ? (
                      <CardContent className="space-y-3 border-t pt-3">
                        {cat.checkpoints.map((cp) => {
                          const row = answers.get(cp.key) ?? { key: cp.key, answer: "", comment: "", naReason: "" };
                          return (
                            <div key={cp.key} className="rounded-md border border-border/60 p-3">
                              <p className="text-sm font-medium">{cp.title}</p>
                              <p className="text-xs text-muted-foreground">{cp.guidance}</p>
                              <div className="mt-2 flex gap-1">
                                {(["yes", "no", "na"] as const).map((opt) => (
                                  <button
                                    key={opt}
                                    type="button"
                                    className={answerBtn(row.answer === opt, opt === "yes" ? "pass" : opt === "no" ? "fail" : "na")}
                                    onClick={() => setAnswer(cp.key, { answer: opt })}
                                  >
                                    {opt === "yes" ? "Yes" : opt === "no" ? "No" : "N/A"}
                                  </button>
                                ))}
                              </div>
                              {row.answer === "no" ? (
                                <Textarea
                                  className="mt-2 min-h-[60px]"
                                  placeholder="Required comment for deduction"
                                  value={row.comment}
                                  onChange={(e) => setAnswer(cp.key, { comment: e.target.value })}
                                />
                              ) : null}
                              {row.answer === "na" ? (
                                <Textarea
                                  className="mt-2 min-h-[60px]"
                                  placeholder="Required N/A reason"
                                  value={row.naReason}
                                  onChange={(e) => setAnswer(cp.key, { naReason: e.target.value })}
                                />
                              ) : null}
                            </div>
                          );
                        })}
                        <div className="rounded-md border border-dashed p-3 text-sm">
                          <p className="font-medium">Additional human review deduction (optional)</p>
                          {deductions
                            .filter((d) => d.categoryKey === cat.key)
                            .map((d, idx) => (
                              <div key={idx} className="mt-2 grid gap-2 sm:grid-cols-2">
                                <Input
                                  type="number"
                                  min={0}
                                  max={10}
                                  step={0.5}
                                  placeholder="Points"
                                  value={d.amount}
                                  onChange={(e) => {
                                    const next = [...deductions];
                                    const globalIdx = deductions.indexOf(d);
                                    next[globalIdx] = { ...d, amount: e.target.value };
                                    setDeductions(next);
                                  }}
                                />
                                <Textarea
                                  placeholder="Mandatory explanation"
                                  value={d.explanation}
                                  onChange={(e) => {
                                    const next = [...deductions];
                                    const globalIdx = deductions.indexOf(d);
                                    next[globalIdx] = { ...d, explanation: e.target.value };
                                    setDeductions(next);
                                  }}
                                />
                              </div>
                            ))}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="mt-2"
                            onClick={() => setDeductions((d) => [...d, { categoryKey: cat.key, amount: "", explanation: "" }])}
                          >
                            Add deduction
                          </Button>
                        </div>
                      </CardContent>
                    ) : null}
                  </Card>
                );
              })
            : null}

          {evidence ? (
            <Button
              className="w-full sm:w-auto"
              disabled={!agentId || progress.done < progress.total}
              onClick={() => {
                const block = validationBlockingSubmit(categories, answers);
                if (block) {
                  toast.error(block);
                  return;
                }
                setConfirmOpen(true);
              }}
            >
              Review & submit
            </Button>
          ) : null}
        </div>

        <Card className="h-fit lg:sticky lg:top-4">
          <CardHeader className="pb-2"><CardTitle className="text-base">Live score</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p className="text-muted-foreground">Progress: {progress.done}/{progress.total}</p>
            <table className="w-full text-left text-sm">
              <tbody>
                {scores.categories.map((c) => (
                  <tr key={c.categoryKey} className="border-b border-border/40">
                    <td className="py-1 pr-2 text-xs">{c.label}</td>
                    <td className="py-1 text-right tabular-nums">{c.na ? "N/A" : `${c.scoreOutOf10 ?? "—"}/10`}</td>
                  </tr>
                ))}
                <tr>
                  <td className="pt-2 font-semibold">Overall QA Score</td>
                  <td className="pt-2 text-right font-semibold tabular-nums">
                    {scores.overallOutOf10 == null ? "—" : `${scores.overallOutOf10}/10`}
                  </td>
                </tr>
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm submission</DialogTitle>
            <DialogDescription>
              This evaluation will be stored and cannot be silently edited. Overall score:{" "}
              <strong>{scores.overallOutOf10 ?? "—"}/10</strong> on ticket{" "}
              <FreshdeskTicketLink ticketRef={evidence?.ticketNumber ?? ""} className="inline" />.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>Back</Button>
            <Button disabled={submit.isPending} onClick={() => submit.mutate()}>
              {submit.isPending ? "Submitting…" : "Submit evaluation"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}