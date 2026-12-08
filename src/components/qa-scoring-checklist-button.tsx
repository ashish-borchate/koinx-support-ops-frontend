import { useState } from "react";
import { Button } from "@/components/ui/button";
import { QaScoringChecklistModal } from "@/components/qa-scoring-checklist-modal";
import { useAuth } from "@/lib/auth";

export function QaScoringChecklistButton() {
  const { can } = useAuth();
  const [open, setOpen] = useState(false);
  const canView =
    can("qa.view_own") || can("qa.view_team") || can("qa.create") || can("qa.rubric.configure");
  if (!canView) return null;
  return (
    <>
      <Button type="button" variant="outline" size="sm" className="h-8" onClick={() => setOpen(true)}>
        Scoring checklist
      </Button>
      <QaScoringChecklistModal open={open} onOpenChange={setOpen} />
    </>
  );
}