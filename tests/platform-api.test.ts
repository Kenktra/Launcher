/**
 * Tests d'intégration HTTP du cœur plateforme (Express, sans navigateur).
 *
 * Couvre : bootstrap unique du Super Admin, connexion, interdiction d'un second
 * Super Admin, rôles/permissions, studios et workflow de publication complet
 * (brouillon → soumission → décision → publication → mise à jour).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import express from 'express';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gamelauncher-platform-'));
process.env.PLATFORM_DATA_DIR = dataDir;
process.env.SEED_DEMO_ACCOUNTS = 'false';
process.env.SUPER_ADMIN_BOOTSTRAP_TOKEN = 'test-bootstrap-token-0123456789';
process.env.NODE_ENV = 'test';

const { registerPlatformRoutes, listPublishedStudioGames } = await import(
  '../src/server/platformRouter'
);

const app = express();
app.use(express.json({ limit: '2mb' }));
registerPlatformRoutes({ app });
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  res.status(500).json({ success: false, message: err.message });
});

const server = http.createServer(app);
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
if (!address || typeof address === 'string') throw new Error('Serveur de test non démarré.');
const base = `http://127.0.0.1:${address.port}`;

interface ApiResult<T = any> {
  status: number;
  body: { success: boolean; data?: T; message?: string; code?: string };
  data: T;
}

async function api<T = any>(
  route: string,
  options: { method?: string; token?: string; body?: unknown; raw?: Buffer; query?: string } = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  let body: BodyInit | undefined;
  if (options.raw) {
    headers['Content-Type'] = 'application/octet-stream';
    body = new Uint8Array(options.raw);
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  const res = await fetch(`${base}${route}${options.query ?? ''}`, {
    method: options.method ?? (body ? 'POST' : 'GET'),
    headers,
    body,
  });
  const json = (await res.json()) as ApiResult<T>['body'];
  return { status: res.status, body: json, data: json.data as T };
}

const SUPER_PASSWORD = 'Kenktra!Super2026';
const MEMBER_PASSWORD = 'Studio!Lead2026';

test('Plateforme — sécurité, rôles, studios et publication', async (t: TestContext) => {
  let superToken = '';
  let leadToken = '';
  let leadId = '';
  let studioId = '';
  let projectId = '';
  let adminUserId = '';
  let adminToken = '';
  let pmToken = '';
  let outsiderId = '';
  let outsiderToken = '';

  await t.test("l'initialisation est requise et protégée par un jeton", async () => {
    const status = await api('/api/auth/superadmin/bootstrap-status');
    assert.equal(status.status, 200);
    assert.equal(status.data.bootstrapRequired, true);
    assert.equal(status.data.initialized, false);

    const reservedLogin = await api('/api/auth/login', {
      body: { identifier: 'Kenktra_7003', password: SUPER_PASSWORD },
    });
    assert.equal(reservedLogin.status, 409);
    assert.equal(reservedLogin.body.code, 'SUPERADMIN_BOOTSTRAP_REQUIRED');

    const wrongToken = await api('/api/auth/superadmin/bootstrap', {
      body: {
        bootstrapToken: 'mauvais-jeton',
        password: SUPER_PASSWORD,
        confirmPassword: SUPER_PASSWORD,
      },
    });
    assert.equal(wrongToken.status, 403);
    assert.equal(wrongToken.body.code, 'INVALID_BOOTSTRAP_TOKEN');

    const weakPassword = await api('/api/auth/superadmin/bootstrap', {
      body: {
        bootstrapToken: 'test-bootstrap-token-0123456789',
        password: 'motdepasse',
        confirmPassword: 'motdepasse',
      },
    });
    assert.equal(weakPassword.status, 403);
    assert.equal(weakPassword.body.code, 'WEAK_PASSWORD');
  });

  await t.test('le Super Admin unique peut être initialisé puis se connecter', async () => {
    const boot = await api('/api/auth/superadmin/bootstrap', {
      body: {
        bootstrapToken: 'test-bootstrap-token-0123456789',
        password: SUPER_PASSWORD,
        confirmPassword: SUPER_PASSWORD,
      },
    });
    assert.equal(boot.status, 200);
    assert.equal(boot.data.user.userName, 'Kenktra_7003');
    assert.ok(boot.data.user.roles.includes('SuperAdmin'));
    assert.ok(boot.data.accessToken);
    superToken = boot.data.accessToken;

    const again = await api('/api/auth/superadmin/bootstrap', {
      body: {
        bootstrapToken: 'test-bootstrap-token-0123456789',
        password: SUPER_PASSWORD,
        confirmPassword: SUPER_PASSWORD,
      },
    });
    assert.equal(again.status, 409);
    assert.equal(again.body.code, 'SUPERADMIN_ALREADY_INITIALIZED');

    const login = await api('/api/auth/login', {
      body: { identifier: 'Kenktra_7003', password: SUPER_PASSWORD },
    });
    assert.equal(login.status, 200);
    assert.equal(login.data.user.userName, 'Kenktra_7003');

    const badLogin = await api('/api/auth/login', {
      body: { identifier: 'Kenktra_7003', password: 'mauvais-mot-de-passe' },
    });
    assert.equal(badLogin.status, 401);
  });

  await t.test('un second Super Admin et la modification du compte réservé sont interdits', async () => {
    const secondSuper = await api('/api/admin/users', {
      token: superToken,
      body: {
        userName: 'imposteur',
        email: 'imposteur@example.test',
        role: 'SuperAdmin',
        password: 'Imposteur!2026',
      },
    });
    assert.equal(secondSuper.status, 403);
    assert.equal(secondSuper.body.code, 'SECOND_SUPERADMIN_FORBIDDEN');

    const me = await api('/api/auth/me', { token: superToken });
    assert.equal(me.status, 200);
    const reservedId = me.data.id as string;

    const deleteReserved = await api(`/api/admin/users/${reservedId}`, {
      method: 'DELETE',
      token: superToken,
    });
    assert.equal(deleteReserved.status, 403);

    const demoteReserved = await api(`/api/admin/users/${reservedId}/roles`, {
      method: 'PUT',
      token: superToken,
      body: { roles: ['Member'] },
    });
    assert.equal(demoteReserved.status, 403);

    const registerReserved = await api('/api/auth/register', {
      body: {
        userName: 'Kenktra_7003',
        email: 'autre@example.test',
        password: MEMBER_PASSWORD,
      },
    });
    assert.equal(registerReserved.status, 409);
  });

  await t.test('un administrateur nommé par le Super Admin ne peut pas créer de Super Admin', async () => {
    const created = await api('/api/admin/users', {
      token: superToken,
      body: {
        userName: 'ops_admin',
        email: 'ops@example.test',
        role: 'Administrator',
        displayName: 'Ops Admin',
      },
    });
    assert.equal(created.status, 200);
    adminUserId = created.data.user.id;
    const tempPassword = created.data.generatedTemporaryPassword as string;

    const login = await api('/api/auth/login', {
      body: { identifier: 'ops_admin', password: tempPassword },
    });
    assert.equal(login.status, 200);
    adminToken = login.data.accessToken;

    const escalation = await api(`/api/admin/users/${adminUserId}/roles`, {
      method: 'PUT',
      token: adminToken,
      body: { roles: ['SuperAdmin'] },
    });
    assert.equal(escalation.status, 403);

    const secondAdmin = await api('/api/admin/users', {
      token: adminToken,
      body: { userName: 'ops_two', email: 'ops2@example.test', role: 'Administrator' },
    });
    assert.equal(secondAdmin.status, 403);
    assert.equal(secondAdmin.body.code, 'PRIVILEGED_ROLE');

    const createModerator = await api('/api/admin/users', {
      token: adminToken,
      body: { userName: 'ops_mod', email: 'opsmod@example.test', role: 'Moderator' },
    });
    assert.equal(createModerator.status, 403, 'Un Administrateur ne peut pas nommer un Modérateur.');
    assert.equal(createModerator.body.code, 'PRIVILEGED_ROLE');

    const pm = await api('/api/admin/users', {
      token: superToken,
      body: {
        userName: 'pub_manager',
        email: 'pm@example.test',
        role: 'Publication Manager',
        displayName: 'Gestionnaire Publication',
      },
    });
    assert.equal(pm.status, 200);
    const pmLogin = await api('/api/auth/login', {
      body: {
        identifier: 'pub_manager',
        password: pm.data.generatedTemporaryPassword as string,
      },
    });
    assert.equal(pmLogin.status, 200);
    pmToken = pmLogin.data.accessToken;
  });

  await t.test('création et gestion des rôles personnalisés', async () => {
    const anonymousRoles = await api('/api/roles');
    assert.equal(anonymousRoles.status, 401);

    const rolesList = await api<Array<{ associatedUsers: Array<Record<string, unknown>> }>>('/api/roles', {
      token: adminToken,
    });
    assert.equal(rolesList.status, 200);
    for (const roleItem of rolesList.data) {
      for (const associated of roleItem.associatedUsers) {
        assert.equal('email' in associated, false, 'GET /api/roles ne doit jamais exposer les e-mails.');
      }
    }

    const role = await api('/api/roles', {
      token: superToken,
      body: { name: 'Testeur QA', description: 'Vérifie les dossiers de test.' },
    });
    assert.equal(role.status, 200);

    const updated = await api('/api/roles/Testeur%20QA/permissions', {
      method: 'PUT',
      token: superToken,
      body: { permissions: ['catalog.read', 'publication.review'] },
    });
    assert.equal(updated.status, 200);
    const perms = (updated.data.permissions ?? []) as string[];
    assert.ok(perms.includes('publication.review'));

    const forbidden = await api('/api/roles', {
      token: adminToken,
      body: { name: 'Rôle pirate' },
    });
    assert.equal(forbidden.status, 403);

    const protectedRole = await api('/api/roles/SuperAdmin', {
      method: 'DELETE',
      token: superToken,
    });
    assert.equal(protectedRole.status, 403);
  });

  await t.test('parcours studio : création, membre, rôle interne, retrait', async () => {
    const lead = await api('/api/auth/register', {
      body: {
        userName: 'studio_lead',
        email: 'lead@example.test',
        password: MEMBER_PASSWORD,
        displayName: 'Studio Lead',
      },
    });
    assert.equal(lead.status, 200);
    leadToken = lead.data.accessToken;
    leadId = lead.data.user.id;

    const mate = await api('/api/auth/register', {
      body: { userName: 'studio_mate', email: 'mate@example.test', password: MEMBER_PASSWORD },
    });
    assert.equal(mate.status, 200);

    const outsider = await api('/api/auth/register', {
      body: { userName: 'outsider', email: 'outsider@example.test', password: MEMBER_PASSWORD },
    });
    assert.equal(outsider.status, 200);
    outsiderId = outsider.data.user.id;
    outsiderToken = outsider.data.accessToken;

    const studio = await api('/api/studios', {
      token: leadToken,
      body: {
        name: 'Atelier Test',
        description: 'Studio de test pour la plateforme.',
        presentation: 'Nous concevons des jeux web indépendants.',
      },
    });
    assert.equal(studio.status, 200);
    studioId = studio.data.id;

    const added = await api(`/api/studios/${studioId}/members`, {
      token: leadToken,
      body: { identifier: 'studio_mate', role: 'Developer' },
    });
    assert.equal(added.status, 200);
    assert.equal(added.data.members.length, 2);

    const mateId = (added.data.members as Array<{ userId: string; userName: string }>).find(
      (m) => m.userName === 'studio_mate',
    )?.userId;
    assert.ok(mateId);

    const roleUpdate = await api(`/api/studios/${studioId}/members/${mateId}`, {
      method: 'PUT',
      token: leadToken,
      body: { role: 'Designer' },
    });
    assert.equal(roleUpdate.status, 200);
    const mateRole = (roleUpdate.data.members as Array<{ userId: string; role: string }>).find(
      (m) => m.userId === mateId,
    )?.role;
    assert.equal(mateRole, 'Designer');

    const outsiderAdd = await api(`/api/studios/${studioId}/members`, {
      token: leadToken,
      body: { identifier: 'outsider', role: 'Owner' },
    });
    // Le rôle Propriétaire ne peut jamais être attribué via cette route.
    assert.equal(outsiderAdd.status, 400);
    assert.match(String(outsiderAdd.body.message), /Propriétaire/i);

    const outsiderProject = await api(`/api/studios/${studioId}/projects`, {
      token: outsiderToken,
      body: { title: 'Jeu interdit' },
    });
    assert.equal(outsiderProject.status, 403);

    const removed = await api(`/api/studios/${studioId}/members/${mateId}`, {
      method: 'DELETE',
      token: leadToken,
    });
    assert.equal(removed.status, 200);
    assert.equal(removed.data.members.length, 1); // seul le propriétaire reste
  });

  await t.test('publication : brouillon, soumission, refus, nouvelle soumission, validation', async () => {
    const project = await api(`/api/studios/${studioId}/projects`, {
      token: leadToken,
      body: {
        title: 'Signal Perdu',
        shortDescription: 'Un puzzle narratif dans une station orbitale abandonnée.',
        description:
          'Signal Perdu est un puzzle narratif en vue isométrique. Explorez une station orbitale abandonnée, reconstituez les journaux de bord et comprenez pourquoi le signal a cessé.',
        logoUrl: '/assets/covers/logo-mark.png',
        coverImageUrl: '/assets/covers/nebula-vanguard.png',
        screenshots: ['/assets/covers/nebula-vanguard.png', '/assets/covers/cybergrid-protocol.png'],
        genre: 'Puzzle narratif',
        categorySlug: 'puzzle-cyber',
        technologies: ['TypeScript', 'Canvas'],
        platforms: ['web'],
        webLaunchUrl: '/samples/nebula-vanguard/index.html',
      },
    });
    assert.equal(project.status, 200);
    projectId = project.data.id;
    assert.equal(project.data.status, 'Draft');

    const validation = await api(`/api/studio/projects/${projectId}/validate`, {
      token: leadToken,
      body: {},
    });
    assert.equal(validation.status, 200);
    assert.equal(validation.data.valid, true);

    const publicBefore = await api<{ items: Array<{ id: string }> }>('/api/public/games');
    assert.equal(publicBefore.data.items.some((g) => g.id === projectId), false);

    const submit = await api(`/api/studio/projects/${projectId}/submit`, {
      token: leadToken,
      body: { note: 'Première soumission.' },
    });
    assert.equal(submit.status, 200);
    assert.equal(submit.data.status, 'PendingReview');

    const blockedPublish = await api(`/api/admin/publications/${projectId}/publish`, {
      token: superToken,
      body: {},
    });
    assert.equal(blockedPublish.status, 409);

    const queue = await api('/api/admin/publication-queue', { token: superToken });
    assert.equal(queue.status, 200);
    assert.ok((queue.data as Array<{ projectId: string }>).some((item) => item.projectId === projectId));

    const unauthorizedQueue = await api('/api/admin/publication-queue', { token: leadToken });
    assert.equal(unauthorizedQueue.status, 403);

    const changes = await api(`/api/admin/publications/${projectId}/request-changes`, {
      token: superToken,
      body: { reason: 'Ajoutez une capture supplémentaire et précisez les contrôles.' },
    });
    assert.equal(changes.status, 200);
    assert.equal(changes.data.status, 'ChangesRequested');

    const resubmit = await api(`/api/studio/projects/${projectId}/submit`, {
      token: leadToken,
      body: { note: 'Captures complétées.' },
    });
    assert.equal(resubmit.status, 200);
    assert.equal(resubmit.data.status, 'PendingReview');

    const approve = await api(`/api/admin/publications/${projectId}/approve`, {
      token: superToken,
      body: { reason: 'Dossier conforme.' },
    });
    assert.equal(approve.status, 200);
    assert.equal(approve.data.status, 'Approved');

    const editApproved = await api(`/api/studio/projects/${projectId}`, {
      method: 'PUT',
      token: leadToken,
      body: { title: 'Signal Perdu (modifié après approbation)' },
    });
    assert.equal(editApproved.status, 409);
    assert.equal(editApproved.body.code, 'LOCKED_PROJECT');

    const publish = await api(`/api/admin/publications/${projectId}/publish`, {
      token: superToken,
      body: {},
    });
    assert.equal(publish.status, 200);
    assert.equal(publish.data.status, 'Published');

    const publicAfter = await api<{ items: Array<{ id: string }> }>('/api/public/games');
    assert.ok(publicAfter.data.items.some((g) => g.id === projectId));

    const detail = await api('/api/public/games/signal-perdu');
    assert.equal(detail.status, 200);
    assert.equal(detail.data.title, 'Signal Perdu');
    assert.equal(detail.data.launchConfig.canPlayInWeb, true);
  });

  await t.test('mise à jour : la version publique reste en ligne pendant la vérification', async () => {
    const version = await api(`/api/studio/projects/${projectId}/versions`, {
      token: leadToken,
      body: { versionNumber: '1.1.0', changelog: 'Nouvelle salle et corrections.' },
    });
    assert.equal(version.status, 200);
    const publishedVersionIdBefore = version.data.publishedVersionId;
    assert.ok(publishedVersionIdBefore);

    const UPDATED_DESCRIPTION =
      'Description 1.1.0 : une nouvelle salle, des journaux inédits et un final étendu.';
    const stagedEdit = await api(`/api/studio/projects/${projectId}`, {
      method: 'PUT',
      token: leadToken,
      body: { description: UPDATED_DESCRIPTION },
    });
    assert.equal(stagedEdit.status, 200);

    const submit = await api(`/api/studio/projects/${projectId}/submit`, {
      token: leadToken,
      body: { note: 'Mise à jour 1.1.0.' },
    });
    assert.equal(submit.status, 200);

    const duringReview = await api('/api/public/games/signal-perdu');
    assert.equal(duringReview.status, 200);
    assert.equal(duringReview.data.currentVersion, '1.0.0');
    assert.notEqual(duringReview.data.description, UPDATED_DESCRIPTION);

    const pmQueue = await api('/api/admin/publication-queue', { token: pmToken });
    assert.equal(pmQueue.status, 200, 'Le Gestionnaire de publication peut consulter la file.');
    const pmDecision = await api(`/api/admin/publications/${projectId}/approve`, {
      token: pmToken,
      body: {},
    });
    assert.equal(pmDecision.status, 403, 'Seul le Super Admin peut décider.');

    const approve = await api(`/api/admin/publications/${projectId}/approve`, {
      token: superToken,
      body: {},
    });
    assert.equal(approve.status, 200);

    const duringApproval = await api('/api/public/games/signal-perdu');
    assert.equal(duringApproval.data.currentVersion, '1.0.0');
    assert.equal(duringApproval.data.versions.length, 1, 'Une version approuvée ne doit pas être publique avant publication.');
    assert.equal(duringApproval.data.versions[0].id, publishedVersionIdBefore);

    const publish = await api(`/api/admin/publications/${projectId}/publish`, {
      token: superToken,
      body: {},
    });
    assert.equal(publish.status, 200);

    const after = await api('/api/public/games/signal-perdu');
    assert.equal(after.data.currentVersion, '1.1.0');
    assert.equal(after.data.description, UPDATED_DESCRIPTION);
  });

  await t.test('le Gestionnaire de publication ne peut pas écrire dans un studio étranger', async () => {
    const projects = await api<Array<{ id: string }>>('/api/studio/projects', { token: pmToken });
    assert.equal(projects.status, 200);
    assert.equal(
      projects.data.some((project) => project.id === projectId),
      false,
      'La liste « Mon studio » ne doit pas exposer les projets des autres studios.',
    );

    const editStudio = await api(`/api/studios/${studioId}`, {
      method: 'PUT',
      token: pmToken,
      body: { description: 'Modification non autorisée.' },
    });
    assert.equal(editStudio.status, 403);

    const newVersion = await api(`/api/studio/projects/${projectId}/versions`, {
      token: pmToken,
      body: { versionNumber: '9.9.9', changelog: 'Injection.' },
    });
    assert.equal(newVersion.status, 403);

    const draft = await api<{ id: string; status: string }>(`/api/studios/${studioId}/projects`, {
      token: leadToken,
      body: { title: 'Brouillon privé', shortDescription: 'Ne doit pas fuiter vers la revue.' },
    });
    assert.equal(draft.status, 200);
    assert.equal(draft.data.status, 'Draft');

    const adminProjects = await api<Array<{ id: string; status: string }>>('/api/admin/projects', {
      token: pmToken,
    });
    assert.equal(adminProjects.status, 200);
    assert.equal(
      adminProjects.data.some((project) => project.id === draft.data.id),
      false,
      'La revue ne doit pas exposer les brouillons privés.',
    );

    const pmDraft = await api(`/api/studio/projects/${draft.data.id}`, { token: pmToken });
    assert.equal(pmDraft.status, 403);

    const adminDraft = await api(`/api/studio/projects/${draft.data.id}`, { token: adminToken });
    assert.equal(
      adminDraft.status,
      403,
      'La permission studios.manage ne doit pas ouvrir les brouillons d’un studio.',
    );

    const draftProject = await api<{
      versions: Array<{ id: string; status: string; versionNumber: string }>;
    }>(`/api/studio/projects/${projectId}/versions`, {
      token: leadToken,
      body: { versionNumber: '9.9.10', changelog: 'Brouillon non soumis.' },
    });
    assert.equal(draftProject.status, 200);
    const draftVersion = draftProject.data.versions.find(
      (version) => version.versionNumber === '9.9.10',
    );
    assert.ok(draftVersion);
    assert.equal(draftVersion.status, 'Draft');
    const reviewProjects = await api<Array<{ id: string; versions: Array<{ id: string }> }>>(
      '/api/admin/projects',
      { token: pmToken },
    );
    const reviewed = reviewProjects.data.find((project) => project.id === projectId);
    assert.ok(reviewed);
    assert.equal(
      reviewed.versions.some((version) => version.id === draftVersion.id),
      false,
      'Un réviseur ne doit pas voir les métadonnées d’une version en brouillon.',
    );

    const pmDetail = await api<{ versions: Array<{ id: string }> }>(
      `/api/studio/projects/${projectId}`,
      { token: pmToken },
    );
    assert.equal(pmDetail.status, 200);
    assert.equal(
      pmDetail.data.versions.some((version) => version.id === draftVersion.id),
      false,
      'La fiche studio consultée par un réviseur ne doit pas exposer le brouillon.',
    );
  });

  await t.test('le tableau de bord et les signalements utilisent les données réelles', async () => {
    const dashboard = await api<{
      totalUsers: number;
      totalGames: number;
      totalLaunches: number;
      activitySeries: unknown[];
    }>('/api/admin/dashboard', { token: superToken });
    assert.equal(dashboard.status, 200);
    assert.ok(dashboard.data.totalUsers >= 5);
    assert.ok(dashboard.data.totalGames >= 1);
    assert.equal(dashboard.data.totalLaunches, 0, 'Aucune statistique de lancement inventée.');
    assert.equal(dashboard.data.activitySeries.length, 14);
    assert.ok(
      dashboard.data.activitySeries.every(
        (point) => (point as { launches: number; downloads: number }).launches === 0,
      ),
      'La série doit rester vide sans session réelle.',
    );

    const created = await api<{ id: string }>('/api/reports/studio', {
      token: leadToken,
      body: {
        targetType: 'project',
        targetId: projectId,
        reason: 'Contenu de test à vérifier',
        details: 'Signalement créé par le test d’intégration.',
      },
    });
    assert.equal(created.status, 200);

    const list = await api<Array<{ id: string; status: string }>>('/api/admin/reports', {
      token: superToken,
    });
    assert.equal(list.status, 200);
    assert.ok(list.data.some((report) => report.id === created.data.id));

    const resolved = await api<{ status: string }>(`/api/admin/reports/${created.data.id}/resolve`, {
      method: 'PUT',
      token: superToken,
      body: { status: 'Resolved', resolutionNotes: 'Traité par le test.' },
    });
    assert.equal(resolved.status, 200);
    assert.equal(resolved.data.status, 'Resolved');
  });

  await t.test('un jeu de studio publié entre dans le catalogue réel', async () => {
    const catalog = listPublishedStudioGames();
    const published = catalog.find((game) => game.id === projectId);
    assert.ok(published, 'Le jeu publié doit apparaître dans le catalogue public réel.');
    assert.equal(published.status, 'Published');
  });

  await t.test('cloisonnement des accès API et journal d’audit', async () => {
    const unauthorized = await api('/api/admin/users');
    assert.equal(unauthorized.status, 401);

    const leadOnAdmin = await api('/api/admin/users', { token: leadToken });
    assert.equal(leadOnAdmin.status, 403);

    const otherProject = await api(`/api/studio/projects/${projectId}`, {
      token: adminToken,
    });
    assert.ok([200, 403].includes(otherProject.status));

    const audit = await api('/api/admin/audit-logs', { token: superToken });
    assert.equal(audit.status, 200);
    const actions = (audit.data as Array<{ action: string }>).map((entry) => entry.action);
    assert.ok(actions.includes('superadmin.bootstrap.completed'));
    assert.ok(actions.includes('publication.published'));

    const selfRole = await api(`/api/admin/users/${leadId}/roles`, {
      method: 'PUT',
      token: adminToken,
      body: { roles: ['Administrator'] },
    });
    assert.equal(selfRole.status, 403);

    const disableReserved = await api(`/api/admin/users/${outsiderId}/status`, {
      method: 'PUT',
      token: superToken,
      body: { isActive: false },
    });
    assert.equal(disableReserved.status, 200);

    const disabledLogin = await api('/api/auth/login', {
      body: { identifier: 'outsider', password: MEMBER_PASSWORD },
    });
    assert.equal(disabledLogin.status, 403);
  });
});

test.after(() => {
  server.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});
