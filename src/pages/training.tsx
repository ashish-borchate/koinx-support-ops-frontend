import { Navigate, Route, Routes } from "react-router-dom";
import { TrainingErrorBoundary } from "@/components/training-error-boundary";
import { useAuth } from "@/lib/auth";
import { TrainingCoursesPage } from "@/pages/training-courses";
import { TrainingSandboxPage } from "@/pages/training-sandbox";

function TrainingSandboxRoute() {
  const { can } = useAuth();
  if (!can("training.manage")) return <Navigate to="/training" replace />;
  return <TrainingSandboxPage />;
}

export function TrainingRoutes() {
  return (
    <TrainingErrorBoundary>
      <Routes>
        <Route index element={<TrainingCoursesPage />} />
        <Route path="sandbox" element={<TrainingSandboxRoute />} />
        <Route path="*" element={<Navigate to="/training" replace />} />
      </Routes>
    </TrainingErrorBoundary>
  );
}