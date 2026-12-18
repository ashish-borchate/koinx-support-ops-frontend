import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorBlock, LoadingBlock } from "@/components/bits";
import { api } from "@/lib/api";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type HubUser = { id: string; name: string; email: string; roleKey: string };

type HistoryRow = {
  ownerUserId: string;
  effectiveFromIst: string;
  changedAt: string;
  changedByUserId: string;
  changedByName: string;
  owner: HubUser;
};

type KindPayload = {
  history: HistoryRow[];
  currentOwnerUserId: string | null;
  currentOwner: HubUser | null;
};

type ResponsibilitySettings = {
  dsat_follow_up: KindPayload;
  coaching: KindPayload;
};

const KIND_LABELS: Record<"dsat_follow_up" | "coaching", { title: string; description: string }> = {
  dsat_follow_up: {
    title: "DSAT follow-up owner",
    description: "Supervisor who owns 24h DSAT customer follow-ups for ratings on or after the effective date.",
  },
  coaching: {
    title: "Coaching owner",
    description: "Supervisor who owns coaching sessions created on or after the effective date.",
  },
};

function ResponsibilityCard({
  kind,
  payload,
  users,
  onSave,
  saving,
}: {
  kind: "dsat_follow_up" | "coaching";
  payload: KindPayload;
  users: HubUser[];
  onSave: (ownerUserId: string, effectiveFromIst: string) => void;
  saving: boolean;
}) {
  const meta = KIND_LABELS[kind];
  const [ownerUserId, setOwnerUserId] = useState(payload.currentOwnerUserId ?? "");
  const [effectiveFromIst, setEffectiveFromIst] = useState("");

  const sortedUsers = useMemo(
    () => [...users].sort((a, b) => a.name.localeCompare(b.name)),
    [users],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>{meta.title}</CardTitle>
        <CardDescription>{meta.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {payload.currentOwner ? (
          <p className="text-sm text-muted-foreground">
            Current owner:{" "}
            <span className="font-medium text-foreground">
              {payload.currentOwner.name} ({payload.currentOwner.email})
            </span>
          </p>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor={`${kind}-owner`}>Owner</Label>
            <Select value={ownerUserId} onValueChange={setOwnerUserId}>
              <SelectTrigger id={`${kind}-owner`}>
                <SelectValue placeholder="Select user" />
              </SelectTrigger>
              <SelectContent>
                {sortedUsers.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.name} · {u.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${kind}-from`}>Effective from (IST)</Label>
            <Input
              id={`${kind}-from`}
              type="date"
              value={effectiveFromIst}
              onChange={(e) => setEffectiveFromIst(e.target.value)}
            />
          </div>
        </div>
        <Button
          disabled={saving || !ownerUserId || !effectiveFromIst}
          onClick={() => onSave(ownerUserId, effectiveFromIst)}
        >
          {saving ? <Loader2 className="size-4 animate-spin" /> : null}
          Save change
        </Button>

        <div className="space-y-2">
          <h3 className="text-sm font-medium">History</h3>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Effective from</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead>Changed by</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payload.history.map((row) => (
                <TableRow key={`${row.effectiveFromIst}-${row.ownerUserId}`}>
                  <TableCell>{row.effectiveFromIst}</TableCell>
                  <TableCell>
                    {row.owner.name}
                    <span className="block text-xs text-muted-foreground">{row.owner.email}</span>
                  </TableCell>
                  <TableCell>
                    {row.changedByName || "—"}
                    <span className="block text-xs text-muted-foreground">{row.changedAt.slice(0, 10)}</span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

export function ResponsibilitySettingsPage() {
  const queryClient = useQueryClient();
  const settings = useQuery({
    queryKey: ["responsibility-owners"],
    queryFn: () => api<ResponsibilitySettings>("/api/admin/responsibility-owners"),
  });
  const users = useQuery({
    queryKey: ["users-admin"],
    queryFn: () => api<{ users: HubUser[] }>("/api/users"),
  });

  const save = useMutation({
    mutationFn: ({
      kind,
      ownerUserId,
      effectiveFromIst,
    }: {
      kind: "dsat_follow_up" | "coaching";
      ownerUserId: string;
      effectiveFromIst: string;
    }) =>
      api<ResponsibilitySettings>(`/api/admin/responsibility-owners/${kind}`, {
        method: "PUT",
        body: JSON.stringify({ ownerUserId, effectiveFromIst }),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(["responsibility-owners"], data);
      toast.success("Responsibility owner updated");
    },
    onError: (e: Error) => toast.error(e.message || "Save failed"),
  });

  if (settings.isLoading || users.isLoading) return <LoadingBlock label="Loading responsibilities…" />;
  if (settings.error || users.error) {
    return <ErrorBlock message="Could not load responsibility settings." />;
  }
  if (!settings.data || !users.data) return null;

  const activeUsers = users.data.users.filter((u) => (u as HubUser & { active?: boolean }).active !== false);

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Responsibilities</h1>
        <p className="text-sm text-muted-foreground">
          Configure who owns DSAT follow-ups and coaching. Past effective dates are kept in history and are not rewritten.
        </p>
      </header>

      <ResponsibilityCard
        kind="dsat_follow_up"
        payload={settings.data.dsat_follow_up}
        users={activeUsers}
        saving={save.isPending && save.variables?.kind === "dsat_follow_up"}
        onSave={(ownerUserId, effectiveFromIst) => save.mutate({ kind: "dsat_follow_up", ownerUserId, effectiveFromIst })}
      />
      <ResponsibilityCard
        kind="coaching"
        payload={settings.data.coaching}
        users={activeUsers}
        saving={save.isPending && save.variables?.kind === "coaching"}
        onSave={(ownerUserId, effectiveFromIst) => save.mutate({ kind: "coaching", ownerUserId, effectiveFromIst })}
      />
    </div>
  );
}