import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FilterChips } from "@/components/design/filter-chips";
import { formatNrDisplayDate } from "@/components/negative-reviews/format-display";
import { resolveDatePreset, type DatePresetId } from "@/lib/support-analytics-date-presets";
import { useNrLayout } from "./nr-context";
import { NrDateRangeDialog } from "./nr-date-range-dialog";

const PRESETS: { value: DatePresetId; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "thisWeek", label: "This week" },
  { value: "thisMonth", label: "This month" },
  { value: "custom", label: "Custom" },
];

export function NrDateToolbar({ showAdd }: { showAdd?: boolean }) {
  const { dateFrom, dateTo, datePreset, setDatePreset, applyCustomRange, dateField, setAddOpen } = useNrLayout();
  const [rangeOpen, setRangeOpen] = useState(false);
  const rangeLabel = `${formatNrDisplayDate(dateFrom)} – ${formatNrDisplayDate(dateTo)}`;
  const filterHint =
    datePreset === "custom" && dateField === "ticket" ? " · filtering on ticket date" : "";

  const onPresetChange = (preset: DatePresetId) => {
    if (preset === "custom") {
      setRangeOpen(true);
      return;
    }
    setDatePreset(preset);
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <FilterChips value={datePreset} onChange={onPresetChange} options={PRESETS} />
        <span className="text-xs text-muted-foreground">
          {rangeLabel}
          {filterHint}
        </span>
        {datePreset === "custom" ? (
          <Button type="button" variant="outline" size="sm" className="h-8" onClick={() => setRangeOpen(true)}>
            Edit range
          </Button>
        ) : null}
        {showAdd ? (
          <Button type="button" className="ml-auto" onClick={() => setAddOpen(true)}>
            Add negative review
          </Button>
        ) : null}
      </div>

      <NrDateRangeDialog
        open={rangeOpen}
        onOpenChange={setRangeOpen}
        initialFrom={dateFrom}
        initialTo={dateTo}
        initialDateField={dateField}
        onConfirm={(from, to, field) => applyCustomRange(from, to, field)}
      />
    </>
  );
}

export function defaultNrMonthRange() {
  return resolveDatePreset("thisMonth");
}