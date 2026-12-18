export const MANUAL_DIAL_LAST_CALLER_ID_KEY = "hub.make-call.last-caller-id";

export type ManualDialPresenceState = "on_call" | "available" | "offline" | string | null | undefined;

export function canShowManualDialer(input: {
  roleKey: string | undefined;
  readOnly: boolean;
  hasCallAnalyticsAccess: boolean;
  /** When true, show dial UI even for non-agent roles (e.g. admin with Exotel map). */
  hasMappedExotelPhone?: boolean;
}): boolean {
  if (input.readOnly || !input.hasCallAnalyticsAccess) return false;
  if (input.roleKey === "agent" || input.roleKey === "senior_agent") return true;
  if (
    input.hasMappedExotelPhone &&
    (input.roleKey === "admin" || input.roleKey === "supervisor")
  ) {
    return true;
  }
  return false;
}

export function parseCustomerPhoneInput(raw: string): { ok: true; digits: string } | { ok: false } {
  const d = raw.replace(/\D/g, "");
  if (d.length === 10) return { ok: true, digits: d };
  if (d.length === 12 && d.startsWith("91")) return { ok: true, digits: d.slice(2) };
  return { ok: false };
}

export function isValidCustomerPhoneInput(raw: string): boolean {
  return parseCustomerPhoneInput(raw).ok;
}

export function maskPhoneForDialToast(digits: string): string {
  const d = digits.replace(/\D/g, "").slice(-10);
  if (d.length < 4) return d;
  if (d.length <= 8) return `${d.slice(0, 2)}${"x".repeat(Math.max(0, d.length - 2))}`;
  return `${d.slice(0, 2)}${"x".repeat(6)}`;
}

export type ManualDialBlock = "offline" | "on_call";

export function manualDialBlockReason(input: {
  exotelDeviceOn: boolean | null | undefined;
  exotelPresenceState: ManualDialPresenceState;
}): ManualDialBlock | null {
  if (input.exotelDeviceOn === false) return "offline";
  return null;
}

export function normalizeCallerIdDigits(phone: string): string {
  const d = phone.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("0")) return d;
  if (d.length === 10) return `0${d}`;
  if (d.length > 11) return `0${d.slice(-10)}`;
  return d;
}

export function callerIdPhonesMatch(a: string, b: string): boolean {
  const na = normalizeCallerIdDigits(a);
  const nb = normalizeCallerIdDigits(b);
  return na.slice(-10) === nb.slice(-10) && na.slice(-10).length === 10;
}

export function resolveStoredCallerId(
  stored: string | null,
  options: { phone: string }[],
  defaultCallerId: string | null,
): string {
  if (stored) {
    const hit = options.find((o) => callerIdPhonesMatch(o.phone, stored));
    if (hit) return hit.phone;
  }
  if (defaultCallerId) {
    const hit = options.find((o) => callerIdPhonesMatch(o.phone, defaultCallerId));
    if (hit) return hit.phone;
  }
  return options[0]?.phone ?? "";
}

export function buildOutboundDialBody(to: string, callerId: string): { to: string; callerId: string } {
  const parsed = parseCustomerPhoneInput(to);
  if (!parsed.ok) throw new Error("Enter a valid 10-digit mobile or +91 number.");
  return { to: parsed.digits, callerId };
}

export function manualDialBlockedReasonMessage(
  dialBlockedReason: string | null | undefined,
  canClickToCall: boolean | undefined,
): string | null {
  if (dialBlockedReason) return dialBlockedReason;
  if (canClickToCall === false) return "Map your Exotel number in Hub to use click-to-call.";
  return null;
}