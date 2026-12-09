export const ROOT_CAUSES = [
  "Agent Issue",
  "Product Issue",
  "Process Issue",
  "Knowledge Gap",
  "Response / Resolution Issue",
  "Customer Expectation",
  "Other",
] as const;

export const SOFT_CATEGORIES = [
  "Tone",
  "Empathy",
  "Ownership",
  "Clarity",
  "Communication",
  "Professionalism",
  "Active Listening",
  "Patience",
  "Other",
] as const;

export const AUTO_FETCH_SUMMARY_PLACEHOLDER = "Auto-fetched Data - Review it";

export const NR_COLORS = {
  pending: "#d97706",
  overdue: "#dc2626",
  done: "#16a34a",
  agentIssue: "#dc2626",
  productIssue: "#2563eb",
  softSkills: "#9333ea",
  other: "#94a3b8",
  reviewed: "#64748b",
} as const;