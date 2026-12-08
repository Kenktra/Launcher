import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { StudioProjectDto } from '@/api/platformApi';
import { platformApi } from '@/api/platformApi';
import { AdminPublicationReviewSection } from '@/components/admin/AdminPublicationReviewSection';
import { PublishingWizardPage } from '@/pages/PublishingWizardPage';
import { useAuthStore } from '@/stores/authStore';

const CHECKLIST_OK = [
  { key: 'title', label: 'Titre renseigné', ok: true, hint: '' },
  { key: 'cover', label: 'Couverture présente', ok: true, hint: '' },
  { key: 'build', label: 'Build Web vérifié', ok: true, hint: '' },
];

function makeProject(overrides: Partial<StudioProjectDto> = {}): StudioProjectDto {
  return {
    id: 'proj-1',
    studioId: 'studio-1',
    studioName: 'Studio Nova',
    studioSlug: 'studio-nova',
    slug: 'jeu-test',
    title: 'Jeu Test',
    shortDescription: 'Un jeu de test complet pour la publication.',
    description: 'Une description suffisamment longue pour valider le dossier de publication.',
    logoUrl: null,
    coverImageUrl: '/assets/covers/nebula-vanguard.png',
    screenshots: ['/assets/covers/hero-banner.png', '/assets/covers/iron-citadel.png'],
    trailerUrl: null,
    genre: 'Arcade',
    categorySlug: 'action-arcade',
    technologies: ['TypeScript', 'Canvas'],
    platforms: ['web'],
    minRequirements: '',
    webLaunchUrl: '/samples/jeu-test/index.html',
    installInstructions: '',
    dependencies: '',
    usefulLinks: [],
    status: 'Draft',
    versions: [
      {
        id: 'ver-1',
        versionNumber: '1.0.0',
        changelog: 'Version initiale.',
        files: [],
        status: 'Draft',
        submittedAt: null,
        reviewedAt: null,
        reviewNote: null,
        createdBy: 'user-1',
        createdAt: '2026-12-01T10:00:00.000Z',
      },
    ],
    currentVersionId: 'ver-1',
    publishedVersionId: null,
    pendingVersionId: null,
    reviewHistory: [],
    createdBy: 'user-1',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-08T10:00:00.000Z',
    checklist: CHECKLIST_OK,
    missingCount: 0,
    ...overrides,
  };
}

function renderWizard() {
  return render(
    <MemoryRouter initialEntries={['/studio/projects/proj-1/publish']}>
      <Routes>
        <Route path="/studio/projects/:id/publish" element={<PublishingWizardPage />} />
        <Route path="/studio" element={<div>Espace studio</div>} />
        <Route path="/games/:slug" element={<div>Fiche publique</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

function stepButton(label: string): HTMLElement {
  const button = screen
    .getAllByRole('button')
    .find((candidate) => candidate.textContent?.includes(label));
  if (!button) throw new Error(`Étape « ${label} » introuvable.`);
  return button;
}

describe('Parcours de publication en 7 étapes', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({ accessToken: 'jwt-studio', user: null });
    vi.spyOn(platformApi, 'project').mockResolvedValue(makeProject());
    vi.spyOn(platformApi, 'updateProject').mockResolvedValue(makeProject());
    vi.spyOn(platformApi, 'validateProject').mockResolvedValue({
      valid: true,
      checklist: CHECKLIST_OK,
      missingCount: 0,
    });
    vi.spyOn(platformApi, 'submitProject').mockResolvedValue(
      makeProject({
        status: 'PendingReview',
        pendingVersionId: 'ver-1',
        reviewHistory: [
          {
            id: 'event-1',
            action: 'Submitted',
            actorUserName: 'studio_nova',
            reason: 'Merci pour la vérification.',
            at: '2026-12-08T11:00:00.000Z',
            fromStatus: 'Draft',
            toStatus: 'PendingReview',
          },
        ],
      }),
    );
  });

  it('parcourt les étapes et soumet le dossier à la vérification', async () => {
    const user = userEvent.setup();
    renderWizard();

    expect(await screen.findByRole('heading', { name: 'Jeu Test' })).toBeInTheDocument();

    await user.click(stepButton('Fichiers'));
    expect(screen.getByText('Aucun fichier pour cette version')).toBeInTheDocument();

    await user.click(stepButton('Configuration'));
    expect(screen.getByText('Plateformes compatibles')).toBeInTheDocument();

    await user.click(stepButton('Présentation'));
    expect(screen.getByText('Captures d’écran')).toBeInTheDocument();

    await user.click(stepButton('Vérification'));
    expect(screen.getByText('Contrôle avant soumission')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Vérifier et continuer/i }));

    await waitFor(() =>
      expect(platformApi.validateProject).toHaveBeenCalledWith('proj-1'),
    );

    await user.click(stepButton('Soumission'));
    expect(screen.getByText('Soumission à la vérification')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox'), 'Merci pour la vérification.');
    await user.click(screen.getByRole('button', { name: /Soumettre à la vérification/i }));

    await waitFor(() =>
      expect(platformApi.submitProject).toHaveBeenCalledWith(
        'proj-1',
        'Merci pour la vérification.',
      ),
    );
    expect(await screen.findByText('Historique du dossier')).toBeInTheDocument();
    expect(screen.getAllByText('En attente de vérification').length).toBeGreaterThan(0);
    expect(screen.getByText('Merci pour la vérification.')).toBeInTheDocument();
  });

  it('bloque la soumission quand la checklist serveur signale un manque', async () => {
    const user = userEvent.setup();
    vi.spyOn(platformApi, 'project').mockResolvedValue(
      makeProject({
        missingCount: 1,
        checklist: [
          ...CHECKLIST_OK.slice(0, 2),
          { key: 'build', label: 'Build Web vérifié', ok: false, hint: 'Ajoutez un fichier.' },
        ],
      }),
    );
    renderWizard();

    expect(await screen.findByRole('heading', { name: 'Jeu Test' })).toBeInTheDocument();
    await user.click(stepButton('Soumission'));

    expect(screen.getByRole('button', { name: /Soumettre à la vérification/i })).toBeDisabled();
    expect(screen.getByText(/1 élément\(s\) manquant\(s\)/i)).toBeInTheDocument();
    expect(platformApi.submitProject).not.toHaveBeenCalled();
  });

  it('permet au Super Admin d’approuver un dossier dans la file de revue', async () => {
    const user = userEvent.setup();
    useAuthStore.setState({
      accessToken: 'jwt-admin',
      user: {
        id: 'user-admin',
        userName: 'admin',
        email: 'admin@gamelauncher.local',
        emailConfirmed: true,
        displayName: 'Admin',
        avatarUrl: null,
        bio: '',
        isActive: true,
        roles: ['SuperAdmin'],
        permissions: ['admin.catalog', 'publication.review'],
        createdAt: '2026-12-01T10:00:00.000Z',
      },
    });
    vi.spyOn(platformApi, 'adminProjects').mockResolvedValue([
      makeProject({ status: 'PendingReview', pendingVersionId: 'ver-1' }),
    ]);
    const approve = vi
      .spyOn(platformApi, 'approvePublication')
      .mockResolvedValue(makeProject({ status: 'Approved' }));

    render(
      <MemoryRouter>
        <AdminPublicationReviewSection />
      </MemoryRouter>,
    );

    await user.click(await screen.findByRole('button', { name: /Approuver/i }));

    await waitFor(() => expect(approve).toHaveBeenCalledWith('proj-1', undefined));
  });

  it('enregistre automatiquement le brouillon après une modification', async () => {
    renderWizard();

    const titleInput = await screen.findByDisplayValue('Jeu Test');
    fireEvent.change(titleInput, { target: { value: 'Jeu Test — Édition 2027' } });

    await waitFor(
      () =>
        expect(platformApi.updateProject).toHaveBeenCalledWith(
          'proj-1',
          expect.objectContaining({ title: 'Jeu Test — Édition 2027' }),
        ),
      { timeout: 2500 },
    );
  });
});
