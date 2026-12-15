export const TRAINING_CONTENT_CATEGORIES = [
  { value: "error", label: "Training content: Error" },
  { value: "outdated", label: "Training content: Outdated" },
  { value: "suggestion", label: "Training content: Suggestion" },
  { value: "complaint", label: "Training content: Complaint" },
] as const;

export type TrainingContentCategory = (typeof TRAINING_CONTENT_CATEGORIES)[number]["value"];