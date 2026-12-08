import { QaChecklistReferenceContent } from "@/components/qa-checklist-reference-content";
import { QaSectionShell } from "@/components/qa-section-shell";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";

export function QaChecklistReferencePage() {
  const { can } = useAuth();
  const canView =
    can("qa.view_own") || can("qa.view_team") || can("qa.create") || can("qa.rubric.configure");

  if (!canView) {
    return (
      <QaSectionShell sectionTitle="Scoring checklist">
        <p className="text-sm text-muted-foreground">You do not have permission to view the checklist.</p>
        <Button variant="outline" asChild>
          <Link to="/qa">Back to QA</Link>
        </Button>
      </QaSectionShell>
    );
  }

  return (
    <QaSectionShell sectionTitle="Scoring checklist">
      <QaChecklistReferenceContent />
    </QaSectionShell>
  );
}