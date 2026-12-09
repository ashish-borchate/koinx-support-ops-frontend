import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { LoadingBlock } from "@/components/bits";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { STALE } from "@/lib/query-client";
import { HUB_MODAL_CLASS } from "@/lib/hub-layout";

type CcmUnmatchedRow = {
  exotelUserId: string;
  exotelDisplayName: string;
  phoneLast10: string | null;
  state: string;
  stateLabel: string;
  suggestion: { hubUserId: string; hubUserName: string; confidence: "exact" | "fuzzy" } | null;
};

type InventoryRow = {
  phone: string;
  exotelName: string | null;
  callCount: number;
  lastSeenAt: string | null;
  unmappedCallCount: number;
  map: {
    id: string;
    hubUserId: string;
    hubUserName: string;
    active: boolean;
    label: string;
  } | null;
  suggestion: {
    hubUserId: string;
    hubUserName: string;
    confidence: "exact" | "fuzzy";
  } | null;
};

type HubUser = { id: string; name: string };

function fmtIst(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
}

function isUnmapped(row: InventoryRow) {
  return !row.map?.active || !row.map.hubUserId;
}

export function CallAnalyticsAgentMappingsDialog({
  open,
  onOpenChange,
  filterPhone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filterPhone?: string | null;
}) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [pickByPhone, setPickByPhone] = useState<Record<string, string>>({});
  const [pickByCcm, setPickByCcm] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open && filterPhone) setSearch(filterPhone);
  }, [open, filterPhone]);

  const inventoryQ = useQuery({
    queryKey: ["call-analytics-agent-mapping-inventory"],
    queryFn: () =>
      api<{
        rows: InventoryRow[];
        unmappedPhoneCount: number;
        totalPhoneCount: number;
        ccmUnmatched?: CcmUnmatchedRow[];
        hubUsers?: HubUser[];
      }>("/api/call-analytics/agent-mappings/inventory"),
    enabled: open,
    staleTime: STALE.operational,
  });

  const users = inventoryQ.data?.hubUsers ?? [];

  const saveM = useMutation({
    mutationFn: (body: { phone: string; hubUserId: string; active?: boolean; label?: string }) =>
      api<{ backfill: { recordsUpdated: number } }>("/api/call-analytics/agent-maps", {
        method: "PUT",
        body: JSON.stringify(body),
      }),
    onSuccess: (data) => {
      toast.success(`${formatNumber(data.backfill.recordsUpdated, 0)} calls linked`);
      void qc.invalidateQueries({ queryKey: ["call-analytics"] });
      void qc.invalidateQueries({ queryKey: ["call-analytics-agent-mapping-summary"] });
      void inventoryQ.refetch();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const bulkM = useMutation({
    mutationFn: (items: { phone: string; hubUserId: string }[]) =>
      api<{ totalRecordsUpdated: number }>("/api/call-analytics/agent-mappings/bulk-confirm", {
        method: "POST",
        body: JSON.stringify({ items }),
      }),
    onSuccess: (data) => {
      toast.success(`${formatNumber(data.totalRecordsUpdated, 0)} calls linked across mappings`);
      void qc.invalidateQueries({ queryKey: ["call-analytics"] });
      void qc.invalidateQueries({ queryKey: ["call-analytics-agent-mapping-summary"] });
      void inventoryQ.refetch();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const searchTrim = search.trim().toLowerCase();
  const searchDigits = searchTrim.replace(/\D/g, "");

  const rows = useMemo(() => {
    const list = inventoryQ.data?.rows ?? [];
    if (!searchTrim) return list;
    return list.filter((r) => {
      const phone = r.phone.toLowerCase();
      if (searchDigits.length >= 4 && phone.includes(searchDigits.slice(-10))) return true;
      return (
        phone.includes(searchTrim) ||
        (r.exotelName ?? "").toLowerCase().includes(searchTrim) ||
        (r.map?.hubUserName ?? "").toLowerCase().includes(searchTrim)
      );
    });
  }, [inventoryQ.data?.rows, searchDigits, searchTrim]);

  const bulkCandidates = useMemo(
    () =>
      (inventoryQ.data?.rows ?? []).filter((r) => isUnmapped(r) && r.suggestion).map((r) => ({
        phone: r.phone,
        hubUserId: r.suggestion!.hubUserId,
      })),
    [inventoryQ.data?.rows],
  );

  function hubUserIdForRow(row: InventoryRow) {
    return pickByPhone[row.phone] ?? row.map?.hubUserId ?? row.suggestion?.hubUserId ?? "";
  }

  function confirmRow(row: InventoryRow) {
    const hubUserId = hubUserIdForRow(row);
    if (!hubUserId) {
      toast.error("Choose a Hub user first");
      return;
    }
    saveM.mutate({ phone: row.phone, hubUserId, active: true, label: row.exotelName ?? "" });
  }

  function ccmHubUserId(row: CcmUnmatchedRow) {
    return pickByCcm[row.exotelUserId] ?? row.suggestion?.hubUserId ?? "";
  }

  function mapCcmRow(row: CcmUnmatchedRow, hubUserId?: string) {
    const id = hubUserId ?? ccmHubUserId(row);
    if (!id) {
      toast.error("Choose a Hub user first");
      return;
    }
    const match = (inventoryQ.data?.rows ?? []).find(
      (r) => row.phoneLast10 && r.phone.replace(/\D/g, "").endsWith(row.phoneLast10.slice(-10)),
    );
    if (match) {
      saveM.mutate({ phone: match.phone, hubUserId: id, active: true, label: row.exotelDisplayName });
      return;
    }
    toast.error("No CDR phone row for this CCM user yet — map by number once calls sync.");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(HUB_MODAL_CLASS, "flex max-h-[min(92vh,52rem)] flex-col gap-0 overflow-hidden p-0")}>
        <DialogHeader className="border-b px-4 py-3 pr-12">
          <DialogTitle>Exotel number mappings</DialogTitle>
          <DialogDescription>
            Link each Exotel agent number to a Hub user. Saving backfills past calls and recomputes callbacks.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2">
          <Input
            className="h-9 min-w-[12rem] flex-1 bg-card"
            placeholder="Filter by phone or name"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {bulkCandidates.length ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={bulkM.isPending}
              onClick={() => bulkM.mutate(bulkCandidates)}
            >
              Confirm all suggestions ({bulkCandidates.length})
            </Button>
          ) : null}
        </div>

        <div className="min-h-0 flex-1 overflow-auto px-4 py-3">
          {inventoryQ.isLoading ? (
            <LoadingBlock label="Loading agent numbers…" />
          ) : inventoryQ.isError ? (
            <p className="text-sm text-destructive">{(inventoryQ.error as Error)?.message}</p>
          ) : (
            <>
              <p className="mb-3 text-xs text-muted-foreground">
                {formatNumber(inventoryQ.data?.totalPhoneCount ?? 0, 0)} distinct agent numbers ·{" "}
                {formatNumber(inventoryQ.data?.unmappedPhoneCount ?? 0, 0)} without an active map
                {searchTrim ? ` · showing ${rows.length} filtered` : ""}
              </p>
              {(inventoryQ.data?.ccmUnmatched?.length ?? 0) > 0 ? (
                <div className="mb-4 overflow-x-auto rounded-md border border-dashed bg-muted/20 p-3">
                  <p className="text-xs font-medium">Exotel CCM users without a Hub map (live presence)</p>
                  <table className="mt-2 w-full min-w-[640px] text-xs">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="px-2 py-1.5">CCM user</th>
                        <th className="px-2 py-1.5">Phone</th>
                        <th className="px-2 py-1.5">State</th>
                        <th className="px-2 py-1.5">Map to Hub user</th>
                        <th className="px-2 py-1.5 w-[11rem]">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inventoryQ.data!.ccmUnmatched!.map((u) => {
                        const selected = ccmHubUserId(u);
                        return (
                          <tr key={u.exotelUserId} className="border-b border-border/40 align-top">
                            <td className="px-2 py-2 font-medium">{u.exotelDisplayName}</td>
                            <td className="px-2 py-2 font-mono">
                              {u.phoneLast10 ? `…${u.phoneLast10.slice(-4)}` : "—"}
                            </td>
                            <td className="px-2 py-2">{u.stateLabel}</td>
                            <td className="px-2 py-2 min-w-[12rem]">
                              <Select
                                value={selected || undefined}
                                onValueChange={(v) => setPickByCcm((p) => ({ ...p, [u.exotelUserId]: v }))}
                              >
                                <SelectTrigger className="h-8 w-full bg-card text-xs">
                                  <SelectValue placeholder="Select Hub user" />
                                </SelectTrigger>
                                <SelectContent>
                                  {users.map((hu) => (
                                    <SelectItem key={hu.id} value={hu.id}>
                                      {hu.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </td>
                            <td className="px-2 py-2">
                              <div className="flex flex-wrap gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  className="h-7 text-xs"
                                  disabled={saveM.isPending || !selected}
                                  onClick={() => mapCcmRow(u)}
                                >
                                  Save
                                </Button>
                                {u.suggestion ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    className="h-7 text-xs"
                                    disabled={saveM.isPending}
                                    onClick={() => {
                                      setPickByCcm((p) => ({ ...p, [u.exotelUserId]: u.suggestion!.hubUserId }));
                                      mapCcmRow(u, u.suggestion!.hubUserId);
                                    }}
                                  >
                                    Map to {u.suggestion.hubUserName.split(" ")[0]}
                                  </Button>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : null}
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-2 py-2">Exotel number</th>
                    <th className="px-2 py-2">CDR name</th>
                    <th className="px-2 py-2">Calls</th>
                    <th className="px-2 py-2">Last seen</th>
                    <th className="px-2 py-2">Hub user</th>
                    <th className="px-2 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const unmapped = isUnmapped(row);
                    const selected = hubUserIdForRow(row);
                    return (
                      <tr
                        key={row.phone}
                        className={cn("border-b border-border/40 align-top", unmapped && "bg-amber-500/5")}
                      >
                        <td className="px-2 py-2 font-mono text-xs">{row.phone}</td>
                        <td className="px-2 py-2 text-xs">{row.exotelName ?? "—"}</td>
                        <td className="px-2 py-2 tabular-nums text-xs">
                          {formatNumber(row.callCount, 0)}
                          {row.unmappedCallCount > 0 ? (
                            <span className="block text-[10px] text-muted-foreground">
                              {formatNumber(row.unmappedCallCount, 0)} unlinked
                            </span>
                          ) : null}
                        </td>
                        <td className="px-2 py-2 text-xs whitespace-nowrap">{fmtIst(row.lastSeenAt)}</td>
                        <td className="px-2 py-2 min-w-[11rem]">
                          <Select
                            value={selected || undefined}
                            onValueChange={(v) => setPickByPhone((p) => ({ ...p, [row.phone]: v }))}
                          >
                            <SelectTrigger className="h-8 w-full bg-card text-xs">
                              <SelectValue placeholder="Select Hub user" />
                            </SelectTrigger>
                            <SelectContent>
                              {users.map((u) => (
                                <SelectItem key={u.id} value={u.id}>
                                  {u.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {unmapped && row.suggestion ? (
                            <p className="mt-1 text-[10px] text-muted-foreground">
                              Suggested: {row.suggestion.hubUserName} ({row.suggestion.confidence})
                            </p>
                          ) : null}
                          {row.map && !row.map.active ? (
                            <p className="mt-1 text-[10px] text-destructive">Mapping inactive</p>
                          ) : null}
                        </td>
                        <td className="px-2 py-2 min-w-[8.5rem]">
                          <div className="flex flex-col gap-1">
                            {unmapped && row.suggestion ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                className="h-7 text-xs"
                                disabled={saveM.isPending}
                                onClick={() => {
                                  setPickByPhone((p) => ({ ...p, [row.phone]: row.suggestion!.hubUserId }));
                                  saveM.mutate({
                                    phone: row.phone,
                                    hubUserId: row.suggestion!.hubUserId,
                                    active: true,
                                    label: row.exotelName ?? "",
                                  });
                                }}
                              >
                                Map to {row.suggestion.hubUserName.split(" ")[0]}
                              </Button>
                            ) : null}
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 text-xs"
                              disabled={saveM.isPending || !selected}
                              onClick={() => confirmRow(row)}
                            >
                              {unmapped ? "Confirm" : "Save"}
                            </Button>
                            {row.map?.active ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs text-muted-foreground"
                                disabled={saveM.isPending}
                                onClick={() =>
                                  saveM.mutate({
                                    phone: row.phone,
                                    hubUserId: row.map!.hubUserId,
                                    active: false,
                                  })
                                }
                              >
                                Deactivate
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!rows.length ? <p className="py-6 text-sm text-muted-foreground">No agent numbers match this filter.</p> : null}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function CallAnalyticsUnmappedMappingsBanner({
  onOpenMappings,
}: {
  onOpenMappings: () => void;
}) {
  const q = useQuery({
    queryKey: ["call-analytics-agent-mapping-summary"],
    queryFn: () => api<{ unmappedPhoneCount: number }>("/api/call-analytics/agent-mappings/summary"),
    staleTime: STALE.operational,
  });

  const n = q.data?.unmappedPhoneCount ?? 0;
  if (!n) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm">
      <p>
        <button type="button" className="font-medium underline underline-offset-2" onClick={onOpenMappings}>
          {formatNumber(n, 0)} Exotel numbers not mapped
        </button>
        <span className="text-muted-foreground"> — link Hub users for My Dashboard, click-to-call, and QA Review.</span>
      </p>
      <Button type="button" size="sm" variant="outline" className="h-8 shrink-0" onClick={onOpenMappings}>
        Open mappings
      </Button>
    </div>
  );
}