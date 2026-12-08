import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';
import { AdminPage } from '@/pages/AdminPage';
import {
  AccountRecoveryPage,
  LoginPage,
  RegisterPage,
  SuperAdminBootstrapPage,
} from '@/pages/AuthPages';
import { CommunityPage, NotificationsPage } from '@/pages/CommunityAndNotificationsPages';
import { ControlCenterPage } from '@/pages/ControlCenterPage';
import { DiscoveriesPage, MyCollectionPage } from '@/pages/DiscoveriesAndCollectionPages';
import { DownloadsPage, InstalledGamesPage } from '@/pages/DownloadsAndInstalledPages';
import { FriendsActivityPage } from '@/pages/FriendsActivityPage';
import { GameDetailPage } from '@/pages/GameDetailPage';
import { HomePage } from '@/pages/HomePage';
import { LandingPage } from '@/pages/LandingPage';
import { LauncherAccessPage } from '@/pages/LauncherAccessPage';
import { LibraryDiscoverPage } from '@/pages/LibraryDiscoverPage';
import { MyStatisticsPage } from '@/pages/MyStatisticsPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { PublishingWizardPage } from '@/pages/PublishingWizardPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { StudioDashboardPage } from '@/pages/StudioDashboardPage';
import { StudioDetailPage, StudiosPage } from '@/pages/StudiosPages';
import { useAuthStore } from '@/stores/authStore';

function RootEntry() {
  const accessToken = useAuthStore((s) => s.accessToken);
  return accessToken ? <Navigate to="/home" replace /> : <LandingPage />;
}

export function AppRoutes() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const refreshMe = useAuthStore((s) => s.refreshMe);

  useEffect(() => {
    if (accessToken) {
      void refreshMe();
    }
  }, [accessToken, refreshMe]);

  return (
    <Routes>
      {/* Point d'entrée public : la page d'accès au launcher. */}
      <Route path="/" element={<RootEntry />} />
      <Route path="welcome" element={<LandingPage />} />
      <Route path="launcher" element={<LauncherAccessPage />} />

      <Route element={<AppShell />}>
        <Route path="home" element={<HomePage />} />
        <Route path="discover" element={<LibraryDiscoverPage />} />
        <Route path="library" element={<LibraryDiscoverPage />} />
        <Route path="games/:slug" element={<GameDetailPage />} />
        <Route path="studios" element={<StudiosPage />} />
        <Route path="studios/:slug" element={<StudioDetailPage />} />
        <Route path="community" element={<CommunityPage />} />
        <Route path="developers/:slug" element={<CommunityPage />} />
        <Route path="u/:username" element={<ProfilePage />} />

        <Route path="statistics" element={<MyStatisticsPage />} />
        <Route path="discoveries" element={<DiscoveriesPage />} />
        <Route path="collection" element={<MyCollectionPage />} />
        <Route path="friends" element={<FriendsActivityPage />} />

        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="forgot-password" element={<AccountRecoveryPage />} />
        <Route path="superadmin-bootstrap" element={<SuperAdminBootstrapPage />} />

        <Route path="downloads" element={<DownloadsPage />} />
        <Route path="installed" element={<InstalledGamesPage />} />

        <Route
          path="profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="studio"
          element={
            <ProtectedRoute>
              <StudioDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="studio/projects/:id/publish"
          element={
            <ProtectedRoute>
              <PublishingWizardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="settings"
          element={
            <ProtectedRoute>
              <SettingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="notifications"
          element={
            <ProtectedRoute>
              <NotificationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin"
          element={
            <ProtectedRoute allowedRoles={['Moderator', 'Administrator', 'SuperAdmin', 'Publication Manager']}>
              <AdminPage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>

      <Route
        path="control"
        element={
          <ProtectedRoute allowedRoles={['SuperAdmin']}>
            <ControlCenterPage />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;
