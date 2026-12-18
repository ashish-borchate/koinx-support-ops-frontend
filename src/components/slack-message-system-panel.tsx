import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Eye, Loader2, Send } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoadingBlock } from "@/components/bits";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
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
  supervisor: "Prabhat",
  senior_agent: "Harsh",
  admin: "Admin",
  channel: "Channel",
};

const SCHEDULE_LABEL: Record<string, string> = {
  instant: "Instant",
  shift_start: "Shift start",
  shift_mid: "Mid-shift",
  shift_wrap: "Pre wrap-up",
  shift_guides: "Before shift end",
  daily_fixed: "Daily",
  scheduled_poll: "Scheduled",
};

type PreviewPayload = {
  text: string;
  title: string;
  message?: string;
  destinationUrl?: string;
  actionLabel?: string;
  secondaryDestinationUrl?: string;
  secondaryActionLabel?: string;
};

function whenLabel(row: MessageTypeRow, st?: { hourIst?: number; minuteIst?: number }) {
  if (row.scheduleKind !== "daily_fixed" && !row.editableTime) {
    return SCHEDULE_LABEL[row.scheduleKind] || row.scheduleKind;
  }
  const h = st?.hourIst ?? row.defaultHourIst ?? 9;
  const m = st?.minuteIst ?? row.defaultMinuteIst ?? 0;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function SlackBubble({ preview }: { preview: PreviewPayload }) {
  const lines = [preview.title, preview.message].filter(Boolean).join("\n");
  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-l-4 border-l-[#611f69] bg-muted/40 px-3 py-2 text-sm shadow-sm">
        <p className="whitespace-pre-wrap font-medium text-foreground">{lines}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {preview.actionLabel && preview.destinationUrl ? (
            <span className="rounded border bg-background px-2 py-0.5 text-xs text-primary">{preview.actionLabel}</span>
          ) : null}
          {preview.secondaryActionLabel ? (
            <span className="rounded border bg-background px-2 py-0.5 text-xs text-primary">{preview.secondaryActionLabel}</span>
          ) : null}
        </div>
      </div>
      <pre className="whitespace-pre-wrap rounded-md border bg-card p-2 text-xs text-muted-foreground">{preview.text}</pre>
    </div>
  );
}

export function SlackMessageSystemPanel({ adminUsers }: { adminUsers: { id: string; name: string }[] }) {
  const qc = useQueryClient();
  const [previewRow, setPreviewRow] = useState<PreviewPayload | null>(null);
  const [previewLabel, setPreviewLabel] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const q = useQuery({
    queryKey: ["slack-message-system"],
    queryFn: () => api<{ settings: Settings; types: MessageTypeRow[] }>("/api/slack/message-system"),
  });

  const save = useMutation({
    mutationFn: (body: Partial<Settings>) =>
      api<Settings>("/api/slack/message-system", { method: "PUT", body: JSON.stringify(body) }),
    onSuccess: () => {
      toast.success("Saved");
      void qc.invalidateQueries({ queryKey: ["slack-message-system"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const previewM = useMutation({
    mutationFn: (typeId: string) =>
      api<PreviewPayload>("/api/slack/message-system/preview", {
        method: "POST",
        body: JSON.stringify({ typeId }),
      }),
    onSuccess: (data, typeId) => {
      const label = q.data?.types.find((t) => t.id === typeId)?.label || typeId;
      setPreviewLabel(label);
      setPreviewRow(data);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const testM = useMutation({
    mutationFn: (typeId: string) =>
      api<{ ok: boolean }>("/api/slack/message-system/send-test", {
        method: "POST",
        body: JSON.stringify({ typeId }),
      }),
    onSuccess: () => toast.success("Test sent to your Slack DM"),
    onError: (e: Error) => toast.error(e.message),
  });

  const testAllM = useMutation({
    mutationFn: () =>
      api<{ ok: boolean; results: { typeId: string; ok: boolean }[] }>("/api/slack/message-system/send-test", {
        method: "POST",
        body: JSON.stringify({ all: true }),
      }),
    onSuccess: (data) => {
      const n = data.results.filter((r) => r.ok).length;
      toast.success(`Sent ${n}/${data.results.length} test messages`);
    },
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

  const enabledCount = types.filter((t) => settings.types[t.id]?.enabled).length;

  return (
    <div className="space-y-4">
      <SlackMessageSystemGlobalBar
        settings={settings}
        adminUsers={adminUsers}
        onPatch={(body) => save.mutate(body)}
        pending={save.isPending}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
        <p className="text-sm text-muted-foreground">
          {enabledCount} of {types.length} on
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={testAllM.isPending}
          onClick={() => testAllM.mutate()}
        >
          {testAllM.isPending ? <Loader2 className="mr-1 size-3 animate-spin" /> : <Send className="mr-1 size-3" />}
          Send all tests
        </Button>
      </div>

      {grouped.map((group) => {
        const onInGroup = group.rows.filter((r) => settings.types[r.id]?.enabled).length;
        const open = collapsed[group.id] !== true;
        return (
          <section key={group.id} className="rounded-lg border">
            <button
              type="button"
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm font-medium hover:bg-muted/50"
              onClick={() => setCollapsed((c) => ({ ...c, [group.id]: open }))}
            >
              <span>
                {group.label}{" "}
                <span className="font-normal text-muted-foreground">
                  ({onInGroup} of {group.rows.length} on)
                </span>
              </span>
              <ChevronDown className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")} />
            </button>
            {open ? (
              <div className="border-t">
                <table className="w-full table-fixed text-sm">
                  <tbody>
                    {group.rows.map((row) => {
                      const st = settings.types[row.id];
                      return (
                        <tr key={row.id} className="border-b last:border-0 hover:bg-muted/30">
                          <td className="w-[38%] px-3 py-2 align-middle">
                            <p className="font-medium leading-tight">{row.label}</p>
                            <p className="line-clamp-1 text-xs text-muted-foreground">{row.description}</p>
                          </td>
                          <td className="w-[14%] px-2 py-2 align-middle">
                            {row.editableTime ? (
                              <Input
                                type="time"
                                className="h-8 w-full min-w-0 px-1 text-xs"
                                value={`${String(st?.hourIst ?? row.defaultHourIst ?? 9).padStart(2, "0")}:${String(st?.minuteIst ?? 0).padStart(2, "0")}`}
                                onChange={(e) => {
                                  const [h, m] = e.target.value.split(":").map(Number);
                                  patchType(row.id, { hourIst: h, minuteIst: m });
                                }}
                              />
                            ) : (
                              <span className="text-xs text-muted-foreground">{whenLabel(row, st)}</span>
                            )}
                          </td>
                          <td className="w-[10%] px-2 py-2 align-middle">
                            <ToggleSwitch
                              checked={Boolean(st?.enabled)}
                              onCheckedChange={(enabled) => patchType(row.id, { enabled })}
                              aria-label={`Toggle ${row.label}`}
                            />
                          </td>
                          <td className="w-[18%] px-2 py-2 align-middle">
                            <div className="flex justify-end gap-0.5">
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="size-8"
                                title="Preview"
                                disabled={previewM.isPending}
                                onClick={() => previewM.mutate(row.id)}
                              >
                                <Eye className="size-4" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="size-8"
                                title="Send test to me"
                                disabled={testM.isPending}
                                onClick={() => testM.mutate(row.id)}
                              >
                                <Send className="size-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : null}
          </section>
        );
      })}

      <Sheet open={Boolean(previewRow)} onOpenChange={(o) => !o && setPreviewRow(null)}>
        <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{previewLabel || "Preview"}</SheetTitle>
          </SheetHeader>
          {previewRow ? <div className="mt-4">{<SlackBubble preview={previewRow} />}</div> : null}
        </SheetContent>
      </Sheet>

      {save.isPending ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-3 animate-spin" /> Saving…
        </p>
      ) : null}
    </div>
  );
}

export function SlackMessageSystemGlobalBar({
  settings,
  adminUsers,
  onPatch,
  pending,
}: {
  settings: Settings;
  adminUsers: { id: string; name: string }[];
  onPatch: (body: Partial<Settings>) => void;
  pending?: boolean;
}) {
  const adminName = adminUsers.find((u) => u.id === settings.adminRecipientUserId)?.name || "admin";
  return (
    <div
      className={cn(
        "sticky top-0 z-20 -mx-1 mb-4 space-y-2 rounded-lg border bg-background/95 px-3 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80",
        settings.mode === "TEST" && "border-amber-200",
        settings.mode === "LIVE" && "border-emerald-200",
      )}
    >
      {settings.mode === "TEST" ? (
        <p className="text-xs font-medium text-amber-900">Test mode: all messages go to {adminName} only</p>
      ) : (
        <p className="text-xs font-medium text-emerald-800">Live mode: messages route to real recipients</p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex rounded-md border p-0.5 text-xs">
          {(["TEST", "LIVE"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className={cn(
                "rounded px-3 py-1.5 font-medium transition-colors",
                settings.mode === mode ? (mode === "TEST" ? "bg-amber-100 text-amber-950" : "bg-emerald-100 text-emerald-950") : "text-muted-foreground",
              )}
              onClick={() => onPatch({ ...settings, mode })}
            >
              {mode}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Pause all</span>
          <ToggleSwitch checked={settings.paused} onCheckedChange={(paused) => onPatch({ ...settings, paused })} aria-label="Pause all Slack messages" />
        </label>
        <div className="flex min-w-[12rem] flex-1 flex-col gap-0.5 sm:max-w-xs">
          <span className="text-xs text-muted-foreground">Admin recipient</span>
          <Select
            value={settings.adminRecipientUserId}
            onValueChange={(id) => onPatch({ ...settings, adminRecipientUserId: id })}
            disabled={pending}
          >
            <SelectTrigger className="h-8">
              <SelectValue placeholder="Select person" />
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
      </div>
    </div>
  );
}