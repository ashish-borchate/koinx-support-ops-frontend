import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { PresencePolicy } from "@/components/support-analytics/presence-daily-types";

export function PresencePolicyHeaderButton({
  showTrigger = true,
  open: openControlled,
  onOpenChange: onOpenChangeControlled,
}: {
  showTrigger?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
} = {}) {
  const { can, readOnly } = useAuth();
  const canManage = can("support_analytics.presence.manage_settings");
  const queryClient = useQueryClient();
  const [openInternal, setOpenInternal] = useState(false);
  const open = openControlled ?? openInternal;
  const setOpen = onOpenChangeControlled ?? setOpenInternal;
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
  if (q.isLoading) return null;
  if (q.isError) return null;

  const policy = draft ?? q.data?.policy;
  if (!policy) return null;

  const breakLimit = policy.statusLimitMinutes.Break ?? 0;
  const lunchLimit = policy.statusLimitMinutes.Lunch ?? 0;
  const summary = `Login ${policy.loginGraceMinutes}m · Break ${breakLimit}m · Lunch ${lunchLimit}m`;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setEditingPolicy(false);
          setDraft(null);
        }
      }}
    >
      {showTrigger ? (
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" size="sm" className="h-9 gap-1.5 px-4">
            Edit presence policy
            <ChevronDown className="h-3.5 w-3.5 opacity-70" />
          </Button>
        </PopoverTrigger>
      ) : (
        <PopoverTrigger asChild>
          <button type="button" className="sr-only" tabIndex={-1} aria-hidden>
            Presence policy
          </button>
        </PopoverTrigger>
      )}
      <PopoverContent align="end" className="z-[200] w-[min(22rem,calc(100vw-2rem))] space-y-3 p-4 text-sm">
        <div>
          <p className="font-medium">Presence policy (Admin)</p>
          <p className="mt-1 text-xs text-muted-foreground">Grace and daily limits for shift presence flags.</p>
        </div>
        {!editingPolicy ? (
          <>
            <p className="text-xs text-muted-foreground">{summary}</p>
            {!readOnly ? (
              <Button type="button" size="sm" variant="secondary" onClick={() => setEditingPolicy(true)}>
                Change limits
              </Button>
            ) : null}
          </>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-1">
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
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={readOnly || save.isPending}
                onClick={() => save.mutate(policy)}
              >
                Save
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
      </PopoverContent>
    </Popover>
  );
}
