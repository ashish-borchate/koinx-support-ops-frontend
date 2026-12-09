import { Button } from "@/components/ui/button";
import { FilterChips } from "@/components/design/filter-chips";
import { formatCalendarDate } from "@/lib/format";
import { resolveDatePreset, type DatePresetId } from "@/lib/support-analytics-date-presets";
import { useNrLayout, type NrDateField } from "./nr-context";

const PRESETS: { value: DatePresetId; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "thisWeek", label: "This week" },
  { value: "thisMonth", label: "This month" },
  { value: "custom", label: "Custom" },
];

export function NrDateToolbar({ showAdd }: { showAdd?: boolean }) {
  const { dateFrom, dateTo, datePreset, setDatePreset, dateField, setDateField, setAddOpen } = useNrLayout();
  const rangeLabel = `${formatCalendarDate(dateFrom)} – ${formatCalendarDate(dateTo)}`;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <FilterChips value={datePreset} onChange={setDatePreset} options={PRESETS} />
      <span className="text-xs text-muted-foreground">{rangeLabel}</span>
      <FilterChips<NrDateField>
        value={dateField}
        onChange={setDateField}
        options={[
          { value: "added", label: "Added date" },
          { value: "ticket", label: "Ticket date" },
        ]}
        className="ml-1"
      />
      {showAdd ? (
        <Button type="button" className="ml-auto" onClick={() => setAddOpen(true)}>
          Add negative review
        </Button>
      ) : null}
    </div>
  );
}

export function defaultNrMonthRange() {
  return resolveDatePreset("thisMonth");
}