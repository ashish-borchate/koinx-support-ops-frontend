import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorBlock, LoadingBlock } from "@/components/bits";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { PresencePolicy } from "@/components/support-analytics/presence-daily-types";

export function PresenceSettingsPanel() {
  const { can, readOnly } = useAuth();
  const canManage = can("support_analytics.presence.manage_settings");
  const queryClient = useQueryClient();
  const q = useQuery({
    queryKey: ["support-analytics", "presence-settings"],
    queryFn: () => api<{ policy: PresencePolicy }>("/api/support-analytics/presence/settings"),
    enabled: canManage,
  });

  const [draft, setDraft] = useState<PresencePolicy | null>(null);
  const [editingPolicy, setEditingPolicy] = useState(false);

  const save = useMutation({
    mutationFn: (policy: PresencePolicy) =>
      api<{ policy: PresencePolicy }>("/api/support-analytics/presence/settings", {
        method: "PUT",
        body: JSON.stringify(policy),
      }),
    onSuccess: () => {
      toast.success("Presence settings saved");
      setEditingPolicy(false);
      setDraft(null);
      queryClient.invalidateQueries({ queryKey: ["support-analytics", "presence-settings"] });
      queryClient.invalidateQueries({ queryKey: ["support-analytics", "presence-daily"] });
    },
    onError: () => toast.error("Could not save presence settings"),
  });

  if (!canManage) return null;

  if (q.isLoading) return <LoadingBlock label="Loading presence settings…" />;
  if (q.isError) return <ErrorBlock message="Could not load presence settings." />;

  const policy = draft ?? q.data?.policy;
  if (!policy) return null;

  const breakLimit = policy.statusLimitMinutes.Break ?? 0;
  const lunchLimit = policy.statusLimitMinutes.Lunch ?? 0;

  return (
    <div className="rounded-lg border bg-card p-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-medium">Presence policy (Admin)</p>
          <p className="mt-1 text-xs text-muted-foreground">Grace and daily limits for shift presence flags.</p>
        </div>
        {!editingPolicy && !readOnly ? (
          <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={() => setEditingPolicy(true)}>
            Edit Presence Policy
          </Button>
        ) : null}
      </div>
      {!editingPolicy ? (
        <p className="mt-3 text-xs text-muted-foreground">
          Login grace {policy.loginGraceMinutes} min · Break limit {breakLimit} min/day · Lunch limit {lunchLimit}{" "}
          min/day
        </p>
      ) : (
        <>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="login-grace">Login grace (minutes)</Label>
              <Input
                id="login-grace"
                type="number"
                min={0}
                max={240}
                disabled={readOnly}
                value={policy.loginGraceMinutes}
                onChange={(e) =>
                  setDraft({
                    ...policy,
                    loginGraceMinutes: Number(e.target.value),
                  })
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="break-limit">Break limit (minutes / day)</Label>
              <Input
                id="break-limit"
                type="number"
                min={0}
                disabled={readOnly}
                value={breakLimit}
                onChange={(e) =>
                  setDraft({
                    ...policy,
                    statusLimitMinutes: {
                      ...policy.statusLimitMinutes,
                      Break: Number(e.target.value),
                    },
                  })
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="lunch-limit">Lunch limit (minutes / day)</Label>
              <Input
                id="lunch-limit"
                type="number"
                min={0}
                disabled={readOnly}
                value={lunchLimit}
                onChange={(e) =>
                  setDraft({
                    ...policy,
                    statusLimitMinutes: {
                      ...policy.statusLimitMinutes,
                      Lunch: Number(e.target.value),
                    },
                  })
                }
              />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={readOnly || save.isPending}
              onClick={() => save.mutate(policy)}
            >
              Save presence settings
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={save.isPending}
              onClick={() => {
                setDraft(null);
                setEditingPolicy(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </>
      )}
    </div>
  );
}