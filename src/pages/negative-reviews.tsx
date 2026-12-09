import { useEffect, useState } from "react";
import { Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ErrorBlock, LoadingBlock, ModuleSubnav, PageHeader } from "@/components/bits";
import { AUTO_FETCH_SUMMARY_PLACEHOLDER, ROOT_CAUSES, SOFT_CATEGORIES } from "@/components/negative-reviews/constants";
import { NrLayoutProvider, useNrLayout } from "@/components/negative-reviews/nr-context";
import { NrDashboardView } from "@/components/negative-reviews/nr-dashboard-view";
import { NrDateToolbar } from "@/components/negative-reviews/nr-date-toolbar";
import { NrTrackerView } from "@/components/negative-reviews/nr-tracker-view";
import type { ReviewRow } from "@/components/negative-reviews/types";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { moduleIndexSegment } from "@/lib/module-nav";
import { canAccessDailyDsat, canCorrectDailyDsat } from "@/lib/dsat-daily-access";

export function useNrDashboardToolbar() {
  return useNrLayout();
}

function NrLayoutInner() {
  const { can, canMutate } = useAuth();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const isDashboard = location.pathname.includes("/negative-reviews/dashboard");
  const isTracker = location.pathname.includes("/negative-reviews/tracker");
  const { addOpen, setAddOpen } = useNrLayout();
  const [addPrefill, setAddPrefill] = useState<Partial<ReviewRow> | undefined>();

  useEffect(() => {
    if (!isDashboard && !isTracker) return;
    const ticket = searchParams.get("ticket");
    const agentId = searchParams.get("agentId");
    const summary = searchParams.get("summary");
    if (!ticket && !agentId && !summary) return;
    setAddPrefill({
      ticketNumber: ticket ?? "",
      agentId: agentId ?? "",
      summaryOfIssue: summary ?? "",
    });
    setAddOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete("ticket");
    next.delete("agentId");
    next.delete("summary");
    next.delete("csatResponseId");
    setSearchParams(next, { replace: true });
  }, [isDashboard, isTracker, searchParams, setSearchParams]);
  const links = [
    { to: "/negative-reviews/dashboard", label: "Dashboard", any: ["negative_reviews.dashboard"] },
    { to: "/negative-reviews/tracker", label: "Tracker", any: ["negative_reviews.tracker"] },
  ].filter((l) => can(...l.any));
  return (
    <div className="space-y-2">
      <PageHeader
        eyebrow="Quality & performance"
        title="Negative Reviews"
        description="DSAT reviews, coaching follow-up, and agent acknowledgement."
      />
      <div className="mb-4 flex flex-col gap-3 border-b border-border/60 pb-3">
        <ModuleSubnav links={links.map((l) => ({ to: l.to, label: l.label }))} className="mb-0 shrink-0 border-0 pb-0" />
        {isDashboard || isTracker ? (
          <NrDateToolbar showAdd={canMutate("negative_reviews.manage")} />
        ) : null}
      </div>
      <Outlet />
      {isDashboard || isTracker ? (
        <ReviewFormDialog
          open={addOpen}
          onOpenChange={(open) => {
            setAddOpen(open);
            if (!open) setAddPrefill(undefined);
          }}
          initial={addPrefill}
        />
      ) : null}
    </div>
  );
}

function NrLayout() {
  return (
    <NrLayoutProvider>
      <NrLayoutInner />
    </NrLayoutProvider>
  );
}

function NegativeReviewsIndex() {
  const { can } = useAuth();
  const segment = moduleIndexSegment(can, "negative_reviews.dashboard", "negative_reviews.tracker");
  return <Navigate to={segment} replace />;
}

export function NegativeReviewsRoutes() {
  return (
    <Routes>
      <Route element={<NrLayout />}>
        <Route path="dashboard" element={<NrDashboardPage />} />
        <Route path="tracker" element={<NrTrackerPage />} />
        <Route path="daily-dsat" element={<NrDailyDsatRedirect />} />
        <Route index element={<NegativeReviewsIndex />} />
      </Route>
    </Routes>
  );
}

type DsatDailyCheckRow = {
  id: string;
  userId: string;
  dateIst: string;
  completedAt: string;
  outcome: "dsat_found" | "no_dsat_found";
  note: string;
  lastEditedBy?: string | null;
  lastEditedAt?: string | null;
};

export function NrDailyDsatRedirect() {
  const { effective, can } = useAuth();
  const [searchParams] = useSearchParams();
  if (!canAccessDailyDsat(effective?.roleKey)) {
    if (can("negative_reviews.tracker")) return <Navigate to="/negative-reviews/tracker" replace />;
    return <Navigate to="/" replace />;
  }
  const date = searchParams.get("date");
  const qs = date ? `?date=${encodeURIComponent(date)}` : "";
  return <Navigate to={`/daily-dsat${qs}`} replace />;
}

export function NrDailyDsatPage() {
  const { effective, readOnly } = useAuth();
  if (!canAccessDailyDsat(effective?.roleKey)) return <Navigate to="/" replace />;
  const canCorrect = !readOnly && canCorrectDailyDsat(effective?.roleKey);
  const canSubmit = !readOnly;

  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const dateIst = searchParams.get("date") ?? "";
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(dateIst);
  const [outcome, setOutcome] = useState<"" | "dsat_found" | "no_dsat_found">("");
  const [note, setNote] = useState("");

  const checks = useQuery({
    queryKey: ["dsat-daily-checks", dateIst],
    enabled: validDate,
    queryFn: () =>
      api<{ checks: DsatDailyCheckRow[] }>(
        `/api/dsat/daily-checks?dateFrom=${encodeURIComponent(dateIst)}&dateTo=${encodeURIComponent(dateIst)}`,
      ),
  });

  const existing = checks.data?.checks.find((c) => c.dateIst === dateIst) ?? null;

  const submit = useMutation({
    mutationFn: () =>
      api<{ check: DsatDailyCheckRow }>("/api/dsat/daily-checks", {
        method: "POST",
        body: JSON.stringify({
          dateIst,
          outcome,
          note: note.trim() || undefined,
        }),
      }),
    onSuccess: () => {
      toast.success("Daily DSAT review recorded");
      void queryClient.invalidateQueries({ queryKey: ["dsat-daily-checks"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      navigate("/");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const correct = useMutation({
    mutationFn: () =>
      api<{ check: DsatDailyCheckRow }>(`/api/dsat/daily-checks/${encodeURIComponent(dateIst)}`, {
        method: "PATCH",
        body: JSON.stringify({
          outcome,
          note: note.trim() || undefined,
        }),
      }),
    onSuccess: () => {
      toast.success("Daily DSAT check updated");
      void queryClient.invalidateQueries({ queryKey: ["dsat-daily-checks"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      navigate("/");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const [editing, setEditing] = useState(false);

  if (!validDate) {
    return <ErrorBlock message="Open this page from your Daily DSAT Check task or add a valid ?date=YYYY-MM-DD." />;
  }
  if (checks.isLoading) return <LoadingBlock page />;
  if (checks.isError) return <ErrorBlock message={checks.error.message} />;

  const formatted = new Date(`${dateIst}T12:00:00.000Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  if (existing && !editing) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Daily DSAT Check — {formatted}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            Submitted on{" "}
            {new Date(existing.completedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}.
          </p>
          <p>
            Outcome:{" "}
            <span className="font-medium text-foreground">
              {existing.outcome === "no_dsat_found" ? "Checked Freshdesk — No DSAT Found" : "DSAT found"}
            </span>
          </p>
          {existing.note ? <p>Note: {existing.note}</p> : null}
          {existing.lastEditedAt ? (
            <p className="text-xs">
              Last corrected {new Date(existing.lastEditedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2 pt-2">
            {canCorrect ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setOutcome(existing.outcome);
                  setNote(existing.note);
                  setEditing(true);
                }}
              >
                Correct submission
              </Button>
            ) : null}
            <Button type="button" variant="outline" onClick={() => navigate("/negative-reviews/tracker")}>
              Open Negative Reviews tracker
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (existing && editing && canCorrect) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Correct Daily DSAT — {formatted}</CardTitle>
          <p className="text-sm text-muted-foreground">
            Original submission is preserved. Corrections are audited with your identity.
          </p>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <Label>Outcome</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                variant={outcome === "dsat_found" ? "default" : "outline"}
                className="justify-start"
                onClick={() => setOutcome("dsat_found")}
              >
                DSAT found
              </Button>
              <Button
                type="button"
                variant={outcome === "no_dsat_found" ? "default" : "outline"}
                className="justify-start"
                onClick={() => setOutcome("no_dsat_found")}
              >
                Checked Freshdesk — No DSAT Found
              </Button>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="dsat-note-edit">Notes (optional)</Label>
            <Textarea id="dsat-note-edit" value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={!outcome || correct.isPending}
              onClick={() => correct.mutate()}
            >
              Save correction
            </Button>
            <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Daily DSAT Check — {formatted}</CardTitle>
        <p className="text-sm text-muted-foreground">
          Confirm you reviewed Freshdesk for negative and neutral customer satisfaction responses for this date (IST).
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-2">
          <Label>Outcome</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant={outcome === "dsat_found" ? "default" : "outline"}
              className="justify-start"
              onClick={() => setOutcome("dsat_found")}
            >
              DSAT found
            </Button>
            <Button
              type="button"
              variant={outcome === "no_dsat_found" ? "default" : "outline"}
              className="justify-start"
              onClick={() => setOutcome("no_dsat_found")}
            >
              Checked Freshdesk — No DSAT Found
            </Button>
          </div>
          {outcome === "dsat_found" ? (
            <p className="text-sm text-muted-foreground">
              Investigate responses and record cases in the{" "}
              <Link to="/negative-reviews/tracker" className="text-primary underline-offset-4 hover:underline">
                Negative Reviews tracker
              </Link>{" "}
              before confirming.
            </p>
          ) : null}
        </div>
        <div className="space-y-2">
          <Label htmlFor="dsat-note">Notes (optional)</Label>
          <Textarea id="dsat-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
        </div>
        <div className="flex flex-wrap gap-2">
          {canSubmit ? (
            <Button
              type="button"
              disabled={!outcome || submit.isPending}
              onClick={() => submit.mutate()}
            >
              Confirm completion
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">View As is read-only — exit View As to submit.</p>
          )}
          <Button type="button" variant="ghost" onClick={() => navigate("/")}>
            Back to dashboard
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function NrDashboardPage() {
  const { can } = useAuth();
  if (!can("negative_reviews.dashboard")) return <Navigate to="/negative-reviews/tracker" replace />;
  return <NrDashboardView />;
}

export function NrTrackerPage() {
  return <NrTrackerView />;
}

function ReviewFormDialog({
  open,
  onOpenChange,
  editId,
  initial,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  editId?: string;
  initial?: Partial<ReviewRow>;
}) {
  const client = useQueryClient();
  const agents = useQuery({
    queryKey: ["nr-agents"],
    queryFn: () => api<{ agents: { id: string; name: string }[] }>("/api/negative-reviews/agents"),
    enabled: open,
  });
  const [ticketDate, setTicketDate] = useState("");
  const [ticketNumber, setTicketNumber] = useState("");
  const [agentId, setAgentId] = useState("");
  const [summary, setSummary] = useState("");
  const [rootCause, setRootCause] = useState<string>(ROOT_CAUSES[0]);
  const [softMissing, setSoftMissing] = useState<boolean | null>(false);
  const [categories, setCategories] = useState<string[]>([]);
  const [coachingNeeded, setCoachingNeeded] = useState<boolean | null>(false);
  const [coachingNotes, setCoachingNotes] = useState("");
  const [reviewDate, setReviewDate] = useState("");

  useEffect(() => {
    if (!open) return;
    if (initial) {
      const pendingSenior = Boolean(editId && initial.supervisorReviewPending);
      setTicketDate(initial.ticketDate || "");
      setTicketNumber(initial.ticketNumber || "");
      setAgentId(initial.agentId || "");
      if (pendingSenior) {
        setSummary("");
        setRootCause("");
        setSoftMissing(null);
        setCategories([]);
        setCoachingNeeded(null);
        setCoachingNotes("");
        setReviewDate("");
      } else {
        setSummary(initial.summaryOfIssue || "");
        setRootCause(initial.rootCause || ROOT_CAUSES[0]);
        setSoftMissing(Boolean(initial.softSkillsMissing));
        setCategories(initial.softSkillsCategories || []);
        setCoachingNeeded(Boolean(initial.coachingNeeded));
        setCoachingNotes(initial.coachingNotes || "");
        setReviewDate(initial.reviewDate || "");
      }
      return;
    }
    setTicketDate("");
    setTicketNumber("");
    setAgentId("");
    setSummary("");
    setRootCause(ROOT_CAUSES[0]);
    setSoftMissing(false);
    setCategories([]);
    setCoachingNeeded(false);
    setCoachingNotes("");
    setReviewDate("");
  }, [open, initial, editId]);

  const pendingSeniorReview = Boolean(editId && initial?.supervisorReviewPending);
  const summaryTrimmed = summary.trim();
  const pendingReviewComplete =
    !pendingSeniorReview ||
    (summaryTrimmed.length > 0 &&
      summaryTrimmed !== AUTO_FETCH_SUMMARY_PLACEHOLDER &&
      rootCause !== "" &&
      softMissing !== null &&
      coachingNeeded !== null &&
      reviewDate !== "" &&
      (!softMissing || categories.length > 0) &&
      (!coachingNeeded || coachingNotes.trim().length > 0));

  const save = useMutation({
    mutationFn: () => {
      if (pendingSeniorReview && !pendingReviewComplete) {
        throw new Error("Complete all DSAT review fields before saving.");
      }
      if (softMissing === null || coachingNeeded === null) {
        throw new Error("Select soft skills and coaching decisions before saving.");
      }
      const body = {
        ticketDate,
        ticketNumber,
        agentId,
        summaryOfIssue: summary,
        rootCause,
        softSkillsMissing: softMissing as boolean,
        softSkillsCategories: softMissing ? categories : [],
        coachingNeeded: coachingNeeded as boolean,
        coachingNotes: coachingNeeded ? coachingNotes : "",
        reviewDate,
      };
      if (editId) return api(`/api/negative-reviews/${editId}`, { method: "PATCH", body: JSON.stringify(body) });
      return api("/api/negative-reviews", { method: "POST", body: JSON.stringify(body) });
    },
    onSuccess: () => {
      toast.success(editId ? "Review updated" : "Review created");
      onOpenChange(false);
      void client.invalidateQueries({ queryKey: ["nr-list"] });
      void client.invalidateQueries({ queryKey: ["nr-dashboard"] });
      void client.invalidateQueries({ queryKey: ["nr-detail"] });
      void client.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (e) => toast.error(e.message),
  });

  function toggleCategory(cat: string) {
    setCategories((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]));
  }

  const fieldLabel = "text-xs font-medium text-muted-foreground";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="px-6 pt-5 pb-2 text-left">
          <DialogTitle>
            {editId && initial?.supervisorReviewPending
              ? "Complete DSAT review"
              : editId
                ? "Edit negative review"
                : "Add negative review"}
          </DialogTitle>
        </DialogHeader>
        <div className="max-h-[min(70vh,34rem)] space-y-4 overflow-y-auto px-6 pb-6 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className={fieldLabel}>Ticket date</Label>
              <Input type="date" value={ticketDate} onChange={(e) => setTicketDate(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label className={fieldLabel}>Review date</Label>
              <Input type="date" value={reviewDate} onChange={(e) => setReviewDate(e.target.value)} required />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className={fieldLabel}>Ticket number</Label>
            <Input value={ticketNumber} onChange={(e) => setTicketNumber(e.target.value)} required autoComplete="off" />
          </div>
          <div className="space-y-1.5">
            <Label className={fieldLabel}>Agent</Label>
            <Select value={agentId} onValueChange={setAgentId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select agent" />
              </SelectTrigger>
              <SelectContent>
                {agents.data?.agents.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className={fieldLabel}>Summary of issue</Label>
            <Textarea
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder={
                pendingSeniorReview
                  ? `Write your DSAT review summary (replace the auto-fetch placeholder: "${AUTO_FETCH_SUMMARY_PLACEHOLDER}").`
                  : "Briefly summarize the customer's issue and what happened."
              }
              required
              className="min-h-[4.5rem] resize-y"
            />
            {pendingSeniorReview ? (
              <p className="text-xs text-muted-foreground">
                Ticket context was auto-fetched. Enter your review summary after investigating the ticket.
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label className={fieldLabel}>Root cause of DSAT</Label>
            <Select value={rootCause || undefined} onValueChange={setRootCause}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder={pendingSeniorReview ? "Select root cause" : undefined} />
              </SelectTrigger>
              <SelectContent>
                {ROOT_CAUSES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {item}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className={fieldLabel}>Soft skills missing?</Label>
              <Select
                value={softMissing === null ? undefined : softMissing ? "yes" : "no"}
                onValueChange={(v) => {
                  const yes = v === "yes";
                  setSoftMissing(yes);
                  if (!yes) setCategories([]);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={pendingSeniorReview ? "Select" : undefined} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="no">No</SelectItem>
                  <SelectItem value="yes">Yes</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className={fieldLabel}>Coaching needed?</Label>
              <Select
                value={coachingNeeded === null ? undefined : coachingNeeded ? "yes" : "no"}
                onValueChange={(v) => setCoachingNeeded(v === "yes")}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={pendingSeniorReview ? "Select" : undefined} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="no">No</SelectItem>
                  <SelectItem value="yes">Yes</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {softMissing ? (
            <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-3">
              <Label className={fieldLabel}>Soft skills category</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {SOFT_CATEGORIES.map((cat) => (
                  <label key={cat} className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                    <input
                      type="checkbox"
                      checked={categories.includes(cat)}
                      onChange={() => toggleCategory(cat)}
                      className="rounded border-border"
                    />
                    {cat}
                  </label>
                ))}
              </div>
            </div>
          ) : null}
          {coachingNeeded ? (
            <div className="space-y-1.5">
              <Label className={fieldLabel}>Coaching notes</Label>
              <Textarea
                rows={3}
                value={coachingNotes}
                onChange={(e) => setCoachingNotes(e.target.value)}
                placeholder="What was discussed and what should the agent improve?"
                className="min-h-[4.5rem] resize-y"
              />
            </div>
          ) : null}
        </div>
        <DialogFooter className="!mx-0 !mb-0 !flex-row items-center justify-end gap-2 border-t bg-muted/50 px-6 py-4">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => save.mutate()}
            disabled={save.isPending || (pendingSeniorReview && !pendingReviewComplete)}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

