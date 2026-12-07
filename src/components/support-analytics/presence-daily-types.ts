export type PresenceTimelineSegment = {
  status: string;
  displayStatus?: string;
  statusGroup: "available" | "unavailable";
  start: string;
  end: string | null;
  durationMinutes: number;
  segmentConfidence?: "confirmed" | "unverified";
  durationExcludedFromCompliance?: boolean;
  startedAtSource?: string | null;
  observedAt?: string | null;
  freshdeskTimestampAt?: string | null;
  unverifiedReason?: string;
};

export type AgentPresenceDailySummary = {
  agentId: string | null;
  freshdeskAgentId: number;
  dateIst: string;
  shiftScheduled: boolean;
  shiftStart: string | null;
  shiftEnd: string | null;
  shiftDisplay: string | null;
  loginAt: string | null;
  loginDurationMinutes?: number;
  logoutAt: string | null;
  stillLoggedIn?: boolean;
  stillOnline: boolean;
  totalUnverifiedMinutes?: number;
  totalsMinutes: Record<string, number>;
  timeline: PresenceTimelineSegment[];
  flags: {
    lateLogin: boolean;
    breakOverLimit: string[];
  };
  pollAccuracyNote: string;
};

export type PresenceDailyPayload = {
  dateIst: string;
  agents: Array<{
    freshdeskAgentId: number;
    agentId: string | null;
    agentName: string;
    presenceDetailAllowed: boolean;
    shiftDisplay: string;
    summary: AgentPresenceDailySummary | null;
  }>;
};

export type PresencePolicy = {
  loginGraceMinutes: number;
  statusLimitMinutes: Record<string, number>;
};