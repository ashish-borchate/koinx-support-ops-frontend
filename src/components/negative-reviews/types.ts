export type ReviewRow = {
  id: string;
  addedDateIst?: string;
  ticketDate: string;
  ticketNumber: string;
  agentId: string;
  agentName: string;
  summaryOfIssue: string;
  summaryPreview: string;
  rootCause: string | null;
  softSkillsMissing: boolean | null;
  softSkillsCategories: string[];
  coachingNeeded: boolean | null;
  coachingStatus: string | null;
  coachingNotes: string;
  acknowledgedByAgent: boolean | null;
  reviewDate: string | null;
  supervisorReviewPending?: boolean;
  autoFetched?: boolean;
  supervisorReviewSla?: { label: string; tone: "amber" | "red"; state: string } | null;
  linkedCoaching?: { id: string; status: string; href: string } | null;
  performanceExcluded?: boolean;
  performanceExcludedReason?: string | null;
  performanceExcludedAt?: string | null;
  needsRootCause?: boolean;
  customerFeedbackPreview?: string | null;
  csatClassification?: string | null;
  csatResponseId?: string | null;
  csatPrimaryScore?: number | null;
  reviewStatus?: "pending_review" | "reviewed" | "follow_up_done";
  reviewStatusLabel?: string;
  followUpTracked?: boolean;
  followUp?: {
    done: boolean;
    summary: string | null;
    outcome: "resolved" | "still_unhappy" | "no_response" | null;
    doneByName: string | null;
    doneAt: string | null;
    onTime: boolean | null;
    slaLabel: string | null;
    slaTone: "muted" | "amber" | "red" | null;
    doneLabel: string | null;
    timingLabel?: "on time" | "late" | null;
  } | null;
  canManageFollowUp?: boolean;
  actions?: { edit: boolean; delete?: boolean; markCoachingDone: boolean; acknowledge: boolean };
};

export type NrDashboardResponse = {
  dateField: "added" | "ticket";
  cards: { total: number };
  flow: {
    dsatsIn: number;
    pendingReview: number;
    pendingReviewOverdue: number;
    reviewed: number;
    coachingRequired: number;
    coachingDone: number;
    agentAcknowledged: number;
    ackPending: number;
    excludedFromPerformance?: number;
  };
  rootCauseSplit: {
    agentKnowledgeGap: number;
    agentResponseQuality: number;
    productIssue: number;
    processPolicy: number;
    needsRootCause: number;
  };
  hints: { refineNeedsRootCause?: boolean };
  trends: {
    overTimeByWeek: Record<string, number>[];
    byRootCause: { label: string; count: number; percent: number }[];
    byAgent: {
      name: string;
      agentKnowledgeGap: number;
      agentResponseQuality: number;
      productIssue: number;
      processPolicy: number;
      total: number;
    }[];
    reviewTurnaround: { onTime: number; late: number };
  };
};