import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { LoadingBlock } from "@/components/bits";
import { api } from "@/lib/api";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type MessageTypeRow = {
  id: string;
  label: string;
  description: string;
  audience: string;
  scheduleKind: string;
  defaultHourIst?: number;
  defaultMinuteIst?: number;
  editableTime: boolean;
};

type Settings = {
  paused: boolean;
  mode: "TEST" | "LIVE";
  adminRecipientUserId: string;
  useLegacyRules: boolean;
  types: Record<string, { enabled: boolean; hourIst?: number; minuteIst?: number }>;
};

const GROUP_ORDER = ["agent", "supervisor", "senior_agent", "admin", "channel"] as const;
const GROUP_LABEL: Record<string, string> = {
  agent: "Agents",
  supervisor: "Prabhat (supervisor)",
  senior_agent: "Harsh (senior agent)",
  admin: "Ashish (admin)",
  channel: "Team channel",
};

export function SlackMessageSystemPanel({ adminUsers }: { adminUsers: { id: string; name: string }[] }) {
  const qc = useQueryClient();
  const [preview, setPreview] = useState<string | null>(null);

  const q = useQuery({
    queryKey: ["slack-message-system"],
    queryFn: () => api<{ settings: Settings; types: MessageTypeRow[] }>("/api/slack/message-system"),
  });

  const save = useMutation({
    mutationFn: (body: Partial<Settings>) =>
      api<Settings>("/api/slack/message-system", { method: "PUT", body: JSON.stringify(body) }),
    onSuccess: () => {
      toast.success("Message settings saved");
      void qc.invalidateQueries({ queryKey: ["slack-message-system"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const previewM = useMutation({
    mutationFn: (typeId: string) =>
      api<{ text: string }>("/api/slack/message-system/preview", {
        method: "POST",
        body: JSON.stringify({ typeId }),
      }),
    onSuccess: (data) => setPreview(data.text),
    onError: (e: Error) => toast.error(e.message),
  });

  const settings = q.data?.settings;
  const types = q.data?.types ?? [];

  const grouped = useMemo(() => {
    const map = new Map<string, MessageTypeRow[]>();
    for (const t of types) {
      const list = map.get(t.audience) || [];
      list.push(t);
      map.set(t.audience, list);
    }
    return GROUP_ORDER.filter((g) => map.has(g)).map((g) => ({ id: g, label: GROUP_LABEL[g] || g, rows: map.get(g)! }));
  }, [types]);

  if (q.isLoading) return <LoadingBlock label="Loading message types…" />;
  if (!settings) return null;

  const patchType = (id: string, patch: Partial<{ enabled: boolean; hourIst: number; minuteIst: number }>) => {
    save.mutate({
      ...settings,
      types: { ...settings.types, [id]: { ...settings.types[id], ...patch } },
    });
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Global</CardTitle>
          <CardDescription>
            TEST mode sends every message only to the admin recipient, prefixed with the intended recipient. Start in TEST until you switch to LIVE.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-6">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={!settings.paused}
              onChange={(e) => save.mutate({ ...settings, paused: !e.target.checked })}
            />
            <Label>Slack messages active</Label>
          </div>
          <div className="space-y-1">
            <Label>Mode</Label>
            <Select
              value={settings.mode}
              onValueChange={(mode) => save.mutate({ ...settings, mode: mode as "TEST" | "LIVE" })}
            >
              <SelectTrigger className="w-[140px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="TEST">TEST</SelectItem>
                <SelectItem value="LIVE">LIVE</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Admin alerts recipient</Label>
            <Select
              value={settings.adminRecipientUserId}
              onValueChange={(id) => save.mutate({ ...settings, adminRecipientUserId: id })}
            >
              <SelectTrigger className="w-[220px]">
                <SelectValue placeholder="Admin" />
              </SelectTrigger>
              <SelectContent>
                {adminUsers.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {grouped.map((group) => (
        <Card key={group.id}>
          <CardHeader>
            <CardTitle className="text-base">{group.label}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {group.rows.map((row) => {
              const st = settings.types[row.id];
              return (
                <div
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{row.label}</p>
                    <p className="text-xs text-muted-foreground">{row.description}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {row.editableTime ? (
                      <input
                        type="time"
                        className="h-8 rounded border bg-card px-2 text-xs"
                        value={`${String(st?.hourIst ?? row.defaultHourIst ?? 9).padStart(2, "0")}:${String(st?.minuteIst ?? 0).padStart(2, "0")}`}
                        onChange={(e) => {
                          const [h, m] = e.target.value.split(":").map(Number);
                          patchType(row.id, { hourIst: h, minuteIst: m });
                        }}
                      />
                    ) : null}
                    <input
                      type="checkbox"
                      checked={Boolean(st?.enabled)}
                      onChange={(e) => patchType(row.id, { enabled: e.target.checked })}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={previewM.isPending}
                      onClick={() => previewM.mutate(row.id)}
                    >
                      Preview
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ))}

      {preview ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Preview</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="whitespace-pre-wrap text-sm">{preview}</pre>
          </CardContent>
        </Card>
      ) : null}

      {save.isPending ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-3 animate-spin" /> Saving…
        </p>
      ) : null}
    </div>
  );
}