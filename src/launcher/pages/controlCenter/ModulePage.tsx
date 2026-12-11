import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, HardDrive, Server } from 'lucide-react';
import { CONTROL_MODULES, MODULE_DATA_PREVIEWS } from '@/launcher/controlCenter/model';
import { SERVER_FEATURE_PAGES } from '@/launcher/controlCenter/featurePages';
import { useLauncherStore } from '@/launcher/store';
import { useAccountPreferences } from '@/launcher/accountPreferences';
import {
  buildLocalModuleTable,
  computeLocalAchievements,
  computeLocalProgress,
} from '@/launcher/localProgress';
import { AchievementsGrid, ProgressionCard } from '@/launcher/pages/progress';
import { ProfileBadgeGrid } from '@/launcher/profileBadges';
import {
  ControlPageHeader,
  InfoLine,
  Panel,
  PendingAction,
  PreviewBadge,
  ReadOnlyField,
  SecurityLine,
  ServerPendingNotice,
  StatusPill,
} from './components';

function BackToModules() {
  return (
    <Link
      to="/control-center/modules"
      className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink-primary"
    >
      <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
      Retour aux modules
    </Link>
  );
}

function LocalTable({
  columns,
  rows,
  emptyLabel,
}: {
  columns: string[];
  rows: string[][];
  emptyLabel: string;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-white/10">
      <table className="w-full min-w-[560px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-white/10 bg-black/20">
            {columns.map((column) => (
              <th
                key={column}
                className="px-3 py-2.5 text-[10px] font-semibold uppercase tracking-widest text-ink-muted"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                className="px-3 py-8 text-center text-[11px] text-ink-muted"
              >
                {emptyLabel}
              </td>
            </tr>
          ) : (
            rows.map((row, index) => (
              <tr key={`${row[0]}-${index}`} className="border-b border-white/5 last:border-0">
                {row.map((cell, cellIndex) => (
                  <td
                    key={`${cell}-${cellIndex}`}
                    className={
                      cellIndex === 0
                        ? 'px-3 py-2.5 font-medium text-ink-primary'
                        : 'px-3 py-2.5 text-ink-secondary'
                    }
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function ControlCenterModulePage() {
  const { moduleId } = useParams();
  const module = CONTROL_MODULES.find((item) => item.id === moduleId);
  const games = useLauncherStore((state) => state.games);
  const profile = useLauncherStore((state) => state.profile);
  const settings = useLauncherStore((state) => state.settings);
  const preferences = useAccountPreferences(profile?.pseudo);

  if (!module) {
    return (
      <div className="space-y-5">
        <BackToModules />
        <ControlPageHeader
          title="Module introuvable"
          description="Ce module n’existe pas dans le registre local."
          aside={<PreviewBadge />}
        />
      </div>
    );
  }

  const preview = MODULE_DATA_PREVIEWS[module.id];
  const feature = SERVER_FEATURE_PAGES.find((item) => item.id === module.id);
  const isLocal = module.availability === 'local';
  const localTable = isLocal
    ? buildLocalModuleTable(module.id, { games, profile, settings, preferences })
    : null;
  const progress = computeLocalProgress(games);
  const achievements = computeLocalAchievements(games, profile);

  return (
    <div className="space-y-5">
      <BackToModules />

      <ControlPageHeader
        title={module.name}
        description={module.description}
        aside={
          <>
            <StatusPill tone={isLocal ? 'local' : 'pending'}>
              {isLocal ? 'Module actif · local' : 'Module actif · serveur'}
            </StatusPill>
            <PreviewBadge />
          </>
        }
      />

      {isLocal ? (
        <>
          <Panel
            title="Page locale"
            description="Ce module utilise uniquement les données réelles de cet appareil. Aucun serveur n’est nécessaire."
            actions={<StatusPill tone="local">Données locales</StatusPill>}
          >
            <div className="flex flex-wrap items-center gap-3">
              {module.localRoute ? (
                <Link
                  to={module.localRoute}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
                >
                  Ouvrir {module.localRoute}
                  <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                </Link>
              ) : null}
              <p className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                <HardDrive className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                {module.localRoute
                  ? 'La page complète est accessible dans le launcher.'
                  : 'Les données réelles sont affichées ci-dessous.'}
              </p>
            </div>
          </Panel>

          {module.id === 'xp-levels' ? (
            <Panel
              title="Progression XP"
              description="Niveau et titre calculés avec le temps de jeu et les jeux de cet appareil."
              actions={<StatusPill tone="local">Réel · local</StatusPill>}
            >
              <ProgressionCard progress={progress} />
            </Panel>
          ) : null}

          {module.id === 'achievements' ? (
            <Panel
              title="Succès locaux"
              description="Chaque succès dépend d’un fait vérifiable sur cet appareil."
              actions={<StatusPill tone="local">Réel · local</StatusPill>}
            >
              <AchievementsGrid achievements={achievements} />
            </Panel>
          ) : null}

          {module.id === 'profile' ? (
            <ProfileBadgeGrid
              games={games}
              profile={profile}
              title="Badges du profil"
              description="Les badges évoluent avec les statistiques réelles enregistrées sur cet appareil."
            />
          ) : null}

          {localTable ? (
            <Panel
              title={localTable.title}
              description={localTable.description}
              actions={<StatusPill tone="local">Réel · local</StatusPill>}
            >
              <LocalTable
                columns={localTable.columns}
                rows={localTable.rows}
                emptyLabel={localTable.emptyLabel}
              />
            </Panel>
          ) : null}
        </>
      ) : (
        <>
          <ServerPendingNotice title="Serveur central non connecté">
            Cette page est accessible, mais ses données viennent du serveur central. Le serveur n’existe pas
            encore : les données ne peuvent pas être récupérées. Le tableau reste vide et aucune valeur n’est
            inventée.
          </ServerPendingNotice>

          {preview ? (
            <Panel
              title={preview.tableTitle}
              description={preview.description}
              actions={<StatusPill tone="pending">Données indisponibles</StatusPill>}
            >
              <div className="overflow-x-auto rounded-xl border border-white/10">
                <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 bg-black/20">
                      {preview.columns.map((column) => (
                        <th
                          key={column}
                          className="px-3 py-2.5 text-[10px] font-semibold uppercase tracking-widest text-ink-muted"
                        >
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td colSpan={preview.columns.length} className="px-3 py-10 text-center">
                        <Server
                          className="mx-auto h-5 w-5 text-ink-muted"
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                        <p className="mt-2 text-sm font-medium text-ink-primary">
                          Impossible de récupérer les données
                        </p>
                        <p className="mx-auto mt-1 max-w-md text-[11px] leading-relaxed text-ink-muted">
                          Le serveur central n’est pas connecté. Ce tableau restera vide tant que le serveur
                          n’existera pas.
                        </p>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </Panel>
          ) : null}

          {feature ? (
            <Panel
              title="Contrat détaillé"
              description="La page prévue décrit les champs, les actions et les règles de sécurité du module."
            >
              <Link
                to={feature.path}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.09]"
              >
                Ouvrir {feature.title}
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              </Link>
            </Panel>
          ) : null}
        </>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Informations du module" description="Définition réelle enregistrée sur cet appareil.">
          <dl className="grid gap-2 sm:grid-cols-2">
            <ReadOnlyField label="Identifiant" value={module.id} />
            <ReadOnlyField label="Version" value={module.version} />
            <ReadOnlyField
              label="Source"
              value={isLocal ? 'Locale' : 'Serveur central'}
              hint={isLocal ? 'Données de cet appareil.' : 'Serveur non connecté.'}
            />
            <ReadOnlyField
              label="Permission prévue"
              value={module.permissions.length > 0 ? module.permissions.join(', ') : 'Aucune'}
            />
          </dl>
          {profile ? (
            <p className="mt-3 text-[11px] text-ink-muted">
              Consulté avec le compte local <strong className="text-ink-secondary">{profile.displayName}</strong>.
            </p>
          ) : null}
        </Panel>

        <Panel
          title={isLocal ? 'Données de cet appareil' : 'Limites de cet aperçu'}
          actions={
            <StatusPill tone={isLocal ? 'local' : 'pending'}>
              {isLocal ? 'Local' : 'Serveur non connecté'}
            </StatusPill>
          }
        >
          <ul className="space-y-2 text-xs text-ink-secondary">
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-300" aria-hidden="true" />
              {isLocal
                ? 'Les valeurs sont calculées avec les jeux, le profil et les réglages de cet appareil.'
                : 'Le module n’est pas exécuté et aucun code n’est chargé.'}
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-300" aria-hidden="true" />
              {isLocal
                ? 'Aucune donnée n’est envoyée à un serveur.'
                : 'Les actions qui dépendent du serveur restent désactivées.'}
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-300" aria-hidden="true" />
              {isLocal
                ? 'Les champs réservés au serveur restent indisponibles et ne sont pas inventés.'
                : 'Aucune ligne de données n’est inventée pour remplir le tableau.'}
            </li>
          </ul>
          {!isLocal ? (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <PendingAction label="Configurer le module" />
              <PendingAction label="Gérer les rôles" />
            </div>
          ) : null}
          <div className="mt-3 space-y-2">
            <InfoLine>
              {isLocal
                ? 'Ce module fonctionne hors ligne avec les données réelles de cet appareil.'
                : 'Un module actif ouvre une page. Cette page ne prouve pas que les données serveur existent.'}
            </InfoLine>
            <SecurityLine>
              Les permissions et les portées seront vérifiées côté serveur avant toute action réelle.
            </SecurityLine>
          </div>
        </Panel>
      </div>
    </div>
  );
}
