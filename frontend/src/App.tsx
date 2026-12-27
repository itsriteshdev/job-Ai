import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/features/auth/AuthContext';
import { ProtectedRoute, PublicOnlyRoute } from '@/components/layout/RouteGuards';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { LandingPage } from '@/pages/LandingPage';
import { LoginPage } from '@/pages/LoginPage';
import { RegisterPage } from '@/pages/RegisterPage';
import { ForgotPasswordPage } from '@/pages/ForgotPasswordPage';
import { ResetPasswordPage } from '@/pages/ResetPasswordPage';
import { DashboardOverviewPage } from '@/pages/DashboardOverviewPage';
import { FindJobsPage } from '@/pages/FindJobsPage';
import { JobAnalysisPage } from '@/pages/JobAnalysisPage';
import { ResumesPage } from '@/pages/ResumesPage';
import { ResumeEditorPage } from '@/pages/ResumeEditorPage';
import { AiMatchingPage } from '@/pages/AiMatchingPage';
import { AiObservabilityPage } from '@/pages/AiObservabilityPage';
import { ApplicationsPage } from '@/pages/ApplicationsPage';
import { NotificationsPage } from '@/pages/NotificationsPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { SettingsPage } from '@/pages/SettingsPage';
import { NotFoundPage } from '@/pages/NotFoundPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public landing page */}
            <Route path="/" element={<LandingPage />} />

            {/* Auth pages (redirect to dashboard if already signed in) */}
            <Route element={<PublicOnlyRoute />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
            </Route>

            {/* Protected dashboard routes */}
            <Route element={<ProtectedRoute />}>
              <Route path="/dashboard" element={<DashboardLayout />}>
                <Route index element={<DashboardOverviewPage />} />
                <Route path="jobs" element={<FindJobsPage />} />
                <Route path="jobs/:jobId/analysis" element={<JobAnalysisPage />} />
                <Route path="resumes" element={<ResumesPage />} />
                <Route path="resumes/editor/:id" element={<ResumeEditorPage />} />
                <Route path="matching" element={<AiMatchingPage />} />
                <Route path="ai-observability" element={<AiObservabilityPage />} />
                <Route path="applications" element={<ApplicationsPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
                <Route path="profile" element={<ProfilePage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Route>
            </Route>

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </BrowserRouter>
        <Toaster
          position="top-right"
          richColors
          closeButton
          toastOptions={{
            className: 'font-sans',
          }}
        />
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
