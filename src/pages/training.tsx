import { Navigate, Route, Routes } from "react-router-dom";
import { TrainingErrorBoundary } from "@/components/training-error-boundary";
import { useAuth } from "@/lib/auth";
import { TrainingCoursesPage } from "@/pages/training-courses";
import { TrainingSandboxPage } from "@/pages/training-sandbox";
import { TrainingCoursePlayerPage } from "@/pages/training-course-player";
import { TrainingLessonViewPage } from "@/pages/training-lesson-view";
import { TrainingQuizPage } from "@/pages/training-quiz";
import { TrainingQuizBuilderPage } from "@/pages/training-quiz-builder";
import { TrainingManageListPage } from "@/pages/training-manage";
import { TrainingCourseManagerPage } from "@/pages/training-course-manager";
import { TrainingReportsPage } from "@/pages/training-reports";
import { TrainingCertificatePage } from "@/pages/training-certificate";
import { TrainingImportPage } from "@/pages/training-import";
import { TrainingDashboardPage } from "@/pages/training-dashboard";
import { TrainingFinalExamPage } from "@/pages/training-final-exam";
import { TrainingAssessmentMarkingPage } from "@/pages/training-assessment-marking";

function TrainingSandboxRoute() {
  const { can } = useAuth();
  if (!can("training.manage")) return <Navigate to="/training" replace />;
  return <TrainingSandboxPage />;
}

function TrainingEditRoute({ children }: { children: React.ReactNode }) {
  const { can } = useAuth();
  if (!can("training.edit")) return <Navigate to="/training" replace />;
  return children;
}

function TrainingManageRoute({ children }: { children: React.ReactNode }) {
  const { can } = useAuth();
  if (!can("training.manage")) return <Navigate to="/training" replace />;
  return children;
}

function TrainingDashboardRoute() {
  const { can } = useAuth();
  if (!can("training.dashboard")) return <Navigate to="/training" replace />;
  return <TrainingDashboardPage />;
}

export function TrainingRoutes() {
  return (
    <TrainingErrorBoundary>
      <Routes>
        <Route index element={<TrainingCoursesPage />} />
        <Route path="dashboard" element={<TrainingDashboardRoute />} />
        <Route path="sandbox" element={<TrainingSandboxRoute />} />
        <Route path="courses/:courseId/play" element={<TrainingCoursePlayerPage />} />
        <Route path="courses/:courseId" element={<TrainingCoursePlayerPage />} />
        <Route path="courses/:courseId/lessons/:lessonId" element={<TrainingLessonViewPage />} />
        <Route path="courses/:courseId/certificate" element={<TrainingCertificatePage />} />
        <Route path="quizzes/:quizId" element={<TrainingQuizPage />} />
        <Route path="final/:quizId" element={<TrainingFinalExamPage />} />
        <Route
          path="assessment-marking"
          element={
            <TrainingEditRoute>
              <TrainingAssessmentMarkingPage />
            </TrainingEditRoute>
          }
        />
        <Route
          path="quizzes/:quizId/edit"
          element={
            <TrainingEditRoute>
              <TrainingQuizBuilderPage />
            </TrainingEditRoute>
          }
        />
        <Route
          path="manage"
          element={
            <TrainingManageRoute>
              <TrainingManageListPage />
            </TrainingManageRoute>
          }
        />
        <Route
          path="manage/:courseId"
          element={
            <TrainingManageRoute>
              <TrainingCourseManagerPage />
            </TrainingManageRoute>
          }
        />
        <Route
          path="reports"
          element={
            <TrainingManageRoute>
              <TrainingReportsPage />
            </TrainingManageRoute>
          }
        />
        <Route
          path="import"
          element={
            <TrainingManageRoute>
              <TrainingImportPage />
            </TrainingManageRoute>
          }
        />
        <Route path="*" element={<Navigate to="/training" replace />} />
      </Routes>
    </TrainingErrorBoundary>
  );
}