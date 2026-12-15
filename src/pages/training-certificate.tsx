import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";

export function TrainingCertificatePage() {
  const { courseId } = useParams();
  const { data } = useQuery({
    queryKey: ["training", "certificate", courseId],
    queryFn: () =>
      api<{ courseTitle: string; learnerName: string; completedAt: string }>(
        `/api/training/courses/${courseId}/certificate`,
      ),
    enabled: Boolean(courseId),
  });

  if (!data) return <div className="p-6 text-sm text-muted-foreground">Certificate not available.</div>;

  return (
    <div className="flex min-h-[80vh] items-center justify-center p-6 print:p-0">
      <div className="w-full max-w-2xl rounded-2xl border-4 border-primary/30 bg-card p-12 text-center shadow-lg print:border-2 print:shadow-none">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-muted-foreground">KoinX Support Hub</p>
        <h1 className="mt-4 text-3xl font-bold">Certificate of completion</h1>
        <p className="mt-6 text-lg">Awarded to</p>
        <p className="text-2xl font-semibold text-primary">{data.learnerName}</p>
        <p className="mt-6 text-muted-foreground">For completing</p>
        <p className="text-xl font-medium">{data.courseTitle}</p>
        <p className="mt-8 text-sm text-muted-foreground">
          {data.completedAt ? new Date(data.completedAt).toLocaleDateString() : ""}
        </p>
        <Button className="mt-8 print:hidden" onClick={() => window.print()}>
          Print
        </Button>
      </div>
    </div>
  );
}