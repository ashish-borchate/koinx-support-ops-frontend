/** Semantic colors for Call Intelligence (light + dark via Tailwind tokens) */
export const CI = {
  answered: {
    border: "border-emerald-500",
    text: "text-emerald-700 dark:text-emerald-400",
    bg: "bg-emerald-500/12",
    fill: "#16a34a",
  },
  missed: {
    border: "border-red-500",
    text: "text-red-700 dark:text-red-400",
    bg: "bg-red-500/12",
    fill: "#dc2626",
  },
  ivr: {
    border: "border-orange-500",
    text: "text-orange-700 dark:text-orange-400",
    bg: "bg-orange-500/12",
    fill: "#ea580c",
  },
  outsideShift: {
    border: "border-slate-400",
    text: "text-slate-600 dark:text-slate-400",
    bg: "bg-slate-500/12",
    fill: "#64748b",
  },
  callbackDone: {
    border: "border-blue-500",
    text: "text-blue-700 dark:text-blue-400",
    bg: "bg-blue-500/12",
    fill: "#2563eb",
  },
  customerResolved: {
    border: "border-teal-500",
    text: "text-teal-700 dark:text-teal-400",
    bg: "bg-teal-500/12",
    fill: "#0d9488",
  },
  openOverdue: {
    border: "border-red-500",
    text: "text-red-700 dark:text-red-400",
    bg: "bg-red-500/12",
    fill: "#dc2626",
  },
} as const;

export type FlowStepTone = keyof typeof CI;

export const FLOW_STEP_TONE: Record<string, FlowStepTone> = {
  team_total_inbound: "answered",
  team_inbound_connected: "answered",
  team_missed: "missed",
  team_ivr_callbacks: "ivr",
  team_callbacks_done: "callbackDone",
  team_customer_reconnected: "customerResolved",
  team_open_callbacks: "openOverdue",
};