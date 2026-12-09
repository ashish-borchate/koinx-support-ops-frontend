export type CoachingPeriod =
  | "all"
  | "today"
  | "yesterday"
  | "this_week"
  | "last_week"
  | "this_month"
  | "last_month";

export type FlowKey =
  | "all"
  | "needs_triage"
  | "open"
  | "awaiting_ack"
  | "completed"
  | "overdue"
  | "due_soon";

export type CoachingRecord = {
  id: string;
  agentId: string;
  agentName: string;
  sourceType: string;
  sourceLabel: string;
  sourceHref: string | null;
  category: string;
  reason: string;
  context: string;
  ownerId: string | null;
  ownerName: string | null;
  submittedByName: string | null;
  coachName: string | null;
  status: string;
  dueAt: string;
  ackDueAt?: string | null;
  sessionDate: string;
  coachingNotes: string;
  improvementPlan: string;
  completedAt: string | null;
  completedByName: string | null;
  agentConfirmedAt?: string | null;
  acknowledgedAt?: string | null;
  acknowledgedByName?: string | null;
  openedAt?: string | null;
  dismissedReason?: string;
  createdAt: string;
  coachSla: string;
  ackSla: string;
  discussion?: {
    id: string;
    authorName: string;
    kind: string;
    title: string;
    message: string;
    mentions?: { userId: string; displayNameSnapshot: string }[];
    createdAt: string;
  }[];
  actions?: {
    canOpenTriage?: boolean;
    canDismissTriage?: boolean;
    canComplete: boolean;
    canConfirm: boolean;
    canDispute: boolean;
    canRequestAck: boolean;
    canDiscuss: boolean;
  };
};

export type CoachingFlow = {
  needsTriage: number;
  open: number;
  awaitingAck: number;
  completed: number;
  overdue: number;
  dueSoon: number;
};

export type CoachingInsights = {
  byCategory: { label: string; count: number }[];
  byAgent: { name: string; count: number }[];
  onTimeCreatePct: number | null;
  onTimeClosePct: number | null;
  repeatCategories: {
    agentId: string;
    agentName: string;
    categories: { category: string; count: number }[];
  }[];
};

export type CoachingListResponse = {
  stats: CoachingFlow & { completedThisMonth: number; active?: number; awaitingConfirmation?: number };
  flow: CoachingFlow;
  insights: CoachingInsights;
  records: CoachingRecord[];
  categories: string[];
  agentView?: boolean;
  period?: string;
};