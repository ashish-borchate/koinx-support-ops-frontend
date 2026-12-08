import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { QaChecklistReferenceContent } from "@/components/qa-checklist-reference-content";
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
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[90vh] w-[min(1100px,80vw)] max-w-none flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="border-b border-border/50 px-5 py-3">
            <DialogTitle className="text-base">Scoring checklist</DialogTitle>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            <QaChecklistReferenceContent compact />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}