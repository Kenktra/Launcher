import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LauncherShell } from './launcher/AppShell';
import {
  AddGamePage,
  HomePage,
  KnownPage,
  LibraryPage,
  SettingsPage,
  WelcomePage,
} from './launcher/pages/local';
import { AccountPage, DevicesPage, FriendsPage, ProfilePage } from './launcher/pages/social';
import './launcher/launcher.css';

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/welcome" element={<WelcomePage />} />
        <Route element={<LauncherShell />}>
          <Route index element={<HomePage />} />
          <Route path="library" element={<LibraryPage />} />
          <Route path="add" element={<AddGamePage />} />
          <Route path="known" element={<KnownPage />} />
          <Route path="friends" element={<FriendsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="u/:pseudo" element={<ProfilePage />} />
          <Route path="account" element={<AccountPage />} />
          <Route path="devices" element={<DevicesPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}
