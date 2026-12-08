import { Navigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { QaListPage } from "@/pages/qa";

export function QaMyCasesQaPage() {
  const { effective } = useAuth();
  if (effective?.roleKey !== "senior_agent") return <Navigate to="/qa" replace />;
  return <QaListPage variant="my_cases_qa" />;
}