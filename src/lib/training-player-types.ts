export type TrainingPlayerResponse = {
  progressionLocksOff?: boolean;
  course: { id: string; title: string; description: string; isReference: boolean };
  enrollment: { progressPct: number; status: string; dueDate: string } | null;
  stats: { moduleCount: number; lessonCount: number; estMinutes: number; quizCount: number };
  quizzes: { id: string; scope: string; refId: string; title: string; gated: boolean }[];
  quizAttempts: Record<string, { score: number; passed: boolean; retakeAvailable?: boolean }>;
  outline: {
    id: string;
    externalId?: string;
    title: string;
    description: string;
    order: number;
    icon: string;
    isPublished?: boolean;
    sections: {
      id: string;
      title: string;
      lessons: { id: string; title: string; estMinutes: number }[];
    }[];
  }[];
  lessonStates: Record<string, { locked: boolean; completed: boolean; contentUpdated?: boolean }>;
  sectionStates: Record<
    string,
    { locked: boolean; quizPassed: boolean; quizId?: string; lessonsComplete: boolean }
  >;
  moduleStates: Record<
    string,
    { locked: boolean; quizPassed: boolean; quizId?: string; lockHint?: string; isFinalAssessment?: boolean }
  >;
};