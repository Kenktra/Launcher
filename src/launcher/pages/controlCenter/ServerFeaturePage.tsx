import { ScrollText, Server, ShieldCheck } from 'lucide-react';
import {
  getServerFeature,
  type ServerFeatureId,
} from '@/launcher/controlCenter/featurePages';
import {
  ControlPageHeader,
  InfoLine,
  Panel,
  PendingAction,
  PreviewBadge,
  ReadOnlyField,
  SecurityLine,
  ServerOnlyBadge,
  ServerPendingNotice,
  StatusPill,
} from './components';

export function ControlCenterServerFeaturePage({ featureId }: { featureId: ServerFeatureId }) {
  const feature = getServerFeature(featureId);

  return (
    <div className="space-y-5">
      <ControlPageHeader
        title={feature.title}
        description={feature.description}
        aside={
          <>
            <PreviewBadge>Contrat prévu</PreviewBadge>
            <StatusPill tone="pending">Serveur non connecté</StatusPill>
          </>
        }
      />

      <ServerPendingNotice>
        {feature.summary} Rien n’est simulé sur cette page : les champs serveur restent vides et les actions
        correspondantes sont désactivées jusqu’à la mise en service du serveur central.
      </ServerPendingNotice>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4">
          <Panel
            title="Contrat prévu"
            description="La permission sera vérifiée côté serveur avant la route, puis la décision sera auditée."
            actions={<ServerOnlyBadge />}
          >
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone="pending">Permission prévue</StatusPill>
              <code className="rounded-md border border-white/10 bg-black/20 px-2 py-1 font-mono text-[11px] text-ink-secondary">
                {feature.permission}
              </code>
              <span className="text-[11px] text-ink-muted">{feature.permissionLabel}</span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-ink-secondary">{feature.summary}</p>
            <div className="mt-3">
              <InfoLine>
                Le serveur central n’existe pas encore. Cette page décrit le contrat attendu ; elle ne donne
                aucune permission effective et n’exécute aucune action.
              </InfoLine>
            </div>
          </Panel>

          <Panel
            title="Champs serveur"
            description="Ces valeurs proviendront uniquement de la base centrale. Elles restent indisponibles."
            actions={<ServerOnlyBadge />}
          >
            <dl className="grid gap-2 sm:grid-cols-2">
              {feature.fields.map((field) => (
                <ReadOnlyField
                  key={field.label}
                  label={field.label}
                  value={<span className="text-ink-muted">—</span>}
                  hint={field.detail}
                />
              ))}
            </dl>
            <p className="mt-3 text-[10px] leading-relaxed text-ink-muted">
              Aucun compteur, aucune date et aucune session de démonstration ne sont affichés pour cette
              fonction.
            </p>
          </Panel>

          <Panel
            title="Actions prévues"
            description="Ces commandes resteront désactivées tant que le serveur central ne les applique pas réellement."
          >
            <div className="grid gap-2 sm:grid-cols-2">
              {feature.actions.map((action) => (
                <div
                  key={action.label}
                  className="rounded-xl border border-white/10 bg-black/15 p-3"
                >
                  <PendingAction label={action.label} hint="" />
                  <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">{action.detail}</p>
                </div>
              ))}
            </div>
            <div className="mt-3">
              <SecurityLine>
                Aucun bouton de cette page ne modifie la base, ne crée de session et ne remplace une
                vérification de permission côté serveur.
              </SecurityLine>
            </div>
          </Panel>

          <Panel
            title="Règles de sécurité"
            description="Points de contrôle qui devront être exécutés côté serveur, avant les routes concernées."
          >
            <ul className="space-y-3">
              {feature.safeguards.map((safeguard) => (
                <li key={safeguard.title} className="flex items-start gap-2.5">
                  <ShieldCheck
                    className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-medium text-ink-primary">{safeguard.title}</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-ink-secondary">
                      {safeguard.description}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <div className="min-w-0 space-y-4">
          <Panel
            title="Journal d’audit prévu"
            description="Les décisions sensibles de cette section devront laisser une trace vérifiable."
            actions={<ScrollText className="h-4 w-4 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />}
          >
            <ul className="space-y-2.5">
              {feature.audit.map((item) => (
                <li key={item} className="flex items-start gap-2 text-xs leading-relaxed text-ink-secondary">
                  <span
                    className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-300/80"
                    aria-hidden="true"
                  />
                  {item}
                </li>
              ))}
            </ul>
            <div className="mt-3">
              <InfoLine>
                Le journal sera en lecture seule et conservé selon la durée configurée sur le serveur.
              </InfoLine>
            </div>
          </Panel>

          <Panel title="État de la source" className="bg-transparent">
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300/20 bg-amber-300/[0.055] px-3.5 py-3">
              <Server className="mt-0.5 h-4 w-4 shrink-0 text-amber-200" strokeWidth={1.8} aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold text-amber-50">Serveur central requis</p>
                <p className="mt-1 text-[11px] leading-relaxed text-amber-100/75">
                  Cette section sera activée par la mise à jour qui ajoutera le serveur central. D’ici là,
                  aucune donnée n’est inventée et aucune action n’est envoyée.
                </p>
              </div>
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-ink-muted">
              Le launcher natif reste utilisable hors ligne : la bibliothèque, les paramètres du compte et
              les thèmes personnels continuent de fonctionner localement.
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
