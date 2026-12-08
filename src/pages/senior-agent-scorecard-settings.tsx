import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { SectionHeader, LoadingBlock } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export function SeniorAgentScorecardSettingsPage() {
  const { readOnly } = useAuth();
  const qc = useQueryClient();
  const configQ = useQuery({
    queryKey: ["sr-scorecard-config"],
    queryFn: () => api<{ config: Record<string, unknown> }>("/api/senior-agent-scorecard/config"),
  });
  const historyQ = useQuery({
    queryKey: ["sr-scorecard-config-history"],
    queryFn: () =>
      api<{ history: Array<{ effectiveFromWeekStartIst: string; changeNote: string; createdAt: string }> }>(
        "/api/senior-agent-scorecard/config/history",
      ),
  });
  const [changeNote, setChangeNote] = useState("");
  const [rawJson, setRawJson] = useState("");

  const save = useMutation({
    mutationFn: () => {
      const config = JSON.parse(rawJson) as Record<string, unknown>;
      return api("/api/senior-agent-scorecard/config", {
        method: "POST",
        body: JSON.stringify({ config, changeNote }),
      });
    },
    onSuccess: () => {
      toast.success("Config saved — applies from next week");
      void qc.invalidateQueries({ queryKey: ["sr-scorecard-config"] });
      void qc.invalidateQueries({ queryKey: ["sr-scorecard-config-history"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  useEffect(() => {
    if (configQ.data?.config && !rawJson) {
      setRawJson(JSON.stringify(configQ.data.config, null, 2));
    }
  }, [configQ.data, rawJson]);

  if (configQ.isLoading || !configQ.data) return <LoadingBlock page label="Loading config…" />;

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionHeader title="Sr Agent QA Metric" className="mb-0" />
        <Button asChild variant="outline" size="sm">
          <Link to="/senior-agent-scorecard">Back to scorecard</Link>
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        Section max marks must total 100. Changes take effect from the next IST week only; finalised weeks keep their
        snapshot.
      </p>
      <Textarea
        className="font-mono text-xs min-h-[20rem]"
        value={rawJson}
        onChange={(e) => setRawJson(e.target.value)}
        disabled={readOnly}
      />
      <div className="space-y-2">
        <label className="text-sm font-medium">Change note</label>
        <Input value={changeNote} onChange={(e) => setChangeNote(e.target.value)} disabled={readOnly} />
      </div>
      {!readOnly ? (
        <Button type="button" onClick={() => save.mutate()} disabled={save.isPending}>
          Save for next week
        </Button>
      ) : null}
      <section>
        <h3 className="text-sm font-semibold mb-2">Change history</h3>
        <ul className="text-sm space-y-1 text-muted-foreground">
          {(historyQ.data?.history ?? []).map((h, i) => (
            <li key={i}>
              {h.effectiveFromWeekStartIst} — {h.changeNote || "(no note)"}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}