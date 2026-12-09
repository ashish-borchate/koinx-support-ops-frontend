import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { IstDatePicker } from "@/components/ui/ist-date-picker";
import { FilterChips } from "@/components/design/filter-chips";
import type { NrDateField } from "./nr-context";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialFrom: string;
  initialTo: string;
  initialDateField: NrDateField;
  onConfirm: (from: string, to: string, dateField: NrDateField) => void;
};

export function NrDateRangeDialog({
  open,
  onOpenChange,
  initialFrom,
  initialTo,
  initialDateField,
  onConfirm,
}: Props) {
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [dateField, setDateField] = useState<NrDateField>(initialDateField);

  useEffect(() => {
    if (!open) return;
    setFrom(initialFrom);
    setTo(initialTo);
    setDateField(initialDateField);
  }, [open, initialFrom, initialTo, initialDateField]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Custom date range</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">From date</Label>
            <IstDatePicker value={from} onChange={setFrom} max={to || undefined} aria-label="From date" />
          </div>
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">To date</Label>
            <IstDatePicker value={to} onChange={setTo} min={from || undefined} aria-label="To date" />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Filter by</Label>
          <FilterChips<NrDateField>
            value={dateField}
            onChange={setDateField}
            options={[
              { value: "added", label: "Added date" },
              { value: "ticket", label: "Ticket date" },
            ]}
          />
        </div>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!from || !to}
            onClick={() => {
              onConfirm(from, to, dateField);
              onOpenChange(false);
            }}
          >
            Apply range
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}