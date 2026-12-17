export function versionRestorableDelete(version: {
  type: string;
  changedItems?: { restored?: boolean; purgeAfter?: string };
}) {
  if (version.type !== "delete") return false;
  const ci = version.changedItems;
  if (!ci || ci.restored) return false;
  if (ci.purgeAfter && new Date(ci.purgeAfter) < new Date()) return false;
  return true;
}