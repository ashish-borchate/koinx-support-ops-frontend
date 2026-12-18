import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/bits";
import { api } from "@/lib/api";
import { formatIstLongDate, formatIstTime } from "@/lib/format-ist-display";
import { cn } from "@/lib/utils";

type ReportRow = {
  pageKey: string;
  tab: string;
  label: string;
  views7: number;
  views30: number;
  uniqueUsers7: number;
  uniqueUsers30: number;
  lastOpenedAt: string | null;
  byRole: { roleKey: string; views30: number; uniqueUsers: number }[];
  stale14Days: boolean;
};

export function PageUsageReportPage() {
  const [days, setDays] = useState<7 | 30>(30);
  const q = useQuery({
    queryKey: ["page-usage-report", days],
    queryFn: () => api<{ days: number; rows: ReportRow[] }>(`/api/page-usage/report?days=${days}`),
  });
  const rows = q.data?.rows ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 md:p-6">
      <PageHeader title="Page usage" description="Internal traffic by route (IST). Sorted by least used." />
      <div className="flex gap-2">
        {([7, 30] as const).map((d) => (
          <button
            key={d}
            type="button"
            className={cn(
              "rounded-md border px-3 py-1.5 text-xs font-medium",
              days === d ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground",
            )}
            onClick={() => setDays(d)}
          >
            Last {d} days
          </button>
        ))}
      </div>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="p-3 font-medium">Page / tab</th>
              <th className="p-3 text-right font-medium">Views ({days}d)</th>
              <th className="p-3 text-right font-medium">Unique users</th>
              <th className="p-3 font-medium">Last opened (IST)</th>
              <th className="p-3 font-medium">By role (30d views / users)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const views = days === 7 ? r.views7 : r.views30;
              const users = days === 7 ? r.uniqueUsers7 : r.uniqueUsers30;
              return (
                <tr
                  key={`${r.pageKey}:${r.tab}`}
                  className={cn("border-b border-border/50 last:border-0", r.stale14Days && "bg-amber-500/5")}
                >
                  <td className="p-3">
                    <p className="font-medium">{r.pageKey}</p>
                    {r.tab ?
                      <p className="text-xs text-muted-foreground">tab: {r.tab}</p>
                    : null}
                  </td>
                  <td className="p-3 text-right tabular-nums">{views}</td>
                  <td className="p-3 text-right tabular-nums">{users}</td>
                  <td className="p-3 text-xs text-muted-foreground">
                    {r.lastOpenedAt ?
                      <>
                        {formatIstLongDate(r.lastOpenedAt)} {formatIstTime(r.lastOpenedAt)}
                      </>
                    : "—"}
                  </td>
                  <td className="p-3 text-xs text-muted-foreground">
                    {r.byRole.map((b) => (
                      <span key={b.roleKey} className="mr-2 inline-block">
                        {b.roleKey}: {b.views30}/{b.uniqueUsers}
                      </span>
                    ))}
                  </td>
                </tr>
              );
            })}
            {!rows.length && !q.isLoading ?
              <tr>
                <td colSpan={5} className="p-6 text-center text-muted-foreground">
                  No page views recorded yet.
                </td>
              </tr>
            : null}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        Rows with no views in the last 14 days are highlighted. View-as sessions are not tracked.
      </p>
    </div>
  );
}