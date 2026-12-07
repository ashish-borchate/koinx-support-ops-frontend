export function canToggleOthersExotelAvailability(roleKey: string | undefined): boolean {
  return roleKey === "admin" || roleKey === "supervisor" || roleKey === "senior_agent";
}