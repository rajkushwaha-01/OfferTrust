import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import ProtectedRoute from './routes/ProtectedRoute';
import RoleRoute from './routes/RoleRoute';
import DashboardLayout from './layouts/DashboardLayout';
import { getHomePathForRole } from './utils/roles';

const LandingPage = lazy(() => import('./pages/auth/LandingPage'));
const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'));
const PublicVerifyPage = lazy(() => import('./pages/public/PublicVerifyPage'));
const PassportVerifyPage = lazy(() => import('./pages/public/PassportVerifyPage'));
const DashboardHome = lazy(() => import('./pages/DashboardHome'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const CompanyTeamPage = lazy(() => import('./pages/companyAdmin/CompanyTeamPage'));
const HrOnboardingPage = lazy(() => import('./pages/hr/HrOnboardingPage'));
const IssueOfferPage = lazy(() => import('./pages/hr/IssueOfferPage'));
const OfferRegisterPage = lazy(() => import('./pages/hr/OfferRegisterPage'));
const CompanyQueuePage = lazy(() => import('./pages/platformAdmin/CompanyQueuePage'));
const UploadVerifyPage = lazy(() => import('./pages/candidate/UploadVerifyPage'));
const MyOffersPage = lazy(() => import('./pages/candidate/MyOffersPage'));
const MyPassportPage = lazy(() => import('./pages/candidate/MyPassportPage'));
const PrivacyConsentPage = lazy(() => import('./pages/candidate/PrivacyConsentPage'));
const CandidateAccessPage = lazy(() => import('./pages/hr/CandidateAccessPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const AuditTrailPage = lazy(() => import('./pages/AuditTrailPage'));
const ReportAndAppealsPage = lazy(() => import('./pages/ReportAndAppealsPage'));
const GovernanceQueuePage = lazy(() => import('./pages/platformAdmin/GovernanceQueuePage'));

function DashboardIndexRedirect() {
  const { user } = useAuth();
  return <Navigate to={getHomePathForRole(user?.role)} replace />;
}

function PublicOnlyRoute({ children }) {
  const { isAuthenticated, user, loading } = useAuth();
  if (loading) return null;
  if (isAuthenticated) {
    return <Navigate to={getHomePathForRole(user?.role)} replace />;
  }
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center bg-white text-xs font-mono text-[#737373]">
              Loading...
            </div>
          }
        >
          <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/verify" element={<PublicVerifyPage />} />
          <Route path="/verify/:offerId" element={<PublicVerifyPage />} />
          <Route path="/passport/verify" element={<PassportVerifyPage />} />
          <Route path="/passport/verify/:presentationId" element={<PassportVerifyPage />} />

          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <LoginPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnlyRoute>
                <RegisterPage />
              </PublicOnlyRoute>
            }
          />

          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardIndexRedirect />} />
            <Route
              path="candidate"
              element={
                <RoleRoute allowedRoles={['candidate']}>
                  <DashboardHome />
                </RoleRoute>
              }
            />
            <Route
              path="candidate/offers"
              element={
                <RoleRoute allowedRoles={['candidate']}>
                  <MyOffersPage />
                </RoleRoute>
              }
            />
            <Route
              path="candidate/passport"
              element={
                <RoleRoute allowedRoles={['candidate']}>
                  <MyPassportPage />
                </RoleRoute>
              }
            />
            <Route
              path="candidate/verify"
              element={
                <RoleRoute allowedRoles={['candidate']}>
                  <UploadVerifyPage />
                </RoleRoute>
              }
            />
            <Route
              path="candidate/privacy"
              element={
                <RoleRoute allowedRoles={['candidate']}>
                  <PrivacyConsentPage />
                </RoleRoute>
              }
            />
            <Route
              path="hr"
              element={
                <RoleRoute allowedRoles={['hr']}>
                  <DashboardHome />
                </RoleRoute>
              }
            />
            <Route
              path="hr/verify"
              element={
                <RoleRoute allowedRoles={['hr']}>
                  <UploadVerifyPage />
                </RoleRoute>
              }
            />
            <Route
              path="hr/candidate-access"
              element={
                <RoleRoute allowedRoles={['hr']}>
                  <CandidateAccessPage />
                </RoleRoute>
              }
            />
            <Route
              path="hr/onboarding"
              element={
                <RoleRoute allowedRoles={['hr']}>
                  <HrOnboardingPage />
                </RoleRoute>
              }
            />
            <Route
              path="hr/issue"
              element={
                <RoleRoute allowedRoles={['hr']}>
                  <IssueOfferPage />
                </RoleRoute>
              }
            />
            <Route
              path="hr/offers"
              element={
                <RoleRoute allowedRoles={['hr']}>
                  <OfferRegisterPage />
                </RoleRoute>
              }
            />
            <Route
              path="company-admin"
              element={
                <RoleRoute allowedRoles={['company_admin']}>
                  <DashboardHome />
                </RoleRoute>
              }
            />
            <Route
              path="company-admin/team"
              element={
                <RoleRoute allowedRoles={['company_admin']}>
                  <CompanyTeamPage />
                </RoleRoute>
              }
            />
            <Route
              path="company-admin/offers"
              element={
                <RoleRoute allowedRoles={['company_admin']}>
                  <OfferRegisterPage />
                </RoleRoute>
              }
            />
            <Route
              path="company-admin/audit"
              element={
                <RoleRoute allowedRoles={['company_admin']}>
                  <AuditTrailPage />
                </RoleRoute>
              }
            />
            <Route
              path="placement"
              element={
                <RoleRoute allowedRoles={['placement_coordinator']}>
                  <DashboardHome />
                </RoleRoute>
              }
            />
            <Route
              path="admin"
              element={
                <RoleRoute allowedRoles={['platform_admin']}>
                  <DashboardHome />
                </RoleRoute>
              }
            />
            <Route
              path="admin/companies"
              element={
                <RoleRoute allowedRoles={['platform_admin']}>
                  <CompanyQueuePage />
                </RoleRoute>
              }
            />
            <Route
              path="admin/governance"
              element={
                <RoleRoute allowedRoles={['platform_admin']}>
                  <GovernanceQueuePage />
                </RoleRoute>
              }
            />
            <Route
              path="admin/audit"
              element={
                <RoleRoute allowedRoles={['platform_admin']}>
                  <AuditTrailPage />
                </RoleRoute>
              }
            />
            <Route
              path="governance"
              element={
                <RoleRoute allowedRoles={['candidate', 'hr', 'company_admin']}>
                  <ReportAndAppealsPage />
                </RoleRoute>
              }
            />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </AuthProvider>
  </BrowserRouter>
);
}
