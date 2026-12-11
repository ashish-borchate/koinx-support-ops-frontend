export function resolveManualDialBlockedReason(input: {
  mappedPhone: string | null | undefined;
  canClickToCall: boolean | undefined;
  readOnly: boolean;
}): string | null {
  if (!input.mappedPhone) return "Ask an admin to map your Exotel number";
  if (!input.canClickToCall) return "Exotel click-to-call is not configured";
  if (input.readOnly) return "View-only mode";
  return null;
}