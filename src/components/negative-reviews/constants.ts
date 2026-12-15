export const ROOT_CAUSES = [
  "Agent: Knowledge gap",
  "Agent: Response quality",
  "Product issue",
  "Process / policy issue",
  "Exclude rating from performance",
] as const;

export const ROOT_CAUSE_EXCLUDE_PERFORMANCE = "Exclude rating from performance" as const;

/** Tracker table: short label + tooltip full text */
export const ROOT_CAUSE_TRACKER_LABEL: Record<string, { short: string; full: string }> = {
  "Agent: Knowledge gap": { short: "Knowledge gap", full: "Agent: Knowledge gap" },
  "Agent: Response quality": { short: "Response quality", full: "Agent: Response quality" },
  "Product issue": { short: "Product", full: "Product issue" },
  "Process / policy issue": { short: "Process / policy", full: "Process / policy issue" },
  [ROOT_CAUSE_EXCLUDE_PERFORMANCE]: { short: "Excluded", full: ROOT_CAUSE_EXCLUDE_PERFORMANCE },
};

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
  agentKnowledgeGap: "#dc2626",
  agentResponseQuality: "#b91c1c",
  productIssue: "#2563eb",
  processPolicy: "#0d9488",
  needsRootCause: "#94a3b8",
  reviewed: "#64748b",
  excluded: "#64748b",
} as const;

export const ROOT_CAUSE_CHIP_STYLE: Record<string, { bg: string; text: string; border: string }> = {
  "Agent: Knowledge gap": {
    bg: "rgb(220 38 38 / 0.12)",
    text: "rgb(153 27 27)",
    border: "rgb(220 38 38 / 0.35)",
  },
  "Agent: Response quality": {
    bg: "rgb(185 28 28 / 0.12)",
    text: "rgb(127 29 29)",
    border: "rgb(185 28 28 / 0.35)",
  },
  "Product issue": {
    bg: "rgb(37 99 235 / 0.12)",
    text: "rgb(29 78 216)",
    border: "rgb(37 99 235 / 0.35)",
  },
  "Process / policy issue": {
    bg: "rgb(13 148 136 / 0.12)",
    text: "rgb(15 118 110)",
    border: "rgb(13 148 136 / 0.35)",
  },
  [ROOT_CAUSE_EXCLUDE_PERFORMANCE]: {
    bg: "rgb(100 116 139 / 0.15)",
    text: "rgb(71 85 105)",
    border: "rgb(100 116 139 / 0.35)",
  },
};