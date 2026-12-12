import { formatExoPhoneDisplay } from "@/components/call-analytics-make-call-dialog";

export type CallbackDialVia = {
  callerId: string;
  label: string;
};

export type CallbackDialRequest = {
  exotelId: string;
  customerPhone?: string;
  dialVia?: CallbackDialVia | null;
};

export function shortenExoLineLabel(label: string) {
  if (/support/i.test(label)) return "Support";
  if (/sales/i.test(label)) return "Sales";
  return label.replace(/\s*-\s*DO NOT USE.*/i, "").replace(/\s*Number.*/i, "").trim() || label;
}

export function callbackDialButtonTitle(
  dialVia: CallbackDialVia | null | undefined,
  opts?: { blocked?: string | null },
) {
  if (opts?.blocked) return opts.blocked;
  if (dialVia?.callerId) {
    return `Call back via ${shortenExoLineLabel(dialVia.label)} · ${formatExoPhoneDisplay(dialVia.callerId)}`;
  }
  return "Call back (callback)";
}

export const DIAL_DOUBLE_CLICK_GUARD_MS = 5_000;

export function shouldOpenManualDialFallback(error: unknown) {
  if (!(error instanceof Error)) return false;
  return (
    error.message.includes("Make a call") ||
    error.message.includes("Could not determine ExoPhone") ||
    error.message.includes("choose a line")
  );
}