import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import ProtectedRoute from './routes/ProtectedRoute';
import RoleRoute from './routes/RoleRoute';
import DashboardLayout from './layouts/DashboardLayout';
import LandingPage from './pages/auth/LandingPage';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import DashboardHome from './pages/DashboardHome';
import SettingsPage from './pages/SettingsPage';
import PublicVerifyPage from './pages/public/PublicVerifyPage';
import CompanyTeamPage from './pages/companyAdmin/CompanyTeamPage';
import HrOnboardingPage from './pages/hr/HrOnboardingPage';
import IssueOfferPage from './pages/hr/IssueOfferPage';
import OfferRegisterPage from './pages/hr/OfferRegisterPage';
import CompanyQueuePage from './pages/platformAdmin/CompanyQueuePage';
import UploadVerifyPage from './pages/candidate/UploadVerifyPage';
import MyOffersPage from './pages/candidate/MyOffersPage';
import PrivacyConsentPage from './pages/candidate/PrivacyConsentPage';
import CandidateAccessPage from './pages/hr/CandidateAccessPage';
import NotificationsPage from './pages/NotificationsPage';
import AuditTrailPage from './pages/AuditTrailPage';
import ReportAndAppealsPage from './pages/ReportAndAppealsPage';
import GovernanceQueuePage from './pages/platformAdmin/GovernanceQueuePage';
import { getHomePathForRole } from './utils/roles';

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
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/verify" element={<PublicVerifyPage />} />
          <Route path="/verify/:offerId" element={<PublicVerifyPage />} />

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
      </AuthProvider>
    </BrowserRouter>
  );
}
