import { useQuery } from "@tanstack/react-query";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { LoadingBlock } from "@/components/bits";
import { api } from "@/lib/api";
import { callbackSourceChip } from "@/lib/callback-source-label";
import { STALE } from "@/lib/query-client";

type HubPayload = {
  customerPhone: string;
  source: string;
  status: string;
  missedByName: string | null;
  assignedToName: string | null;
  dueAt: string | null;
  slaStatus: string;
  timeline: Array<{ at: string; text: string }>;
};

export function CallAnalyticsCallbackTimelineDrawer({
  exotelId,
  open,
  onOpenChange,
}: {
  exotelId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const q = useQuery({
    queryKey: ["call-analytics-callback-hub", exotelId],
    queryFn: () => api<HubPayload>(`/api/call-analytics/callbacks/${encodeURIComponent(exotelId!)}/hub`),
    enabled: open && Boolean(exotelId),
    staleTime: STALE.operational,
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Callback timeline</SheetTitle>
        </SheetHeader>
        {q.isLoading ? <LoadingBlock label="Loading timeline…" /> : null}
        {q.data ? (
          <div className="mt-4 space-y-4 text-sm">
            <p className="font-mono text-base">{q.data.customerPhone}</p>
            <p>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                {callbackSourceChip({ source: q.data.source })}
              </span>
            </p>
            {q.data.assignedToName ? (
              <p>
                Assigned to <strong>{q.data.assignedToName}</strong>
              </p>
            ) : null}
            <ul className="space-y-2 border-t border-border pt-3">
              {q.data.timeline.map((line, i) => (
                <li key={`${line.at}-${i}`} className="text-xs leading-relaxed">
                  <span className="tabular-nums text-muted-foreground">{line.at}</span> {line.text}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {q.isError ? <p className="mt-4 text-sm text-destructive">Could not load timeline.</p> : null}
      </SheetContent>
    </Sheet>
  );
}