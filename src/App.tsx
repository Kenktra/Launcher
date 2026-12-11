import { lazy, Suspense, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { HOST_TEST_BUILD } from './config/env';
import { LauncherShell } from './launcher/AppShell';
import { LoadingScreen } from './launcher/components';
import { StudioGuard } from './studio/StudioShell';
import { StudioPage } from './studio/StudioPage';
import type { StudioAppId } from './studio/store';
import { VisualEditor } from './launcher/customizer/VisualEditor';
import { HostTestPage } from './launcher/pages/host';
import { ProgressPage } from './launcher/pages/progress';
import {
  AddGamePage,
  HomePage,
  KnownPage,
  LibraryPage,
  LoginPage,
  SettingsPage,
  WelcomePage,
} from './launcher/pages/local';
import { ControlCenterLayout } from './launcher/pages/controlCenter/ControlCenterLayout';
import { ControlCenterOverviewPage } from './launcher/pages/controlCenter/OverviewPage';
import { ControlCenterModulesPage } from './launcher/pages/controlCenter/ModulesPage';
import { ControlCenterModulePage } from './launcher/pages/controlCenter/ModulePage';
import { ControlCenterThemesPage } from './launcher/pages/controlCenter/ThemesPage';
import { ControlCenterAccountsPage } from './launcher/pages/controlCenter/AccountsPage';
import { ControlCenterPreferencesPage } from './launcher/pages/controlCenter/PreferencesPage';
import { ControlCenterSystemPage } from './launcher/pages/controlCenter/SystemPage';
import { ControlCenterServerFeaturePage } from './launcher/pages/controlCenter/ServerFeaturePage';
import { SERVER_FEATURE_PAGES } from './launcher/controlCenter/featurePages';
import {
  StudioDiscoverPage,
  StudioPublicPage,
  StudioRankingsPage,
  StudioRecruitmentPage,
  StudiosLayout,
} from './launcher/pages/studios/PublicPages';
import { StudioManagePage } from './launcher/pages/studios/ManagePage';
import { StudioAdminPage } from './launcher/pages/studios/AdminPage';
import './launcher/launcher.css';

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
      <VisualEditor />
    </HashRouter>
  );
}
