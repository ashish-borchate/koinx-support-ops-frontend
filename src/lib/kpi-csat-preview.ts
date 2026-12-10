export function previewCsatFromCounts(positive: number, negative: number, neutral: number) {
  const total = positive + negative + neutral;
  if (total <= 0) return { csatPercent: 0, dsatPercent: 0, totalAnswered: 0, zeroSurveys: true };
  return {
    totalAnswered: total,
    zeroSurveys: false,
    csatPercent: Math.round((positive / total) * 1000) / 10,
    dsatPercent: Math.round(((negative + neutral) / total) * 1000) / 10,
  };
}