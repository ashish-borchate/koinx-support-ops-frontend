import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { ErrorBlock, LoadingBlock } from "@/components/bits";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SlackMessageSystemPanel } from "@/components/slack-message-system-panel";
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

const ROLE_OPTS: { id: SlackRule["destinations"]["roles"][0]; label: string }[] = [
  { id: "admin", label: "Admin" },
  { id: "supervisor", label: "Supervisor" },
  { id: "senior_agent", label: "Senior Agent" },
  { id: "agent", label: "Agent" },
];

type SlackScopeStatus = {
  granted: string[];
  required: string[];
  missing: string[];
  authOk: boolean;
  authError?: string;
};

type SlackUserRow = {
  hubUserId: string;
  name: string;
  email: string;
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

function SlackUserMappingRow({
  u,
  recheckPending,
  savePending,
  onRecheck,
  onSaveOverride,
}: {
  u: SlackUserRow;
  recheckPending: boolean;
  savePending: boolean;
  onRecheck: () => void;
  onSaveOverride: (payload: { slackEmailOverride: string; manualSlackUserId: string }) => void;
}) {
  const [slackEmailOverride, setSlackEmailOverride] = useState(u.slackEmailOverride);
  const [manualSlackUserId, setManualSlackUserId] = useState(u.manualSlackUserId);
  useEffect(() => {
    setSlackEmailOverride(u.slackEmailOverride);
    setManualSlackUserId(u.manualSlackUserId);
  }, [u.slackEmailOverride, u.manualSlackUserId]);

  const dirty =
    slackEmailOverride !== u.slackEmailOverride || manualSlackUserId !== u.manualSlackUserId;
  const manualIdError = manualSlackUserIdInlineError(manualSlackUserId);

  return (
    <li className="space-y-2 px-3 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium">{u.name}</p>
          <p className="text-xs text-muted-foreground">Hub email: {u.email}</p>
          {u.lookupEmail && u.lookupEmail !== u.email ?
            <p className="text-xs text-muted-foreground">Lookup email: {u.lookupEmail}</p>
          : null}
          {u.slackUserId ?
            <p className="text-xs text-muted-foreground">
              Slack: {u.slackDisplayName || u.slackUserId} ({u.slackUserId})
            </p>
          : null}
          {u.status === "not_found" && (u.lastErrorDetail || u.lastError) ?
            <p className="text-xs text-red-700">{u.lastErrorDetail || u.lastError}</p>
          : null}
        </div>
        <span className="flex items-center gap-2">
          <span
            className={cn(
              "rounded px-2 py-0.5 text-xs capitalize",
              u.status === "matched" && "bg-emerald-100 text-emerald-800",
              u.status === "guest" && "bg-amber-100 text-amber-900",
              u.status === "not_found" && "bg-muted text-muted-foreground",
            )}
          >
            {u.status.replace("_", " ")}
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            disabled={recheckPending}
            onClick={onRecheck}
          >
            {recheckPending ? <Loader2 className="mr-1 size-3 animate-spin" /> : null}
            Re-check
          </Button>
        </span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          <Label className="text-xs">Slack email override</Label>
          <Input
            className="h-8 text-xs"
            placeholder="slack@company.com"
            value={slackEmailOverride}
            onChange={(e) => setSlackEmailOverride(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Slack user ID override</Label>
          <Input
            className="h-8 text-xs font-mono"
            placeholder="U01234567"
            value={manualSlackUserId}
            onChange={(e) => setManualSlackUserId(e.target.value)}
            aria-invalid={Boolean(manualIdError)}
          />
          {manualIdError ?
            <p className="text-xs text-red-700">{manualIdError}</p>
          : null}
        </div>
      </div>
      <div className="flex justify-end">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="h-7 text-xs"
          disabled={!dirty || savePending || Boolean(manualIdError)}
          onClick={() => onSaveOverride({ slackEmailOverride, manualSlackUserId })}
        >
          {savePending ? <Loader2 className="mr-1 size-3 animate-spin" /> : null}
          Save override
        </Button>
      </div>
    </li>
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

  const labelByType = useMemo(() => new Map(catalog.map((c) => [c.eventType, c.label])), [catalog]);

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

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Connection</CardTitle>
          <CardDescription>
            Team channel: #{String(statusQ.data?.teamChannelName || "koinx-support-hub-notifications")}
            {statusQ.data?.teamChannelId ? ` · ${String(statusQ.data.teamChannelId)}` : " · not detected yet"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {scopes ?
            <div className="space-y-2 text-sm">
              <p className="font-medium">Bot token scopes</p>
              {!scopes.authOk && scopes.authError ?
                <p className="text-xs text-red-700">auth.test failed: {scopes.authError}</p>
              : null}
              <div className="flex flex-wrap gap-1.5">
                {scopes.required.map((s) => {
                  const granted = scopes.granted.includes(s);
                  return (
                    <span
                      key={s}
                      className={cn(
                        "rounded border px-2 py-0.5 font-mono text-xs",
                        granted ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-red-200 bg-red-50 text-red-800",
                      )}
                    >
                      {granted ? "✓ " : "✗ "}
                      {s}
                    </span>
                  );
                })}
              </div>
              {scopes.missing.length ?
                <p className="text-xs text-muted-foreground">
                  Missing scopes must be added in the Slack app, then reinstall the bot to the workspace.
                </p>
              : null}
            </div>
          : statusQ.data?.configured === false ?
            <p className="text-sm text-muted-foreground">Slack bot token is not configured on the server.</p>
          : null}
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[14rem] flex-1 space-y-1">
              <Label className="text-xs">Channel ID (manual)</Label>
              <Input
                className="h-8 font-mono text-xs"
                placeholder="C0123ABCDE or G…"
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
              {saveChannelIdMut.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              Save channel ID
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={detectChannelMut.isPending}
              onClick={() => detectChannelMut.mutate()}
            >
              {detectChannelMut.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              Detect channel
            </Button>
            <Button type="button" size="sm" disabled={testSlackMut.isPending} onClick={() => testSlackMut.mutate()}>
              {testSlackMut.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              Send test
            </Button>
          </div>
          <ActionBanner feedback={connFeedback} />
        </CardContent>
      </Card>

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
          <div className="flex flex-wrap gap-4 rounded-lg border p-3 text-sm">
            <div className="space-y-1">
              <Label>Morning digest (IST hour)</Label>
              <Input
                type="number"
                min={0}
                max={23}
                className="w-24"
                defaultValue={Number(statusQ.data?.digestTimes && (statusQ.data.digestTimes as { morningHourIst: number }).morningHourIst) || 9}
                onBlur={(e) => {
                  const morningHourIst = Number(e.target.value);
                  const evening =
                    statusQ.data?.digestTimes && (statusQ.data.digestTimes as { eveningHourIst: number }).eveningHourIst;
                  void api("/api/slack/settings", {
                    method: "PUT",
                    body: JSON.stringify({ digestTimes: { morningHourIst, eveningHourIst: evening ?? 18 } }),
                  }).then(() => statusQ.refetch());
                }}
              />
            </div>
            <div className="space-y-1">
              <Label>Evening digest (IST hour)</Label>
              <Input
                type="number"
                min={0}
                max={23}
                className="w-24"
                defaultValue={Number(statusQ.data?.digestTimes && (statusQ.data.digestTimes as { eveningHourIst: number }).eveningHourIst) || 18}
                onBlur={(e) => {
                  const eveningHourIst = Number(e.target.value);
                  const morning =
                    statusQ.data?.digestTimes && (statusQ.data.digestTimes as { morningHourIst: number }).morningHourIst;
                  void api("/api/slack/settings", {
                    method: "PUT",
                    body: JSON.stringify({ digestTimes: { morningHourIst: morning ?? 9, eveningHourIst } }),
                  }).then(() => statusQ.refetch());
                }}
              />
            </div>
          </div>

          {rules.map((rule) => {
            const meta = catalog.find((c) => c.eventType === rule.eventType);
            return (
              <Card key={rule.eventType}>
                <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0 pb-2">
                  <div>
                    <CardTitle className="text-sm">{meta?.label || labelByType.get(rule.eventType) || rule.eventType}</CardTitle>
                    <CardDescription className="text-xs">{rule.eventType}</CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Label htmlFor={`on-${rule.eventType}`} className="text-xs">
                      On
                    </Label>
                    <input
                      id={`on-${rule.eventType}`}
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={(e) => {
                        const enabled = e.target.checked;
                        patchRule(rule.eventType, { enabled });
                        saveRulesMut.mutate(rules.map((r) => (r.eventType === rule.eventType ? { ...r, enabled } : r)));
                      }}
                    />
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex flex-wrap gap-3">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={rule.destinations.owner}
                        onChange={(e) => patchRule(rule.eventType, { destinations: { ...rule.destinations, owner: e.target.checked } })}
                      />
                      Owner / assignee
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={rule.destinations.teamChannel}
                        onChange={(e) =>
                          patchRule(rule.eventType, { destinations: { ...rule.destinations, teamChannel: e.target.checked } })
                        }
                      />
                      Team channel
                    </label>
                  </div>
                  {usersQ.data?.users.length ?
                    <details className="text-xs">
                      <summary className="cursor-pointer text-muted-foreground">Specific people</summary>
                      <div className="mt-2 max-h-32 overflow-y-auto space-y-1">
                        {usersQ.data.users.map((u) => (
                          <label key={u.hubUserId} className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={rule.destinations.userIds.includes(u.hubUserId)}
                              onChange={(e) => {
                                const userIds = e.target.checked
                                  ? [...rule.destinations.userIds, u.hubUserId]
                                  : rule.destinations.userIds.filter((id) => id !== u.hubUserId);
                                patchRule(rule.eventType, { destinations: { ...rule.destinations, userIds } });
                              }}
                            />
                            {u.name}
                          </label>
                        ))}
                      </div>
                    </details>
                  : null}
                  <div className="flex flex-wrap gap-2">
                    {ROLE_OPTS.map((role) => (
                      <label key={role.id} className="flex items-center gap-1 rounded-md border px-2 py-1 text-xs">
                        <input
                          type="checkbox"
                          checked={rule.destinations.roles.includes(role.id)}
                          onChange={(e) => {
                            const roles = e.target.checked
                              ? [...rule.destinations.roles, role.id]
                              : rule.destinations.roles.filter((x) => x !== role.id);
                            patchRule(rule.eventType, { destinations: { ...rule.destinations, roles } });
                          }}
                        />
                        {role.label}
                      </label>
                    ))}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <div>
                      <Label className="text-xs">Channel style</Label>
                      <Select
                        value={rule.channelStyle}
                        onValueChange={(v) => patchRule(rule.eventType, { channelStyle: v as "plain" | "mention" })}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="plain">Plain</SelectItem>
                          <SelectItem value="mention">@mention person</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {meta?.supportsOverdueOnly ?
                      <label className="flex items-center gap-2 pt-6 text-xs">
                        <input
                          type="checkbox"
                          checked={rule.onlyWhenOverdue}
                          onChange={(e) => patchRule(rule.eventType, { onlyWhenOverdue: e.target.checked })}
                        />
                        Only when overdue
                      </label>
                    : null}
                    <label className="flex items-center gap-2 pt-6 text-xs">
                      <input
                        type="checkbox"
                        checked={rule.respectQuietHours}
                        onChange={(e) => patchRule(rule.eventType, { respectQuietHours: e.target.checked })}
                      />
                      Respect quiet hours
                    </label>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        api<{ text: string }>(`/api/slack/preview/${encodeURIComponent(rule.eventType)}`).then((res) =>
                          setPreviewText(res.text),
                        )
                      }
                    >
                      Preview
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => saveRulesMut.mutate(rules.map((r) => (r.eventType === rule.eventType ? rule : r)))}
                    >
                      Save row
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </TabsContent>

        <TabsContent value="users">
          <p className="mb-3 text-sm text-muted-foreground">
            If Hub Gmail differs from Slack (e.g. Divya, Sayali, Monttu, Aditya, Akshath), set a Slack email or paste their Slack
            user ID, save, then Re-check.
          </p>
          <div className="mb-3 flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" disabled={usersQ.isFetching} onClick={() => void usersQ.refetch()}>
              Refresh list
            </Button>
            <Button type="button" size="sm" disabled={refreshUsersMut.isPending} onClick={() => refreshUsersMut.mutate()}>
              {refreshUsersMut.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              Re-check all (Slack API)
            </Button>
          </div>
          <ActionBanner feedback={usersFeedback} />
          {usersQ.isLoading ? <LoadingBlock label="Loading users…" /> : null}
          <ul className="divide-y rounded-lg border text-sm">
            {usersQ.data?.users.map((u) => (
              <SlackUserMappingRow
                key={u.hubUserId}
                u={u}
                recheckPending={recheckId === u.hubUserId}
                savePending={saveOverrideId === u.hubUserId}
                onRecheck={() => recheckUserMut.mutate(u.hubUserId)}
                onSaveOverride={(payload) =>
                  saveOverrideMut.mutate({ hubUserId: u.hubUserId, ...payload })
                }
              />
            ))}
          </ul>
        </TabsContent>

        <TabsContent value="log">
          <ul className="divide-y rounded-lg border text-xs">
            {logQ.data?.items.map((row) => (
              <li key={row.id} className="space-y-0.5 px-3 py-2">
                <p className="font-medium">{row.hubEventType || row.preview}</p>
                <p className="text-muted-foreground">
                  {new Date(row.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} · {row.recipientKind} ·{" "}
                  <span className={row.status === "failed" ? "text-red-600" : ""}>{row.status}</span>
                  {row.error ? ` · ${row.error}` : ""}
                </p>
              </li>
            ))}
          </ul>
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