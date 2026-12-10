import { Link } from 'react-router-dom';
import { Check, Minus, Server, Settings, ShieldCheck } from 'lucide-react';
import {
  PLANNED_PERMISSIONS,
  PLANNED_ROLES,
  PLANNED_SERVER_SETTINGS,
  SERVER_PENDING_SHORT,
} from '@/launcher/controlCenter/model';
import {
  ControlPageHeader,
  InfoLine,
  Panel,
  PreviewBadge,
  SecurityLine,
  ServerOnlyBadge,
  ServerPendingNotice,
  StatusPill,
} from './components';

const REMOVED_CONTROLS = [
  {
    title: 'Faux accès aux sections d’administration',
    description:
      'Aucun bouton ne prétend donner un rôle administrateur. L’accès protégé sera décidé par une permission vérifiée côté serveur.',
  },
  {
    title: 'Taille d’archive et modération obligatoire',
    description:
      'Ces réglages de l’ancienne plateforme ne sont pas réintroduits comme contrôles décoratifs. Ils n’auront d’effet que lorsque le serveur les appliquera réellement.',
  },
  {
    title: 'Création rapide d’une fiche de jeu',
    description:
      'Aucune route raccourcie ne fabrique un jeu. La publication passera par le workflow du Studio et une revue réelle.',
  },
  {
    title: 'Sessions d’usurpation',
    description:
      'L’inspection des comptes ne crée jamais de session au nom d’un utilisateur et n’exécute aucune action à sa place.',
  },
];

export function ControlCenterSystemPage() {
  return (
    <div className="space-y-5">
      <ControlPageHeader
        title="Rôles & système"
        description="Matrice prévue des rôles et réglages de plateforme. Aucune de ces règles n’est encore appliquée : le serveur central et ses gardes d’autorisation restent à mettre en service."
        aside={<PreviewBadge>Non appliqué</PreviewBadge>}
      />

      <ServerPendingNotice>
        Les permissions, la maintenance et la fermeture des inscriptions seront vérifiées dans des gardes
        exécutées avant les routes concernées. Aucune garde locale ne remplace cette protection.
      </ServerPendingNotice>

      <Panel
        title="Matrice des rôles"
        description="Lecture seule. Les modifications de permissions d’un rôle remplaceront sa liste complète, mettront à jour les comptes concernés et seront auditées."
        actions={<StatusPill tone="pending">Contrat prévu</StatusPill>}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/12">
                <th scope="col" className="sticky left-0 bg-[var(--bg-base)] px-3 py-2.5 text-[10px] font-semibold uppercase tracking-widest text-ink-muted backdrop-blur-xl">
                  Permission
                </th>
                {PLANNED_ROLES.map((role) => (
                  <th key={role.id} scope="col" className="px-3 py-2.5 text-center align-bottom">
                    <span className="block text-[11px] font-semibold text-ink-primary">{role.name}</span>
                    <span className="mt-0.5 block text-[10px] font-normal text-ink-muted">
                      {role.permissions.length} permissions
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PLANNED_PERMISSIONS.map((permission) => (
                <tr key={permission.id} className="border-b border-white/[0.06] last:border-b-0">
                  <th scope="row" className="sticky left-0 bg-[var(--bg-base)] px-3 py-2.5 align-top font-medium text-ink-primary backdrop-blur-xl">
                    <span className="block">{permission.label}</span>
                    <span className="mt-0.5 block font-mono text-[10px] font-normal text-ink-muted">{permission.id}</span>
                  </th>
                  {PLANNED_ROLES.map((role) => {
                    const allowed = role.permissions.includes(permission.id);
                    return (
                      <td key={role.id} className="px-3 py-2.5 text-center">
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-md border ${
                            allowed
                              ? 'border-emerald-300/20 bg-emerald-300/[0.08] text-emerald-100'
                              : 'border-white/10 bg-white/[0.02] text-ink-muted'
                          }`}
                          title={allowed ? `${role.name} : autorisé (prévu)` : `${role.name} : non autorisé`}
                        >
                          {allowed ? (
                            <Check className="h-3.5 w-3.5" strokeWidth={2} aria-label="Autorisé (prévu)" />
                          ) : (
                            <Minus className="h-3.5 w-3.5" strokeWidth={2} aria-label="Non autorisé" />
                          )}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 space-y-2">
          <InfoLine>
            Le super administrateur possède toutes les permissions. Un administrateur ne peut pas modifier les
            rôles. Cette matrice est une cible, pas une protection active.
          </InfoLine>
          <SecurityLine>
            Toute modification de rôle devra remplacer la liste de permissions (pas seulement l’étendre), puis
            invalider les décisions en cache des comptes concernés.
          </SecurityLine>
        </div>
      </Panel>

      <Panel
        title="Réglages de plateforme"
        description="Ces valeurs seront persistées sur le serveur. Elles sont affichées ici avec leur état réel : non configurées."
        actions={<ServerOnlyBadge />}
      >
        <div className="space-y-2">
          {PLANNED_SERVER_SETTINGS.map((setting) => (
            <div
              key={setting.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/15 px-3.5 py-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink-primary">{setting.label}</p>
                <p className="mt-0.5 text-[11px] text-ink-muted">{setting.description}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] text-ink-secondary">
                  {setting.value}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/20 bg-amber-300/[0.07] px-2 py-0.5 text-[10px] font-medium text-amber-100">
                  <Server className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                  Requis
                </span>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4">
          <ServerPendingNotice compact>
            Aucun formulaire de sauvegarde n’est affiché : un bouton qui ne modifierait rien côté serveur serait
            trompeur. Les réglages seront activés avec les API administratives protégées.
          </ServerPendingNotice>
        </div>
      </Panel>

      <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <Panel
          title="Sécurité et audit prévus"
          description="Les points de contrôle qui devront être exécutés avant les routes, pas seulement dans la navigation."
        >
          <ul className="space-y-3">
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />
              <div>
                <p className="text-xs font-medium text-ink-primary">Permission administrative avant la route</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink-secondary">
                  Chaque handler vérifiera la permission côté serveur. Une garde enregistrée après une route qui
                  répond directement ne protégera rien.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />
              <div>
                <p className="text-xs font-medium text-ink-primary">Audit des décisions sensibles</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink-secondary">
                  Activation de module, publication de thème, changement de rôle et ajout ou retrait dans une
                  bibliothèque laisseront une trace attribuée à l’administrateur.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />
              <div>
                <p className="text-xs font-medium text-ink-primary">Maintenance et inscriptions</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink-secondary">
                  Le mode maintenance bloquera les routes de jeu sans bloquer l’administration protégée. La
                  fermeture des inscriptions refusera réellement la création de comptes.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />
              <div>
                <p className="text-xs font-medium text-ink-primary">Modules sans exécution de code</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink-secondary">
                  Un module futur reste une définition sans page. L’enregistrer ne charge ni ne lance de code
                  arbitraire ; son activation demandera une implémentation revue.
                </p>
              </div>
            </li>
          </ul>
        </Panel>

        <Panel
          title="Anciens contrôles non réintroduits"
          description="Ces comportements étaient trompeurs ou dangereux. Ils restent absents tant qu’une vraie implémentation serveur n’existe pas."
          actions={<StatusPill tone="danger">Retirés</StatusPill>}
        >
          <ul className="space-y-3">
            {REMOVED_CONTROLS.map((item) => (
              <li key={item.title} className="rounded-lg border border-white/10 bg-black/15 px-3 py-2.5">
                <p className="text-xs font-medium text-ink-primary">{item.title}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-secondary">{item.description}</p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel title="Paramètres essentiels du compte" description="Même sans personnalisation visuelle ni serveur, la sécurité du compte local reste accessible.">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-ink-secondary">
              Mot de passe, verrouillage, changement de compte et données locales sont gérés dans les réglages.
            </p>
            <p className="mt-1 text-[10px] text-ink-muted">{SERVER_PENDING_SHORT}</p>
          </div>
          <Link
            to="/settings"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.05] px-3 py-2 text-xs font-medium text-ink-primary transition-colors hover:bg-white/[0.09]"
          >
            <Settings className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            Ouvrir les réglages du compte
          </Link>
        </div>
      </Panel>
    </div>
  );
}
