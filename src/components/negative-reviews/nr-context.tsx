import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { resolveDatePreset, type DatePresetId } from "@/lib/support-analytics-date-presets";

export type NrDateField = "added" | "ticket";

type NrLayoutContext = {
  dateFrom: string;
  dateTo: string;
  datePreset: DatePresetId;
  setDatePreset: (preset: DatePresetId) => void;
  applyCustomRange: (from: string, to: string, dateField: NrDateField) => void;
  dateField: NrDateField;
  setDateField: (field: NrDateField) => void;
  addOpen: boolean;
  setAddOpen: (v: boolean) => void;
};

const Ctx = createContext<NrLayoutContext | null>(null);

export function useNrLayout() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useNrLayout must be used within NrLayoutProvider");
  return ctx;
}

export function NrLayoutProvider({ children }: { children: ReactNode }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [datePreset, setDatePresetState] = useState<DatePresetId>(
    () => (searchParams.get("preset") as DatePresetId) || "thisMonth",
  );
  const [dateField, setDateFieldState] = useState<NrDateField>(
    () => (searchParams.get("dateField") === "ticket" ? "ticket" : "added"),
  );
  const [addOpen, setAddOpen] = useState(false);

  const range = useMemo(() => resolveDatePreset(datePreset), [datePreset]);
  const customFrom = searchParams.get("dateFrom");
  const customTo = searchParams.get("dateTo");
  const dateFrom = datePreset === "custom" && customFrom ? customFrom : range.from;
  const dateTo = datePreset === "custom" && customTo ? customTo : range.to;

  const setDatePreset = (preset: DatePresetId) => {
    setDatePresetState(preset);
    setDateFieldState("added");
    const next = new URLSearchParams(searchParams);
    next.set("preset", preset);
    next.delete("dateField");
    if (preset !== "custom") {
      const r = resolveDatePreset(preset);
      next.set("dateFrom", r.from);
      next.set("dateTo", r.to);
    }
    setSearchParams(next, { replace: true });
  };

  const applyCustomRange = (from: string, to: string, field: NrDateField) => {
    setDatePresetState("custom");
    setDateFieldState(field);
    const next = new URLSearchParams(searchParams);
    next.set("preset", "custom");
    next.set("dateFrom", from);
    next.set("dateTo", to);
    if (field === "ticket") next.set("dateField", "ticket");
    else next.delete("dateField");
    setSearchParams(next, { replace: true });
  };

  const setDateField = (field: NrDateField) => {
    setDateFieldState(field);
    const next = new URLSearchParams(searchParams);
    if (field === "ticket") next.set("dateField", "ticket");
    else next.delete("dateField");
    setSearchParams(next, { replace: true });
  };

  const value: NrLayoutContext = {
    dateFrom,
    dateTo,
    datePreset,
    setDatePreset,
    applyCustomRange,
    dateField,
    setDateField,
    addOpen,
    setAddOpen,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function nrDateQuery(dateFrom: string, dateTo: string, dateField: NrDateField) {
  const p = new URLSearchParams();
  if (dateFrom) p.set("dateFrom", dateFrom);
  if (dateTo) p.set("dateTo", dateTo);
  if (dateField === "ticket") p.set("dateField", "ticket");
  return p;
}