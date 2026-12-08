import { Fragment } from "react";
import { cn } from "@/lib/utils";

export type MissedHeatmapCell = { weekday: number; hour: number; count: number };

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function MissedCallsHeatmap({
  cells,
  maxCount,
  shiftStartHour = 9,
  shiftEndHour = 21,
  onCellClick,
}: {
  cells: MissedHeatmapCell[];
  maxCount: number;
  shiftStartHour?: number;
  shiftEndHour?: number;
  onCellClick?: (weekday: number, hour: number) => void;
}) {
  const grid = new Map<string, number>();
  for (const c of cells) grid.set(`${c.weekday}:${c.hour}`, c.count);
  const max = Math.max(1, maxCount);

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Missed calls heatmap</p>
      <div className="overflow-x-auto">
        <div className="min-w-[640px]">
          <div className="grid grid-cols-[2.5rem_repeat(24,minmax(1rem,1fr))] gap-px text-[10px]">
            <div />
            {Array.from({ length: 24 }, (_, h) => (
              <div
                key={h}
                className={cn(
                  "text-center text-muted-foreground",
                  h >= shiftStartHour && h < shiftEndHour && "font-medium text-foreground",
                )}
              >
                {h}
              </div>
            ))}
            {DAYS.map((label, weekday) => (
              <Fragment key={weekday}>
                <div className="pr-1 text-right text-muted-foreground">{label}</div>
                {Array.from({ length: 24 }, (_, hour) => {
                  const count = grid.get(`${weekday}:${hour}`) ?? 0;
                  const inShift = hour >= shiftStartHour && hour < shiftEndHour;
                  const intensity = count > 0 ? count / max : 0;
                  return (
                    <button
                      key={`${weekday}-${hour}`}
                      type="button"
                      title={`${label} ${hour}:00 — ${count} missed`}
                      disabled={!onCellClick}
                      onClick={() => onCellClick?.(weekday, hour)}
                      className={cn(
                        "h-5 min-w-4 rounded-sm border border-transparent transition-colors",
                        inShift && "bg-primary/5",
                        count > 0 && "border-border/60",
                      )}
                      style={{
                        backgroundColor:
                          count > 0
                            ? `color-mix(in oklab, var(--destructive) ${Math.round(20 + intensity * 70)}%, transparent)`
                            : undefined,
                      }}
                    />
                  );
                })}
              </Fragment>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}