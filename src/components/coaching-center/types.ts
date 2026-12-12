export type CoachingPeriod =
  | "all"
  | "today"
  | "yesterday"
  | "this_week"
  | "last_week"
  | "this_month"
  | "last_month"
  | "custom";

export type FlowKey = "all" | "open" | "awaiting_ack" | "completed" | "overdue" | "due_soon";

export type CoachingSessionType = "one_on_one" | "group_huddle";

export type CoachingRecord = {
  id: string;
  listKind?: "record" | "group";
  groupSessionId?: string | null;
  sessionType?: CoachingSessionType | null;
  agentCount?: number;
  acknowledgedCount?: number;
  isGroupSession?: boolean;
  agentPrivateNote?: string;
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
    canComplete: boolean;
    canConfirm: boolean;
    canDispute: boolean;
    canRequestAck: boolean;
    canDiscuss: boolean;
  };
};

export type CoachingFlow = {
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

export type CoachingGroupMember = {
  recordId: string;
  agentId: string;
  agentName: string;
  status: string;
  acknowledgedAt: string | null;
  agentPrivateNote: string;
};

export type CoachingGroupDetail = {
  id: string;
  groupSessionId: string;
  listKind: "group";
  reason: string;
  context: string;
  category: string;
  ownerId: string | null;
  ownerName: string | null;
  coachName: string | null;
  sessionDate: string;
  coachingNotes: string;
  improvementPlan: string;
  dueAt: string;
  status: string;
  sessionType: CoachingSessionType;
  agentCount: number;
  acknowledgedCount: number;
  members: CoachingGroupMember[];
  actions?: {
    canComplete: boolean;
    canEdit: boolean;
    canDelete: boolean;
  };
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