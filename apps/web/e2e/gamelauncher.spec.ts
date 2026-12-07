import { expect, test } from '@playwright/test';

test.describe('GameLauncher — Parcours End-to-End Web & API PostgreSQL/S3 Réels', () => {
  test('charge le catalogue dynamique, inscrit un utilisateur, consulte une fiche et lance WebRuntime', async ({
    page,
  }) => {
    await page.goto('/');

    // 1. Accueil & catalogue dynamique chargé depuis PostgreSQL 17.2
    await expect(page.getByText('GameLauncher').first()).toBeVisible();
    await expect(page.getByText(/Nebula Vanguard/i).first()).toBeVisible();

    // 2. Inscription d'un nouveau compte réel partagé Web & Desktop
    const suffix = Date.now().toString().slice(-6);
    const username = `e2e_player_${suffix}`;
    const email = `${username}@gamelauncher.local`;

    await page.goto('/register');
    await page.getByLabel(/Nom d'utilisateur/i).fill(username);
    await page.getByLabel(/Adresse e-mail/i).fill(email);
    await page.getByLabel(/^Mot de passe$/i).fill('E2ePlayer!2026#');
    await page.getByLabel(/^Confirmation$/i).fill('E2ePlayer!2026#');
    await page.getByRole('button', { name: /Créer mon compte/i }).click();

    await expect(page.getByText(new RegExp(username, 'i')).first()).toBeVisible();

    // 3. Catalogue Découvrir / Bibliothèque dynamique
    await page.goto('/discover');
    await expect(page.getByText(/Nebula Vanguard/i).first()).toBeVisible();

    // 4. Fiche détaillée et lancement réel dans le lecteur isolé WebRuntime
    await page.goto('/games/nebula-vanguard');
    await expect(
      page.getByRole('heading', { level: 1, name: /Nebula Vanguard/i }),
    ).toBeVisible();

    const playWebButton = page.getByRole('button', { name: /Lancer/i }).first();
    await playWebButton.click();

    const iframe = page.locator('iframe');
    await expect(iframe).toBeVisible();
  });

  test('permet à un administrateur de se connecter et de naviguer dans l’interface d’administration complète', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel(/Adresse e-mail ou nom d'utilisateur/i).fill('admin@gamelauncher.local');
    await page.getByLabel(/^Mot de passe$/i).fill('Admin!Game2026#');
    await page.getByRole('button', { name: /^Se connecter$/i }).click();

    await expect(page.getByRole('link', { name: /Administration/i }).first()).toBeVisible();

    await page.goto('/admin');
    await expect(
      page.getByRole('heading', { name: /Administration/i }).first(),
    ).toBeVisible();

    const pendingBtn = page.getByRole('button', { name: /Publications en attente/i });
    await expect(pendingBtn).toBeVisible();
    await pendingBtn.click();

    const storageBtn = page.getByRole('button', { name: /^Stockage$/i });
    await expect(storageBtn).toBeVisible();
    await storageBtn.click();
  });
});
