/** e.g. "Akshath Boro" → "Akshath B" */
export function agentFirstNameLastInitial(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Agent";
  if (parts.length === 1) return parts[0]!;
  const lastInitial = parts[parts.length - 1]![0]?.toUpperCase() || "";
  return lastInitial ? `${parts[0]} ${lastInitial}` : parts[0]!;
}