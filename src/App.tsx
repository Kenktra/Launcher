import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LauncherShell } from './launcher/AppShell';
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
import './launcher/launcher.css';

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
          <Route path="known" element={<KnownPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <VisualEditor />
    </HashRouter>
  );
}
