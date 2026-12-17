import { lazy } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { HOST_TEST_BUILD } from './config/env';
import { LauncherShell } from './launcher/AppShell';
import { VisualEditor } from './launcher/customizer/VisualEditor';
import {
  AddGamePage,
  LibraryPage,
  LoginPage,
  SettingsPage,
  WelcomePage,
} from './launcher/pages/local';
import { HomePage } from './launcher/pages/home/HomePage';
import { SERVER_FEATURE_PAGES } from './launcher/controlCenter/featurePages';
import './launcher/launcher.css';

// Les pages hors connexion/accueil sont chargées à la demande : le bundle
// initial ne contient plus le centre de contrôle, les studios ni les réglages.
const HostTestPage = lazy(() =>
  import('./launcher/pages/host').then((module) => ({ default: module.HostTestPage })),
);
const ProgressPage = lazy(() =>
  import('./launcher/pages/progress').then((module) => ({ default: module.ProgressPage })),
);
const ControlCenterLayout = lazy(() =>
  import('./launcher/pages/controlCenter/ControlCenterLayout').then((module) => ({
    default: module.ControlCenterLayout,
  })),
);
const ControlCenterOverviewPage = lazy(() =>
  import('./launcher/pages/controlCenter/OverviewPage').then((module) => ({
    default: module.ControlCenterOverviewPage,
  })),
);
const ControlCenterModulesPage = lazy(() =>
  import('./launcher/pages/controlCenter/ModulesPage').then((module) => ({
    default: module.ControlCenterModulesPage,
  })),
);
const ControlCenterModulePage = lazy(() =>
  import('./launcher/pages/controlCenter/ModulePage').then((module) => ({
    default: module.ControlCenterModulePage,
  })),
);
const ControlCenterThemesPage = lazy(() =>
  import('./launcher/pages/controlCenter/ThemesPage').then((module) => ({
    default: module.ControlCenterThemesPage,
  })),
);
const ControlCenterAccountsPage = lazy(() =>
  import('./launcher/pages/controlCenter/AccountsPage').then((module) => ({
    default: module.ControlCenterAccountsPage,
  })),
);
const ControlCenterPreferencesPage = lazy(() =>
  import('./launcher/pages/controlCenter/PreferencesPage').then((module) => ({
    default: module.ControlCenterPreferencesPage,
  })),
);
const ControlCenterSystemPage = lazy(() =>
  import('./launcher/pages/controlCenter/SystemPage').then((module) => ({
    default: module.ControlCenterSystemPage,
  })),
);
const ControlCenterServerFeaturePage = lazy(() =>
  import('./launcher/pages/controlCenter/ServerFeaturePage').then((module) => ({
    default: module.ControlCenterServerFeaturePage,
  })),
);
const StudiosLayout = lazy(() =>
  import('./launcher/pages/studios/PublicPages').then((module) => ({
    default: module.StudiosLayout,
  })),
);
const StudioDiscoverPage = lazy(() =>
  import('./launcher/pages/studios/PublicPages').then((module) => ({
    default: module.StudioDiscoverPage,
  })),
);
const StudioPublicPage = lazy(() =>
  import('./launcher/pages/studios/PublicPages').then((module) => ({
    default: module.StudioPublicPage,
  })),
);
const StudioRecruitmentPage = lazy(() =>
  import('./launcher/pages/studios/PublicPages').then((module) => ({
    default: module.StudioRecruitmentPage,
  })),
);
const StudioRankingsPage = lazy(() =>
  import('./launcher/pages/studios/PublicPages').then((module) => ({
    default: module.StudioRankingsPage,
  })),
);
const StudioManagePage = lazy(() =>
  import('./launcher/pages/studios/ManagePage').then((module) => ({
    default: module.StudioManagePage,
  })),
);
const StudioAdminPage = lazy(() =>
  import('./launcher/pages/studios/AdminPage').then((module) => ({
    default: module.StudioAdminPage,
  })),
);
const CatalogPage = lazy(() =>
  import('./launcher/pages/catalog/CatalogPage').then((module) => ({
    default: module.CatalogPage,
  })),
);
const GameDetailPage = lazy(() =>
  import('./launcher/pages/catalog/CatalogPage').then((module) => ({
    default: module.GameDetailPage,
  })),
);
const DownloadsPage = lazy(() =>
  import('./launcher/pages/downloads/DownloadsPage').then((module) => ({
    default: module.DownloadsPage,
  })),
);
const OwnProfilePage = lazy(() =>
  import('./launcher/pages/community/ProfilePages').then((module) => ({
    default: module.OwnProfilePage,
  })),
);
const PublicProfilePage = lazy(() =>
  import('./launcher/pages/community/ProfilePages').then((module) => ({
    default: module.PublicProfilePage,
  })),
);
const CommunityPage = lazy(() =>
  import('./launcher/pages/community/CommunityPage').then((module) => ({
    default: module.CommunityPage,
  })),
);
const FriendsPage = lazy(() =>
  import('./launcher/pages/community/FriendsPage').then((module) => ({
    default: module.FriendsPage,
  })),
);
const BadgesAdminPage = lazy(() =>
  import('./launcher/pages/community/BadgesAdminPage').then((module) => ({
    default: module.BadgesAdminPage,
  })),
);
const ScannerPage = lazy(() =>
  import('./launcher/pages/scanner/ScannerPage').then((module) => ({
    default: module.ScannerPage,
  })),
);
const PublishWizardPage = lazy(() =>
  import('./launcher/pages/platform/PublishWizardPage').then((module) => ({
    default: module.PublishWizardPage,
  })),
);
const DlcHubPage = lazy(() =>
  import('./launcher/pages/platform/DlcHubPage').then((module) => ({
    default: module.DlcHubPage,
  })),
);
const ThemeEditorPage = lazy(() =>
  import('./launcher/pages/themes/ThemeEditorPage').then((module) => ({
    default: module.ThemeEditorPage,
  })),
);
const ShopPage = lazy(() =>
  import('./launcher/pages/shop/ShopPage').then((module) => ({
    default: module.ShopPage,
  })),
);
const ProfilesPage = lazy(() =>
  import('./launcher/pages/profiles/ProfilesPage').then((module) => ({
    default: module.ProfilesPage,
  })),
);
const NotificationsPage = lazy(() =>
  import('./launcher/pages/notifications/NotificationsPage').then((module) => ({
    default: module.NotificationsPage,
  })),
);
const WidgetsPage = lazy(() =>
  import('./launcher/pages/widgets/WidgetsPage').then((module) => ({
    default: module.WidgetsPage,
  })),
);
const PresetsPage = lazy(() =>
  import('./launcher/pages/presets/PresetsPage').then((module) => ({
    default: module.PresetsPage,
  })),
);

export default function App() {
  return (
    <HashRouter>
      <Routes>
          <Route path="/welcome" element={<WelcomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route element={<LauncherShell />}>
            <Route index element={<HomePage />} />
            <Route path="library" element={<LibraryPage />} />
            <Route path="catalog" element={<CatalogPage />} />
            <Route path="catalog/:gameId" element={<GameDetailPage />} />
            <Route path="downloads" element={<DownloadsPage />} />
            <Route path="community" element={<CommunityPage />} />
            <Route path="friends" element={<FriendsPage />} />
            <Route path="profile" element={<OwnProfilePage />} />
            <Route path="profile/:username" element={<PublicProfilePage />} />
            <Route path="admin/badges" element={<BadgesAdminPage />} />
            <Route path="add" element={<AddGamePage />} />
            <Route path="progress" element={<ProgressPage />} />
            <Route path="stats" element={<Navigate to="/progress" replace />} />
            <Route path="scanner" element={<ScannerPage />} />
            <Route path="known" element={<Navigate to="/scanner" replace />} />
            <Route path="publish" element={<PublishWizardPage />} />
            <Route path="dlcs" element={<DlcHubPage />} />
            <Route path="presets" element={<PresetsPage />} />
            <Route path="widgets" element={<WidgetsPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="themes" element={<ThemeEditorPage />} />
            <Route path="shop" element={<ShopPage />} />
            <Route path="profiles" element={<ProfilesPage />} />
            <Route path="studios" element={<StudiosLayout />}>
              <Route index element={<StudioDiscoverPage />} />
              <Route path="recruitment" element={<StudioRecruitmentPage />} />
              <Route path="rankings" element={<StudioRankingsPage />} />
              <Route path="manage" element={<StudioManagePage />} />
              <Route path="admin" element={<StudioAdminPage />} />
              <Route path=":slug" element={<StudioPublicPage />} />
            </Route>
            {HOST_TEST_BUILD ? <Route path="host-test" element={<HostTestPage />} /> : null}
            <Route path="settings" element={<SettingsPage />} />
            <Route path="control-center" element={<ControlCenterLayout />}>
              <Route index element={<ControlCenterOverviewPage />} />
              <Route path="modules" element={<ControlCenterModulesPage />} />
              <Route path="modules/:moduleId" element={<ControlCenterModulePage />} />
              <Route path="themes" element={<ControlCenterThemesPage />} />
              <Route path="accounts" element={<ControlCenterAccountsPage />} />
              <Route path="preferences" element={<ControlCenterPreferencesPage />} />
              <Route path="system" element={<ControlCenterSystemPage />} />
              {SERVER_FEATURE_PAGES.map((feature) => (
                <Route
                  key={feature.id}
                  path={feature.id}
                  element={<ControlCenterServerFeaturePage featureId={feature.id} />}
                />
              ))}
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <VisualEditor />
    </HashRouter>
  );
}
