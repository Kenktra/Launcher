import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';
import { AdminPage } from '@/pages/AdminPage';
import { AccountRecoveryPage, LoginPage, RegisterPage } from '@/pages/AuthPages';
import { CommunityPage, NotificationsPage } from '@/pages/CommunityAndNotificationsPages';
import { DeveloperPage } from '@/pages/DeveloperPage';
import { DiscoveriesPage, MyCollectionPage } from '@/pages/DiscoveriesAndCollectionPages';
import { DownloadsPage, InstalledGamesPage } from '@/pages/DownloadsAndInstalledPages';
import { FriendsActivityPage } from '@/pages/FriendsActivityPage';
import { GameDetailPage } from '@/pages/GameDetailPage';
import { HomePage } from '@/pages/HomePage';
import { LibraryDiscoverPage } from '@/pages/LibraryDiscoverPage';
import { MyStatisticsPage } from '@/pages/MyStatisticsPage';
import { MyUniversePage } from '@/pages/MyUniversePage';
import { ProfilePage } from '@/pages/ProfilePage';
import { SettingsPage } from '@/pages/SettingsPage';
import { useAuthStore } from '@/stores/authStore';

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
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="discover" element={<LibraryDiscoverPage />} />
        <Route path="library" element={<LibraryDiscoverPage />} />
        <Route path="games/:slug" element={<GameDetailPage />} />
        <Route path="community" element={<CommunityPage />} />
        <Route path="developers/:slug" element={<CommunityPage />} />
        <Route path="u/:username" element={<ProfilePage />} />

        {/* Gaming Ecosystem Routes */}
        <Route path="universe" element={<MyUniversePage />} />
        <Route path="statistics" element={<MyStatisticsPage />} />
        <Route path="discoveries" element={<DiscoveriesPage />} />
        <Route path="collection" element={<MyCollectionPage />} />
        <Route path="friends" element={<FriendsActivityPage />} />

        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="forgot-password" element={<AccountRecoveryPage />} />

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
          path="developer"
          element={
            <ProtectedRoute>
              <DeveloperPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin"
          element={
            <ProtectedRoute allowedRoles={['Moderator', 'Administrator', 'SuperAdmin']}>
              <AdminPage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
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
