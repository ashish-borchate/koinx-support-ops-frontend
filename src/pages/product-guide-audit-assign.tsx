import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Empty, ErrorBlock, LoadingBlock, PageHeader } from "@/components/bits";
import { StatCard } from "@/components/filter-stat";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { STALE } from "@/lib/query-client";

type AssignmentRow = {
  id: string;
  agentId: string;
  agentName: string;
  guideId: string;
  guideTitle: string;
  dueDateIst: string;
  workDateIst: string;
  status: string;
  isLate: boolean;
};

type Metrics = {
  onTimeAuditPercent: number | null;
  issuesFoundPerAudit: number | null;
  guidesNeverAuditedCount: number;
  guidesNeverAuditedLast60Days: { guideId: string; title: string }[];
};

function canManage(roleKey?: string) {
  return roleKey === "admin" || roleKey === "supervisor";
}

export function ProductGuideAuditAssignPage() {
  const { effective } = useAuth();
  const client = useQueryClient();
  const [dateIst, setDateIst] = useState(() => new Date().toISOString().slice(0, 10));
  const [reassignId, setReassignId] = useState("");
  const [targetAgentId, setTargetAgentId] = useState("");
  const [pinGuideId, setPinGuideId] = useState("");

  const assignments = useQuery({
    queryKey: ["pg-audit-assignments", dateIst],
    queryFn: () => api<{ assignments: AssignmentRow[] }>(`/api/product-guides/audit-assign/assignments?dateIst=${dateIst}`),
    enabled: canManage(effective?.roleKey),
    staleTime: STALE.operational,
  });

  const pins = useQuery({
    queryKey: ["pg-audit-pins"],
    queryFn: () => api<{ pins: { guideId: string; title: string }[] }>("/api/product-guides/audit-assign/pins"),
    enabled: canManage(effective?.roleKey),
    staleTime: STALE.operational,
  });

  const metrics = useQuery({
    queryKey: ["pg-audit-metrics"],
    queryFn: () => api<Metrics>("/api/product-guides/audit-assign/metrics"),
    enabled: canManage(effective?.roleKey),
    staleTime: STALE.operational,
  });

  const settings = useQuery({
    queryKey: ["pg-audit-settings"],
    queryFn: () =>
      api<{ settings: { guidesPerWorkingDay: number; agentCooldownDays: number } }>(
        "/api/product-guides/audit-assign/settings",
      ),
    enabled: canManage(effective?.roleKey),
  });

  const pinGuide = useMutation({
    mutationFn: (pinned: boolean) =>
      api(`/api/product-guides/audit-assign/pins/${pinGuideId.trim()}`, {
        method: "POST",
        body: JSON.stringify({ pinned }),
      }),
    onSuccess: () => {
      toast.success("Pin updated");
      setPinGuideId("");
      void client.invalidateQueries({ queryKey: ["pg-audit-pins"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const reassign = useMutation({
    mutationFn: () =>
      api(`/api/product-guides/audit-assign/assignments/${reassignId}/reassign`, {
        method: "POST",
        body: JSON.stringify({ agentId: targetAgentId }),
      }),
    onSuccess: () => {
      toast.success("Assignment reassigned");
      setReassignId("");
      setTargetAgentId("");
      void client.invalidateQueries({ queryKey: ["pg-audit-assignments"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const agentOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of assignments.data?.assignments ?? []) map.set(row.agentId, row.agentName);
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [assignments.data]);

  if (!canManage(effective?.roleKey)) {
    return <ErrorBlock message="Guide audit assignment admin is for Supervisor and Admin only." />;
  }
  if (assignments.isLoading || metrics.isLoading) return <LoadingBlock page />;
  if (assignments.isError) return <ErrorBlock message={assignments.error.message} />;

  const m = metrics.data;
  const rows = assignments.data?.assignments ?? [];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Knowledge" title="Guide audit assignments" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Guides per working day</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {settings.data?.settings.guidesPerWorkingDay ?? "—"}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">On-time audit %</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {m?.onTimeAuditPercent != null ? `${m.onTimeAuditPercent}%` : "—"}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Issues per audit</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {m?.issuesFoundPerAudit != null ? m.issuesFoundPerAudit : "—"}
          </CardContent>
        </Card>
        <StatCard label="Never audited (60d)" value={m?.guidesNeverAuditedCount ?? 0} />
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Pinned must-audit guides</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="text-xs">Published guide ID</label>
              <Input
                value={pinGuideId}
                onChange={(e) => setPinGuideId(e.target.value)}
                placeholder="24-char guide id"
                className="w-[18rem]"
              />
            </div>
            <Button
              type="button"
              size="sm"
              disabled={!pinGuideId.trim() || pinGuide.isPending}
              onClick={() => pinGuide.mutate(true)}
            >
              Pin must-audit
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!pinGuideId.trim() || pinGuide.isPending}
              onClick={() => pinGuide.mutate(false)}
            >
              Unpin
            </Button>
          </div>
          {pins.data?.pins?.length ? (
            <ul className="list-disc pl-5 space-y-1">
              {pins.data.pins.map((p) => (
                <li key={p.guideId}>{p.title}</li>
              ))}
            </ul>
          ) : (
            <p>No guides pinned yet.</p>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="text-xs text-muted-foreground">Assignment date (IST)</label>
          <Input type="date" value={dateIst} onChange={(e) => setDateIst(e.target.value)} className="w-[11rem]" />
        </div>
      </div>

      {rows.length === 0 ? (
        <Empty title="No assignments" body="No guide audit assignments for this date." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[var(--shadow-card)]">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Agent</th>
                <th className="px-3 py-3 font-medium">Guide</th>
                <th className="px-3 py-3 font-medium">Status</th>
                <th className="px-3 py-3 font-medium">Late</th>
                <th className="px-3 py-3 font-medium" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-border/60">
                  <td className="px-4 py-3">{row.agentName}</td>
                  <td className="px-3 py-3">{row.guideTitle}</td>
                  <td className="px-3 py-3 capitalize">{row.status}</td>
                  <td className="px-3 py-3">{row.isLate ? "Yes" : "—"}</td>
                  <td className="px-3 py-3 text-right">
                    {row.status === "pending" ? (
                      <Button type="button" size="sm" variant="outline" onClick={() => setReassignId(row.id)}>
                        Reassign
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {reassignId ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Manual reassign</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-end gap-3">
            <Select value={targetAgentId} onValueChange={setTargetAgentId}>
              <SelectTrigger className="w-[220px]">
                <SelectValue placeholder="Target agent" />
              </SelectTrigger>
              <SelectContent>
                {agentOptions.map(([id, name]) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              disabled={!targetAgentId || reassign.isPending}
              onClick={() => reassign.mutate()}
            >
              Confirm reassign
            </Button>
            <Button type="button" variant="ghost" onClick={() => setReassignId("")}>
              Cancel
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}