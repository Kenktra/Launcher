import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '@/App';
import { useLauncherStore } from '@/launcher/store';

beforeEach(() => {
  window.localStorage.clear();
  window.location.hash = '#/welcome';
  useLauncherStore.setState({
    ready: false,
    loading: false,
    profile: null,
    games: [],
    account: null,
    supabaseConfigured: false,
    scanGames: [],
    scanProgress: null,
    scanSummary: null,
    scanning: false,
    error: null,
  });
});

describe('Game Launcher', () => {
  it('affiche la création du profil local au premier démarrage', async () => {
    render(<App />);
    expect(
      await screen.findByRole('heading', { name: /Crée ton profil local/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Pseudo/i)).toBeInTheDocument();
  });
});
