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
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Checklist weightage</DialogTitle>
          </DialogHeader>
          <QaChecklistWeightsPage embed />
          <div className="flex justify-end pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => navigate("/qa/checklist-weights")}>
              Open full page
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}