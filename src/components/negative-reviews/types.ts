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
  actions?: { edit: boolean; markCoachingDone: boolean; acknowledge: boolean };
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
  };
  rootCauseSplit: { agentIssue: number; productIssue: number; softSkills: number; other: number };
  hints: { refineOtherCategories: boolean };
  trends: {
    overTimeByWeek: Record<string, number>[];
    byRootCause: { label: string; count: number; percent: number }[];
    byAgent: { name: string; agentIssue: number; productIssue: number; softSkills: number; other: number; total: number }[];
    reviewTurnaround: { onTime: number; late: number };
  };
};