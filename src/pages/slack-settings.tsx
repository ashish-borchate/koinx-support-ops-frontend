import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { ErrorBlock, LoadingBlock } from "@/components/bits";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SlackMessageSystemPanel } from "@/components/slack-message-system-panel";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type SlackRule = {
  eventType: string;
  enabled: boolean;
  destinations: {
    owner: boolean;
    roles: ("admin" | "supervisor" | "senior_agent" | "agent")[];
    userIds: string[];
    teamChannel: boolean;
  };
  channelStyle: "plain" | "mention";
  onlyWhenOverdue: boolean;
  respectQuietHours: boolean;
};

type CatalogEntry = { eventType: string; label: string; category: string; supportsOverdueOnly?: boolean };

type SlackScopeStatus = {
  granted: string[];
  required: string[];
  missing: string[];
  authOk: boolean;
  authError?: string;
};

const SUPPORT_ROLE_KEYS = new Set(["agent", "training_agent", "supervisor", "senior_agent", "admin"]);

type SlackUserRow = {
  hubUserId: string;
  name: string;
  email: string;
  roleKey?: string;
  status: string;
  lastError: string;
  lastErrorDetail?: string;
  slackUserId: string;
  slackDisplayName: string;
  slackEmailOverride: string;
  manualSlackUserId: string;
  lookupEmail: string;
};

type SlackActionFeedback = { kind: "success" | "error"; message: string } | null;

function manualSlackUserIdInlineError(raw: string): string | null {
  const id = raw.trim();
  if (!id) return null;
  if (id.startsWith("D")) {
    return "This is a DM channel ID (D…). Open the member's profile in Slack → ⋮ → Copy member ID (starts with U or W).";
  }
  if (!/^[UW][A-Z0-9]+$/i.test(id)) {
    return "Member ID must start with U or W.";
  }
  return null;
}

function ActionBanner({ feedback }: { feedback: SlackActionFeedback }) {
  if (!feedback) return null;
  return (
    <p
      className={cn(
        "mt-3 rounded-md border px-3 py-2 text-sm",
        feedback.kind === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-red-200 bg-red-50 text-red-900",
      )}
      role="status"
    >
      {feedback.message}
    </p>
  );
}

function roleLabel(roleKey?: string) {
  if (!roleKey) return "—";
  return roleKey.replace(/_/g, " ");
}

function SlackMatchChip({ status }: { status: string }) {
  const label = status === "matched" ? "Matched" : status === "guest" ? "Guest" : "Not found";
  return (
    <span
      className={cn(
        "rounded px-1.5 py-0.5 text-xs",
        status === "matched" && "bg-emerald-100 text-emerald-800",
        status === "guest" && "bg-amber-100 text-amber-900",
        status === "not_found" && "bg-red-100 text-red-800",
      )}
    >
      {label}
    </span>
  );
}

function SlackUserTableRow({
  u,
  recheckPending,
  savePending,
  editing,
  onEdit,
  onRecheck,
  onSaveOverride,
  onCancelEdit,
}: {
  u: SlackUserRow;
  recheckPending: boolean;
  savePending: boolean;
  editing: boolean;
  onEdit: () => void;
  onRecheck: () => void;
  onSaveOverride: (payload: { slackEmailOverride: string; manualSlackUserId: string }) => void;
  onCancelEdit: () => void;
}) {
  const [slackEmailOverride, setSlackEmailOverride] = useState(u.slackEmailOverride);
  const [manualSlackUserId, setManualSlackUserId] = useState(u.manualSlackUserId);
  useEffect(() => {
    setSlackEmailOverride(u.slackEmailOverride);
    setManualSlackUserId(u.manualSlackUserId);
  }, [u.slackEmailOverride, u.manualSlackUserId, editing]);

  const manualIdError = manualSlackUserIdInlineError(manualSlackUserId);

  return (
    <>
      <tr className="border-b text-sm">
        <td className="px-2 py-2 font-medium">{u.name}</td>
        <td className="px-2 py-2 capitalize text-muted-foreground">{roleLabel(u.roleKey)}</td>
        <td className="px-2 py-2 text-xs text-muted-foreground">{u.email}</td>
        <td className="px-2 py-2">
          <SlackMatchChip status={u.status} />
        </td>
        <td className="px-2 py-2 text-xs text-muted-foreground">{u.slackDisplayName || u.slackUserId || "—"}</td>
        <td className="px-2 py-2 text-right">
          <Button type="button" size="icon" variant="ghost" className="size-8" disabled={recheckPending} onClick={onRecheck}>
            {recheckPending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
          </Button>
          <Button type="button" size="icon" variant="ghost" className="size-8" onClick={onEdit}>
            <Pencil className="size-4" />
          </Button>
        </td>
      </tr>
      {editing ? (
        <tr className="border-b bg-muted/30">
          <td colSpan={6} className="px-3 py-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Slack email</Label>
                <Input className="h-8 text-xs" value={slackEmailOverride} onChange={(e) => setSlackEmailOverride(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Slack member ID (U…)</Label>
                <Input
                  className="h-8 font-mono text-xs"
                  value={manualSlackUserId}
                  onChange={(e) => setManualSlackUserId(e.target.value)}
                />
                {manualIdError ? <p className="text-xs text-red-700">{manualIdError}</p> : null}
              </div>
            </div>
            <div className="mt-2 flex justify-end gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={onCancelEdit}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={savePending || Boolean(manualIdError)}
                onClick={() => onSaveOverride({ slackEmailOverride, manualSlackUserId })}
              >
                {savePending ? <Loader2 className="mr-1 size-3 animate-spin" /> : null}
                Save
              </Button>
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}

export function SlackSettingsPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState("messages");
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [connFeedback, setConnFeedback] = useState<SlackActionFeedback>(null);
  const [teamChannelIdInput, setTeamChannelIdInput] = useState("");
  const [usersFeedback, setUsersFeedback] = useState<SlackActionFeedback>(null);
  const [recheckId, setRecheckId] = useState<string | null>(null);
  const [saveOverrideId, setSaveOverrideId] = useState<string | null>(null);
  const [editUserId, setEditUserId] = useState<string | null>(null);
  const [connDetailsOpen, setConnDetailsOpen] = useState(false);
  const [usersProblemsOnly, setUsersProblemsOnly] = useState(false);
  const [showAllHubUsers, setShowAllHubUsers] = useState(false);
  const [logMsgFilter, setLogMsgFilter] = useState("");
  const [logStatusFilter, setLogStatusFilter] = useState("all");

  const statusQ = useQuery({
    queryKey: ["slack-status"],
    queryFn: () => api<Record<string, unknown>>("/api/slack/status"),
    enabled: can("notification_center.manage"),
  });

  const catalogQ = useQuery({
    queryKey: ["slack-catalog"],
    queryFn: () => api<{ catalog: CatalogEntry[]; rules: SlackRule[] }>("/api/slack/catalog"),
    enabled: can("notification_center.manage"),
  });

  const usersQ = useQuery({
    queryKey: ["slack-users"],
    queryFn: () => api<{ users: SlackUserRow[] }>("/api/slack/users"),
    enabled: can("notification_center.manage") && (tab === "users" || tab === "rules"),
  });

  const logQ = useQuery({
    queryKey: ["slack-send-log"],
    queryFn: () => api<{ items: { id: string; at: string; hubEventType: string; recipientKind: string; status: string; error: string; preview: string }[] }>(
      "/api/slack/send-log",
    ),
    enabled: can("notification_center.manage") && tab === "log",
  });

  const [localRules, setLocalRules] = useState<SlackRule[] | null>(null);
  const rules = localRules ?? catalogQ.data?.rules ?? [];
  const catalog = catalogQ.data?.catalog ?? [];

  const saveRulesMut = useMutation({
    mutationFn: (payload: SlackRule[]) => api("/api/slack/rules", { method: "PUT", body: JSON.stringify({ rules: payload }) }),
    onSuccess: () => {
      toast.success("Slack rules saved");
      void qc.invalidateQueries({ queryKey: ["slack-catalog"] });
      setLocalRules(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  useEffect(() => {
    const id = statusQ.data?.teamChannelId;
    if (typeof id === "string") setTeamChannelIdInput(id);
  }, [statusQ.data?.teamChannelId]);

  const saveChannelIdMut = useMutation({
    mutationFn: (channelId: string) =>
      api<Record<string, unknown>>("/api/slack/settings", {
        method: "PUT",
        body: JSON.stringify({ teamChannelId: channelId }),
      }),
    onSuccess: async () => {
      setConnFeedback({ kind: "success", message: "Team channel ID saved and validated with Slack." });
      toast.success("Channel ID saved");
      await statusQ.refetch();
    },
    onError: (e: Error) => {
      setConnFeedback({ kind: "error", message: e.message });
      toast.error(e.message);
    },
  });

  const detectChannelMut = useMutation({
    mutationFn: () =>
      api<{ ok: boolean; message: string; channelId?: string }>("/api/slack/detect-channel", { method: "POST" }),
    onSuccess: (data) => {
      setConnFeedback({ kind: data.ok ? "success" : "error", message: data.message });
      if (data.ok) toast.success(data.message);
      else toast.error(data.message);
      void statusQ.refetch();
    },
    onError: (e: Error) => {
      setConnFeedback({ kind: "error", message: e.message });
      toast.error(e.message);
    },
  });

  const testSlackMut = useMutation({
    mutationFn: () =>
      api<{ ok: boolean; message: string; dm: { ok: boolean; message: string }; channel: { ok: boolean; message: string } }>(
        "/api/slack/test",
        { method: "POST" },
      ),
    onSuccess: (data) => {
      setConnFeedback({ kind: data.ok ? "success" : "error", message: data.message });
      if (data.ok) toast.success(data.message);
      else toast.error(data.message);
      void logQ.refetch();
    },
    onError: (e: Error) => {
      setConnFeedback({ kind: "error", message: e.message });
      toast.error(e.message);
    },
  });

  const refreshUsersMut = useMutation({
    mutationFn: () =>
      api<{ ok: boolean; message: string; matched: number; notFound: number; guest: number }>("/api/slack/users/refresh", {
        method: "POST",
      }),
    onSuccess: async (data) => {
      setUsersFeedback({ kind: data.ok ? "success" : "error", message: data.message });
      if (data.ok) toast.success(data.message);
      else toast.error(data.message);
      await qc.invalidateQueries({ queryKey: ["slack-users"] });
      void statusQ.refetch();
    },
    onError: (e: Error) => {
      setUsersFeedback({ kind: "error", message: e.message });
      toast.error(e.message);
    },
  });

  const recheckUserMut = useMutation({
    mutationFn: (hubUserId: string) =>
      api<{ ok: boolean; message: string; user: SlackUserRow }>(`/api/slack/users/${hubUserId}/recheck`, { method: "POST" }),
    onMutate: (hubUserId) => setRecheckId(hubUserId),
    onSettled: () => setRecheckId(null),
    onSuccess: async (data) => {
      setUsersFeedback({ kind: data.ok ? "success" : "error", message: data.message });
      if (data.ok) toast.success(data.message);
      else toast.error(data.message);
      await qc.invalidateQueries({ queryKey: ["slack-users"] });
    },
    onError: (e: Error) => {
      setUsersFeedback({ kind: "error", message: e.message });
      toast.error(e.message);
    },
  });

  const saveOverrideMut = useMutation({
    mutationFn: (input: { hubUserId: string; slackEmailOverride: string; manualSlackUserId: string }) =>
      api<{ ok: boolean; message: string; user: SlackUserRow }>(`/api/slack/users/${input.hubUserId}/override`, {
        method: "PUT",
        body: JSON.stringify({
          slackEmailOverride: input.slackEmailOverride,
          manualSlackUserId: input.manualSlackUserId,
        }),
      }),
    onMutate: (input) => setSaveOverrideId(input.hubUserId),
    onSettled: () => setSaveOverrideId(null),
    onSuccess: async (data) => {
      toast.success(data.message);
      await qc.invalidateQueries({ queryKey: ["slack-users"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const scopes = statusQ.data?.scopes as SlackScopeStatus | null | undefined;
  const scopesOk = scopes ? scopes.missing.length === 0 && scopes.authOk : Boolean(statusQ.data?.configured);
  const scopeCount = scopes ? `${scopes.granted.filter((s) => scopes.required.includes(s)).length}/${scopes.required.length}` : "—";
  const channelName = String(statusQ.data?.teamChannelName || "koinx-support-hub-notifications");

  const filteredUsers = useMemo(() => {
    let list = usersQ.data?.users ?? [];
    if (!showAllHubUsers) {
      list = list.filter((u) => u.roleKey && SUPPORT_ROLE_KEYS.has(u.roleKey));
    }
    if (usersProblemsOnly) {
      list = list.filter((u) => u.status !== "matched");
    }
    return list;
  }, [usersQ.data?.users, showAllHubUsers, usersProblemsOnly]);

  const logItems = useMemo(() => {
    let items = logQ.data?.items ?? [];
    if (logMsgFilter.trim()) {
      const q = logMsgFilter.trim().toLowerCase();
      items = items.filter((r) => (r.hubEventType || r.preview || "").toLowerCase().includes(q));
    }
    if (logStatusFilter !== "all") {
      items = items.filter((r) => r.status === logStatusFilter);
    }
    return items;
  }, [logQ.data?.items, logMsgFilter, logStatusFilter]);

  const patchRule = (eventType: string, patch: Partial<SlackRule>) => {
    setLocalRules(
      rules.map((r) => (r.eventType === eventType ? { ...r, ...patch, destinations: { ...r.destinations, ...(patch.destinations || {}) } } : r)),
    );
  };

  if (!can("notification_center.manage")) return <ErrorBlock message="You do not have permission to manage Slack settings." />;
  if (catalogQ.isPending || statusQ.isPending) return <LoadingBlock label="Loading Slack settings…" />;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-1">
      <div>
        <h1 className="text-2xl font-semibold">Slack</h1>
        <p className="text-sm text-muted-foreground">
          Message types replace the old per-event rules. Keep TEST mode until routing is verified. Bot token is configured on the server.
        </p>
      </div>

      <div className="text-sm">
        <p className={cn("flex flex-wrap items-center gap-2", !scopesOk && "text-red-700")}>
          <span className={cn("inline-block size-2 rounded-full", scopesOk ? "bg-emerald-500" : "bg-red-500")} aria-hidden />
          {scopesOk ?
            <span>
              Connected · #{channelName} · {scopeCount} scopes ✓
            </span>
          : <span>Connection issue — check bot token and scopes</span>}
          <button
            type="button"
            className="text-primary underline-offset-2 hover:underline"
            onClick={() => setConnDetailsOpen((v) => !v)}
          >
            Details
          </button>
        </p>
        {!scopesOk && scopes?.authError ? <p className="mt-1 text-xs text-red-700">{scopes.authError}</p> : null}
        {connDetailsOpen ? (
          <div className="mt-3 space-y-3 rounded-lg border p-3">
            {scopes ?
              <ul className="space-y-0.5 font-mono text-xs text-muted-foreground">
                {scopes.required.map((s) => (
                  <li key={s}>{scopes.granted.includes(s) ? "✓" : "✗"} {s}</li>
                ))}
              </ul>
            : null}
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[14rem] flex-1 space-y-1">
                <Label className="text-xs">Channel ID</Label>
                <Input
                  className="h-8 font-mono text-xs"
                  value={teamChannelIdInput}
                  onChange={(e) => setTeamChannelIdInput(e.target.value.trim().toUpperCase())}
                />
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={saveChannelIdMut.isPending || !teamChannelIdInput.trim()}
                onClick={() => saveChannelIdMut.mutate(teamChannelIdInput.trim())}
              >
                Save
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" disabled={detectChannelMut.isPending} onClick={() => detectChannelMut.mutate()}>
                Detect channel
              </Button>
              <Button type="button" size="sm" disabled={testSlackMut.isPending} onClick={() => testSlackMut.mutate()}>
                Send test
              </Button>
            </div>
            <ActionBanner feedback={connFeedback} />
          </div>
        ) : null}
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="messages">Messages</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="log">Send log</TabsTrigger>
          <TabsTrigger value="rules">Advanced</TabsTrigger>
        </TabsList>

        <TabsContent value="messages" className="space-y-4">
          <SlackMessageSystemPanel
            adminUsers={(usersQ.data?.users ?? [])
              .filter((u) => u.email && !u.email.toLowerCase().includes("punit@"))
              .map((u) => ({ id: u.hubUserId, name: u.name }))}
          />
        </TabsContent>

        <TabsContent value="rules" className="space-y-4">
          <details className="rounded-lg border p-3 text-sm">
            <summary className="cursor-pointer font-medium">Show legacy rules (not used by the message system)</summary>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="px-2 py-2">Event</th>
                    <th className="px-2 py-2">On</th>
                    <th className="px-2 py-2">Channel</th>
                    <th className="px-2 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {rules.map((rule) => {
                    const meta = catalog.find((c) => c.eventType === rule.eventType);
                    return (
                      <tr key={rule.eventType} className="border-b">
                        <td className="px-2 py-2">
                          <p className="font-medium">{meta?.label || rule.eventType}</p>
                          <p className="text-muted-foreground">{rule.eventType}</p>
                        </td>
                        <td className="px-2 py-2">
                          <ToggleSwitch
                            checked={rule.enabled}
                            onCheckedChange={(enabled) => {
                              patchRule(rule.eventType, { enabled });
                              saveRulesMut.mutate(rules.map((r) => (r.eventType === rule.eventType ? { ...r, enabled } : r)));
                            }}
                            aria-label={`Toggle ${rule.eventType}`}
                          />
                        </td>
                        <td className="px-2 py-2">
                          <label className="flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={rule.destinations.teamChannel}
                              onChange={(e) =>
                                patchRule(rule.eventType, {
                                  destinations: { ...rule.destinations, teamChannel: e.target.checked },
                                })
                              }
                            />
                            Team
                          </label>
                        </td>
                        <td className="px-2 py-2 text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7"
                            onClick={() => saveRulesMut.mutate(rules.map((r) => (r.eventType === rule.eventType ? rule : r)))}
                          >
                            Save
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>
        </TabsContent>

        <TabsContent value="users">
          <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
            <Button type="button" size="sm" disabled={refreshUsersMut.isPending} onClick={() => refreshUsersMut.mutate()}>
              {refreshUsersMut.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              Re-check all
            </Button>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={usersProblemsOnly} onChange={(e) => setUsersProblemsOnly(e.target.checked)} />
              Show problems only
            </label>
            <button type="button" className="text-xs text-primary underline" onClick={() => setShowAllHubUsers((v) => !v)}>
              {showAllHubUsers ? "Show support users only" : "Show all users"}
            </button>
          </div>
          <ActionBanner feedback={usersFeedback} />
          {usersQ.isLoading ? <LoadingBlock label="Loading users…" /> : null}
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-2 py-2 font-medium">Name</th>
                  <th className="px-2 py-2 font-medium">Role</th>
                  <th className="px-2 py-2 font-medium">Hub email</th>
                  <th className="px-2 py-2 font-medium">Slack match</th>
                  <th className="px-2 py-2 font-medium">Slack name</th>
                  <th className="px-2 py-2 text-right font-medium" />
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => (
                  <SlackUserTableRow
                    key={u.hubUserId}
                    u={u}
                    editing={editUserId === u.hubUserId}
                    recheckPending={recheckId === u.hubUserId}
                    savePending={saveOverrideId === u.hubUserId}
                    onEdit={() => setEditUserId(u.hubUserId)}
                    onCancelEdit={() => setEditUserId(null)}
                    onRecheck={() => recheckUserMut.mutate(u.hubUserId)}
                    onSaveOverride={(payload) => {
                      saveOverrideMut.mutate(
                        { hubUserId: u.hubUserId, ...payload },
                        { onSuccess: () => setEditUserId(null) },
                      );
                    }}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="log">
          <div className="mb-3 flex flex-wrap items-end gap-2 text-sm">
            <Input
              className="h-8 min-w-[8rem] flex-1 text-xs"
              placeholder="Filter message…"
              value={logMsgFilter}
              onChange={(e) => setLogMsgFilter(e.target.value)}
            />
            <Select value={logStatusFilter} onValueChange={setLogStatusFilter}>
              <SelectTrigger className="h-8 w-[8rem] text-xs">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="sent">Sent</SelectItem>
                <SelectItem value="test">Test</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
                <SelectItem value="skipped">Skipped</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-2 py-2">Time (IST)</th>
                  <th className="px-2 py-2">Message</th>
                  <th className="px-2 py-2">Recipient</th>
                  <th className="px-2 py-2">Status</th>
                  <th className="px-2 py-2" />
                </tr>
              </thead>
              <tbody>
                {logItems.map((row) => (
                  <tr key={row.id} className="border-b">
                    <td className="whitespace-nowrap px-2 py-2">
                      {new Date(row.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                    </td>
                    <td className="px-2 py-2">{row.hubEventType || row.preview}</td>
                    <td className="px-2 py-2 text-muted-foreground">{row.recipientKind}</td>
                    <td className="px-2 py-2">
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 capitalize",
                          row.status === "failed" && "bg-red-100 text-red-800",
                          row.status === "sent" && "bg-emerald-100 text-emerald-800",
                          row.status === "test" && "bg-amber-100 text-amber-900",
                        )}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="px-2 py-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7"
                        onClick={() => setPreviewText(row.preview || row.hubEventType)}
                      >
                        View
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>
      </Tabs>

      {previewText ?
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Message preview</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="whitespace-pre-wrap text-sm">{previewText}</pre>
            <Button type="button" size="sm" variant="ghost" className="mt-2" onClick={() => setPreviewText(null)}>
              Close
            </Button>
          </CardContent>
        </Card>
      : null}
    </div>
  );
}