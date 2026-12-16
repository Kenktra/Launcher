import { lazy, Suspense, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { HOST_TEST_BUILD } from './config/env';
import { LauncherShell } from './launcher/AppShell';
import { LoadingScreen } from './launcher/components';
import { StudioGuard } from './studio/StudioShell';
import type { StudioAppId } from './studio/store';
import { VisualEditor } from './launcher/customizer/VisualEditor';
import {
  AddGamePage,
  HomePage,
  KnownPage,
  LibraryPage,
  LoginPage,
  SettingsPage,
  WelcomePage,
} from './launcher/pages/local';
import { SERVER_FEATURE_PAGES } from './launcher/controlCenter/featurePages';
import './launcher/launcher.css';

// Les pages hors connexion/accueil sont chargées à la demande : le bundle
// initial ne contient plus le centre de contrôle, les studios ni les réglages.
const StudioPage = lazy(() =>
  import('./studio/StudioPage').then((module) => ({ default: module.StudioPage })),
);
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

const ModelStudioPage = lazy(() =>
  import('./studio/model/ModelStudioPage').then((module) => ({ default: module.ModelStudioPage })),
);
const PhotoStudioPage = lazy(() =>
  import('./studio/photo/PhotoStudioPage').then((module) => ({ default: module.PhotoStudioPage })),
);
const VideoStudioPage = lazy(() =>
  import('./studio/video/VideoStudioPage').then((module) => ({ default: module.VideoStudioPage })),
);
const CodeStudioPage = lazy(() =>
  import('./studio/code/CodeStudioPage').then((module) => ({ default: module.CodeStudioPage })),
);

function StudioToolRoute({ appId, children }: { appId: StudioAppId; children: ReactNode }) {
  return (
    <StudioGuard appId={appId}>
      <Suspense fallback={<LoadingScreen label="Ouverture de l’outil…" />}>{children}</Suspense>
    </StudioGuard>
  );
}

export default function App() {
  return (
    <HashRouter>
      <Suspense fallback={<LoadingScreen label="Chargement de la page…" />}>
        <Routes>
          <Route path="/welcome" element={<WelcomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route element={<LauncherShell />}>
            <Route index element={<HomePage />} />
            <Route path="library" element={<LibraryPage />} />
            <Route path="add" element={<AddGamePage />} />
            <Route path="progress" element={<ProgressPage />} />
            <Route path="known" element={<KnownPage />} />
            <Route path="studio" element={<StudioPage />} />
            <Route path="studios" element={<StudiosLayout />}>
              <Route index element={<StudioDiscoverPage />} />
              <Route path="recruitment" element={<StudioRecruitmentPage />} />
              <Route path="rankings" element={<StudioRankingsPage />} />
              <Route path="manage" element={<StudioManagePage />} />
              <Route path="admin" element={<StudioAdminPage />} />
              <Route path=":slug" element={<StudioPublicPage />} />
            </Route>
            <Route
              path="studio/model"
              element={
                <StudioToolRoute appId="model">
                  <ModelStudioPage />
                </StudioToolRoute>
              }
            />
            <Route
              path="studio/photo"
              element={
                <StudioToolRoute appId="photo">
                  <PhotoStudioPage />
                </StudioToolRoute>
              }
            />
            <Route
              path="studio/video"
              element={
                <StudioToolRoute appId="video">
                  <VideoStudioPage />
                </StudioToolRoute>
              }
            />
            <Route
              path="studio/code"
              element={
                <StudioToolRoute appId="code">
                  <CodeStudioPage />
                </StudioToolRoute>
              }
            />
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
      </Suspense>
      <VisualEditor />
    </HashRouter>
  );
}
