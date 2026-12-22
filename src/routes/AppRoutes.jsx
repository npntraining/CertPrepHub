import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useParams } from 'react-router-dom';
import { PublicLayout } from '@/layouts/PublicLayout';
import { StudentLayout } from '@/layouts/StudentLayout';
import { AdminLayout } from '@/layouts/AdminLayout';
import { ExamLayout } from '@/layouts/ExamLayout';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { AdminRoute } from '@/routes/AdminRoute';
import { Skeleton } from '@/components/common/Skeleton';

// Public Pages
const HomePage = lazy(() => import('@/pages/public/HomePage').then((m) => ({ default: m.HomePage })));
const CoursesPage = lazy(() => import('@/pages/public/CoursesPage').then((m) => ({ default: m.CoursesPage })));
const CategoriesPage = lazy(() => import('@/pages/public/CategoriesPage').then((m) => ({ default: m.CategoriesPage })));
const CourseDetailsPage = lazy(() => import('@/pages/public/CourseDetailsPage').then((m) => ({ default: m.CourseDetailsPage })));
const ModuleDetailsPage = lazy(() => import('@/pages/public/ModuleDetailsPage').then((m) => ({ default: m.ModuleDetailsPage })));
const PracticeTestsPage = lazy(() => import('@/pages/public/TestCatalogPage').then((m) => ({ default: m.PracticeTestsPage })));
const MockTestsPage = lazy(() => import('@/pages/public/TestCatalogPage').then((m) => ({ default: m.MockTestsPage })));
const PricingPage = lazy(() => import('@/pages/public/PricingPage').then((m) => ({ default: m.PricingPage })));
const TestDetailsPage = lazy(() => import('@/pages/public/TestDetailsPage').then((m) => ({ default: m.TestDetailsPage })));
const AboutPage = lazy(() => import('@/pages/public/StaticPages').then((m) => ({ default: m.AboutPage })));
const ContactPage = lazy(() => import('@/pages/public/StaticPages').then((m) => ({ default: m.ContactPage })));
const FaqPage = lazy(() => import('@/pages/public/StaticPages').then((m) => ({ default: m.FaqPage })));
const PrivacyPolicyPage = lazy(() => import('@/pages/public/StaticPages').then((m) => ({ default: m.PrivacyPolicyPage })));
const TermsPage = lazy(() => import('@/pages/public/StaticPages').then((m) => ({ default: m.TermsPage })));

// Auth & Errors
const LoginPage = lazy(() => import('@/pages/auth/LoginPage').then((m) => ({ default: m.LoginPage })));
const OnboardingPage = lazy(() => import('@/pages/student/OnboardingPage').then((m) => ({ default: m.OnboardingPage })));
const NotFoundPage = lazy(() => import('@/pages/errors/ErrorPages').then((m) => ({ default: m.NotFoundPage })));
const UnauthorizedPage = lazy(() => import('@/pages/errors/ErrorPages').then((m) => ({ default: m.UnauthorizedPage })));

// Exam & Results
const ExamPage = lazy(() => import('@/pages/examination/ExamPage').then((m) => ({ default: m.ExamPage })));
const ResultDashboardPage = lazy(() => import('@/pages/results/ResultDashboardPage').then((m) => ({ default: m.ResultDashboardPage })));
const AnswerReviewPage = lazy(() => import('@/pages/results/AnswerReviewPage').then((m) => ({ default: m.AnswerReviewPage })));

// Student Portal
const StudentDashboardPage = lazy(() => import('@/pages/student/StudentDashboardPage').then((m) => ({ default: m.StudentDashboardPage })));
const StudentCertificateDetailPage = lazy(() => import('@/pages/student/StudentCertificateDetailPage').then((m) => ({ default: m.StudentCertificateDetailPage })));
const MyCoursesPage = lazy(() => import('@/pages/student/StudentActivityPages').then((m) => ({ default: m.MyCoursesPage })));
const SubscriptionsPage = lazy(() => import('@/pages/student/SubscriptionsPage').then((m) => ({ default: m.SubscriptionsPage })));
const ProfilePage = lazy(() => import('@/pages/student/StudentInsightsPages').then((m) => ({ default: m.ProfilePage })));
const SettingsPage = lazy(() => import('@/pages/student/StudentInsightsPages').then((m) => ({ default: m.SettingsPage })));

// Admin Portal
const AdminDashboardPage = lazy(() => import('@/pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })));
const AdminCategoriesPage = lazy(() => import('@/pages/admin/AdminCatalogPages').then((m) => ({ default: m.AdminCategoriesPage })));
const AdminCoursesPage = lazy(() => import('@/pages/admin/AdminCatalogPages').then((m) => ({ default: m.AdminCoursesPage })));
const AdminModulesPage = lazy(() => import('@/pages/admin/AdminCatalogPages').then((m) => ({ default: m.AdminModulesPage })));
const AdminTestsPage = lazy(() => import('@/pages/admin/AdminCatalogPages').then((m) => ({ default: m.AdminTestsPage })));
const AdminQuestionBankPage = lazy(() => import('@/pages/admin/AdminCatalogPages').then((m) => ({ default: m.AdminQuestionBankPage })));
const AdminImportJsonPage = lazy(() => import('@/pages/admin/AdminImportJsonPage').then((m) => ({ default: m.AdminImportJsonPage })));
const AdminStudentsPage = lazy(() => import('@/pages/admin/AdminOperationsPages').then((m) => ({ default: m.AdminStudentsPage })));
const AdminEnrollmentsPage = lazy(() => import('@/pages/admin/AdminOperationsPages').then((m) => ({ default: m.AdminEnrollmentsPage })));
const AdminSubscriptionsPage = lazy(() => import('@/pages/admin/AdminSubscriptionsPage').then((m) => ({ default: m.AdminSubscriptionsPage })));
const AdminAttemptsPage = lazy(() => import('@/pages/admin/AdminOperationsPages').then((m) => ({ default: m.AdminAttemptsPage })));
const AdminResultsPage = lazy(() => import('@/pages/admin/AdminOperationsPages').then((m) => ({ default: m.AdminResultsPage })));
const AdminReportsPage = lazy(() => import('@/pages/admin/AdminOperationsPages').then((m) => ({ default: m.AdminReportsPage })));
const AdminSettingsPage = lazy(() => import('@/pages/admin/AdminOperationsPages').then((m) => ({ default: m.AdminSettingsPage })));
const AdminAuditLogsPage = lazy(() => import('@/pages/admin/AdminOperationsPages').then((m) => ({ default: m.AdminAuditLogsPage })));

function RouteFallback() {
  return (
    <div className="container-page space-y-4 py-12">
      <Skeleton className="h-8 w-52" />
      <Skeleton className="h-48 w-full rounded-xl" />
    </div>
  );
}

function RedirectLegacyCourse() {
  const { courseSlug } = useParams();
  return <Navigate to={`/certificates/${courseSlug}`} replace />;
}

function RedirectLegacyModule() {
  const { courseSlug, moduleSlug } = useParams();
  return <Navigate to={`/certificates/${courseSlug}/modules/${moduleSlug}`} replace />;
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        {/* Public Routes */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/certificates" element={<CoursesPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/certificates/:courseSlug" element={<CourseDetailsPage />} />
          <Route path="/certificates/:courseSlug/modules/:moduleSlug" element={<ModuleDetailsPage />} />
          <Route path="/courses" element={<Navigate to="/certificates" replace />} />
          <Route path="/courses/:courseSlug" element={<RedirectLegacyCourse />} />
          <Route path="/courses/:courseSlug/modules/:moduleSlug" element={<RedirectLegacyModule />} />
          <Route path="/practice-tests" element={<PracticeTestsPage />} />
          <Route path="/mock-tests" element={<MockTestsPage />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/tests/:testId" element={<TestDetailsPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
          <Route path="/terms-and-conditions" element={<TermsPage />} />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />
        </Route>

        {/* Student Onboarding (Auth required, profile completion optional) */}
        <Route element={<ProtectedRoute requireCompletedProfile={false} />}>
          <Route element={<PublicLayout />}>
            <Route path="/student/onboarding" element={<OnboardingPage />} />
          </Route>
        </Route>

        {/* Student Portal (Auth + Completed Registration) */}
        <Route element={<ProtectedRoute requireCompletedProfile={true} />}>
          <Route element={<StudentLayout />}>
            <Route path="/student/dashboard" element={<StudentDashboardPage />} />
            <Route path="/student/dashboard/:courseId" element={<StudentCertificateDetailPage />} />
            <Route path="/student/my-certificates" element={<MyCoursesPage />} />
            <Route path="/student/my-courses" element={<Navigate to="/student/my-certificates" replace />} />
            <Route path="/student/my-tests" element={<Navigate to="/student/dashboard" replace />} />
            <Route path="/student/subscriptions" element={<SubscriptionsPage />} />
            <Route path="/student/attempts" element={<Navigate to="/student/dashboard" replace />} />
            <Route path="/student/results" element={<Navigate to="/student/dashboard" replace />} />
            <Route path="/student/results/:attemptId" element={<ResultDashboardPage />} />
            <Route path="/student/results/:attemptId/review" element={<AnswerReviewPage />} />
            <Route path="/student/profile" element={<ProfilePage />} />
            <Route path="/student/settings" element={<SettingsPage />} />
          </Route>

          {/* Distraction-free Examination Engine Layout */}
          <Route element={<ExamLayout />}>
            <Route path="/student/exam/:attemptId" element={<ExamPage />} />
          </Route>
        </Route>

        {/* Protected Administrator Portal */}
        <Route element={<AdminRoute />}>
          <Route element={<AdminLayout />}>
            <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
            <Route path="/admin/categories" element={<AdminCategoriesPage />} />
            <Route path="/admin/certificates" element={<AdminCoursesPage />} />
            <Route path="/admin/courses" element={<Navigate to="/admin/certificates" replace />} />
            <Route path="/admin/modules" element={<AdminModulesPage />} />
            <Route path="/admin/tests" element={<AdminTestsPage />} />
            <Route path="/admin/question-bank" element={<AdminQuestionBankPage />} />
            <Route path="/admin/import-json" element={<AdminImportJsonPage />} />
            <Route path="/admin/students" element={<AdminStudentsPage />} />
            <Route path="/admin/enrollments" element={<AdminEnrollmentsPage />} />
            <Route path="/admin/subscriptions" element={<AdminSubscriptionsPage />} />
            <Route path="/admin/attempts" element={<AdminAttemptsPage />} />
            <Route path="/admin/results" element={<AdminResultsPage />} />
            <Route path="/admin/reports" element={<AdminReportsPage />} />
            <Route path="/admin/settings" element={<AdminSettingsPage />} />
            <Route path="/admin/audit-logs" element={<AdminAuditLogsPage />} />
          </Route>
        </Route>

        <Route element={<PublicLayout />}>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
