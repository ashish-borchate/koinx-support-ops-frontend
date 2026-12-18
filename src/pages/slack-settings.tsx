import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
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

export function SlackSettingsPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState("rules");
  const [previewText, setPreviewText] = useState<string | null>(null);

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
    queryFn: () => api<{ users: { hubUserId: string; name: string; email: string; status: string; lastError: string }[] }>(
      "/api/slack/users",
    ),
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
          Alerts start off. Turn on routing per event when you are ready. Bot token is configured on the server.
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
        <CardContent className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              api("/api/slack/detect-channel", { method: "POST" }).then(() => {
                toast.success("Channel detection requested");
                void statusQ.refetch();
              })
            }
          >
            Detect channel
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() =>
              api("/api/slack/test", { method: "POST" }).then(() => toast.success("Test messages queued — check Slack and Send log"))
            }
          >
            Send test
          </Button>
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="rules">Rules</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="log">Send log</TabsTrigger>
        </TabsList>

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
          <div className="mb-3 flex gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => usersQ.refetch()}>
              Refresh list
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() =>
                api("/api/slack/users/refresh", { method: "POST" }).then(() => {
                  toast.success("User mapping refresh started");
                  void usersQ.refetch();
                })
              }
            >
              Re-check all (Slack API)
            </Button>
          </div>
          {usersQ.isLoading ? <LoadingBlock label="Loading users…" /> : null}
          <ul className="divide-y rounded-lg border text-sm">
            {usersQ.data?.users.map((u) => (
              <li key={u.hubUserId} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span>
                  {u.name} · {u.email}
                </span>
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
                    onClick={() =>
                      api(`/api/slack/users/${u.hubUserId}/recheck`, { method: "POST" }).then(() => usersQ.refetch())
                    }
                  >
                    Re-check
                  </Button>
                </span>
              </li>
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