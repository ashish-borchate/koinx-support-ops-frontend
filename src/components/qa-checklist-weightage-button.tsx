import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth";
import { QaChecklistWeightsPage } from "@/pages/qa-checklist-weights";

export function QaChecklistWeightageButton() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  if (!can("qa.rubric.configure")) return null;
  return (
    <>
      <Button type="button" variant="outline" size="sm" className="h-8" onClick={() => setOpen(true)}>
        Checklist weightage
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[90vh] w-[min(1100px,80vw)] max-w-none flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="border-b border-border/50 px-5 py-3">
            <DialogTitle className="text-base">Checklist weightage</DialogTitle>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-auto px-5 py-4">
            <QaChecklistWeightsPage embed />
          </div>
          <div className="flex justify-end border-t border-border/50 px-5 py-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => navigate("/qa/checklist-weights")}>
              Open full page
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}