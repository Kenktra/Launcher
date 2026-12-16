import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  Gamepad2,
  Heart,
  Lock,
  Palette,
  Server,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useLauncherStore } from '@/launcher/store';
import { isLocalSuperAdmin } from '@/launcher/localAdmin';
import { useAccountPreferences } from '@/launcher/accountPreferences';
import { BadgesSummaryCard } from '@/launcher/community/BadgesSummary';
import { useCustomizerStore } from '@/launcher/customizer/store';
import { resolveEffectiveTheme } from '@/launcher/controlCenter/effectiveTheme';
import {
  ControlPageHeader,
  EmptyState,
  InfoLine,
  LocalPreviewNotice,
  MetricCard,
  Panel,
  PendingAction,
  ReadOnlyField,
  SecurityLine,
  ServerOnlyBadge,
  ServerPendingNotice,
  StatusPill,
} from './components';

const SERVER_ACCOUNT_FIELDS = [
  'Sessions',
  'Dernière connexion',
  'Statistiques',
  'Collections',
  'Téléchargements',
  'Badges',
  'Studios',
  'Projets',
  'Journal d’audit',
] as const;

function formatAccountDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date inconnue';
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function PreferenceValue({ active, label }: { active: boolean; label: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/15 px-3 py-2.5">
      <dt className="text-xs text-ink-secondary">{label}</dt>
      <dd>
        <StatusPill tone={active ? 'local' : 'neutral'}>{active ? 'Activé' : 'Désactivé'}</StatusPill>
      </dd>
    </div>
  );
}

export function ControlCenterAccountsPage() {
  const accounts = useLauncherStore((state) => state.accounts);
  const profile = useLauncherStore((state) => state.profile);
  const games = useLauncherStore((state) => state.games);
  const [selectedPseudo, setSelectedPseudo] = useState<string | null>(null);

  const availableAccounts = accounts.length > 0 ? accounts : profile ? [profile] : [];
  const selected =
    availableAccounts.find((account) => account.pseudo === selectedPseudo) ??
    availableAccounts.find((account) => account.pseudo === profile?.pseudo) ??
    availableAccounts[0] ??
    null;

  // La clé correspond à celle utilisée par VisualEditor pour le thème par compte.
  const accountTheme = useCustomizerStore((state) =>
    selected ? state.accounts[selected.pseudo.toLowerCase()] : undefined,
  );
  const preferences = useAccountPreferences(selected?.pseudo ?? null);

  const effectiveTheme = resolveEffectiveTheme(accountTheme);
  const customTheme = effectiveTheme.customTheme;
  const baseTheme = effectiveTheme.baseTheme;
  const themeAccent = effectiveTheme.accent;
  const themeCanvas = effectiveTheme.canvas;
  const themeBorder = effectiveTheme.border;
  const themeRadius = effectiveTheme.radius;
  const effectiveThemeName = effectiveTheme.name;
  const themeSource = effectiveTheme.source;

  const favorites = games.filter((game) => game.favorite).length;
  const initial = selected?.displayName.slice(0, 1).toUpperCase() ?? '?';

  return (
    <div className="space-y-5">
      <ControlPageHeader
        title="Comptes"
        description="Fiche d’inspection des comptes locaux et de leur interface effective. Les données de session, de catalogue et d’audit viendront du serveur central."
        aside={<StatusPill tone="pending">Serveur non connecté</StatusPill>}
      />

      <ServerPendingNotice compact>
        Cette page ne crée aucune session d’usurpation et n’exécute aucune action au nom d’un compte. Les
        champs qui dépendent du serveur restent affichés comme indisponibles, sans valeur de démonstration.
      </ServerPendingNotice>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <Panel
            title="Comptes locaux"
            description="Sélectionne un compte pour consulter sa fiche. Cette sélection sert uniquement à l’inspection ; elle ne change pas le compte connecté."
            actions={<StatusPill tone="local">{availableAccounts.length} compte(s)</StatusPill>}
          >
            {availableAccounts.length === 0 ? (
              <EmptyState
                title="Aucun compte local"
                description="Crée d’abord un compte local pour pouvoir afficher une fiche d’inspection."
              />
            ) : (
              <div className="flex flex-wrap gap-2">
                {availableAccounts.map((account) => {
                  const isSelected = selected?.pseudo === account.pseudo;
                  const isCurrent = profile?.pseudo === account.pseudo;
                  return (
                    <button
                      key={account.pseudo}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedPseudo(account.pseudo)}
                      className={`flex min-w-48 flex-1 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors sm:flex-none ${
                        isSelected
                          ? 'border-white/20 bg-white/[0.09]'
                          : 'border-white/10 bg-white/[0.025] hover:bg-white/[0.055]'
                      }`}
                    >
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.08] text-xs font-semibold text-ink-primary">
                        {account.displayName.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-medium text-ink-primary">
                          {account.displayName}
                        </span>
                        <span className="block truncate text-[10px] text-ink-muted">
                          @{account.pseudo}
                        </span>
                      </span>
                      {isCurrent ? (
                        <span className="ml-auto shrink-0">
                          <StatusPill tone="local">Connecté</StatusPill>
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}
            <p className="mt-3 text-[10px] leading-relaxed text-ink-muted">
              « Connecté » désigne le compte actuellement ouvert. Aucun changement de compte n’est déclenché
              depuis cette fiche.
            </p>
          </Panel>

          {selected ? (
            <>
              <Panel title="Identité et accès local" description="Données réellement enregistrées sur cet appareil.">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.07] text-xl font-semibold text-ink-primary">
                    {initial}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold text-ink-primary">{selected.displayName}</p>
                    <p className="truncate text-xs text-ink-muted">@{selected.pseudo}</p>
                  </div>
                  <div className="ml-auto flex flex-wrap gap-1.5">
                    <StatusPill tone={isLocalSuperAdmin(selected) ? 'local' : 'neutral'}>
                      {isLocalSuperAdmin(selected) ? 'Super administrateur local' : 'Compte local'}
                    </StatusPill>
                    {profile?.pseudo === selected.pseudo ? <StatusPill tone="local">Connecté</StatusPill> : null}
                  </div>
                </div>

                <dl className="mt-4 grid gap-2 sm:grid-cols-2">
                  <ReadOnlyField label="Pseudo" value={selected.pseudo} />
                  <ReadOnlyField label="Nom affiché" value={selected.displayName} />
                  <ReadOnlyField
                    label="Créé le"
                    value={formatAccountDate(selected.createdAt)}
                    hint="Date enregistrée dans le stockage local."
                  />
                  <ReadOnlyField
                    label="Rôle local"
                    value={isLocalSuperAdmin(selected) ? 'Super administrateur local' : 'Compte local'}
                    hint={
                      isLocalSuperAdmin(selected)
                        ? 'Rôle enregistré sur cet appareil. Aucune permission serveur.'
                        : 'Il ne s’agit pas d’un rôle serveur.'
                    }
                  />
                </dl>
              </Panel>

              {profile && selected.pseudo.toLowerCase() === profile.pseudo.toLowerCase() ? (
                <BadgesSummaryCard
                  title={`Badges de ${selected.displayName}`}
                  description="Badges réels du profil communautaire du compte connecté, attribués selon tes statistiques et tes distinctions."
                  limit={4}
                />
              ) : (
                <section className="rounded-2xl border border-white/10 bg-black/15 p-4">
                  <h2 className="text-sm font-semibold text-ink-primary">
                    Badges de {selected.displayName}
                  </h2>
                  <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                    Les badges communautaires de ce compte sont visibles sur son profil public,
                    selon ses réglages de confidentialité. Cette page d’inspection ne change pas
                    de compte connecté.
                  </p>
                  <Link
                    to="/community"
                    className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-accent underline decoration-accent/40 underline-offset-4"
                  >
                    Rechercher ce profil dans la communauté
                    <ArrowRight className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                  </Link>
                </section>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                <Panel
                  title="Thème effectif"
                  description="Choix local enregistré pour ce compte."
                  actions={<StatusPill tone={customTheme ? 'local' : 'neutral'}>{themeSource}</StatusPill>}
                >
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06]">
                      <Palette className="h-5 w-5" style={{ color: themeAccent }} strokeWidth={1.8} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink-primary">{effectiveThemeName}</p>
                      <p className="text-[11px] text-ink-muted">{baseTheme.subtitle}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex gap-1.5" aria-label="Couleurs principales du thème">
                    {[themeAccent, baseTheme.accentSecondary, themeCanvas].map((color) => (
                      <span
                        key={color}
                        className="h-7 w-7 rounded-lg border border-white/20"
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                  <p className="mt-3 text-[11px] leading-relaxed text-ink-muted">
                    Le thème obligatoire ou attribué à un rôle sera appliqué par le serveur et pourra remplacer
                    ce choix local.
                  </p>
                </Panel>

                <Panel
                  title="Préférences locales"
                  description="Enregistrées pour ce compte sur cet appareil."
                  actions={
                    profile?.pseudo === selected.pseudo ? (
                      <Link
                        to="/control-center/preferences"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-secondary hover:text-ink-primary"
                      >
                        Modifier
                        <ArrowRight className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                      </Link>
                    ) : (
                      <StatusPill tone="neutral">Lecture seule</StatusPill>
                    )
                  }
                >
                  <dl className="space-y-2">
                    <PreferenceValue active={preferences.compactNavigation} label="Navigation compacte" />
                    <PreferenceValue active={preferences.reducedMotion} label="Réduction des animations" />
                    <PreferenceValue active={preferences.notifications.inApp} label="Notifications dans l’application" />
                  </dl>
                  {profile?.pseudo !== selected.pseudo ? (
                    <div className="mt-3">
                      <InfoLine>
                        Les préférences d’un autre compte ne peuvent pas être modifiées depuis cette fiche.
                        Ouvre ce compte pour les changer.
                      </InfoLine>
                    </div>
                  ) : null}
                </Panel>
              </div>

              <Panel
                title="Données de jeu disponibles"
                description="La bibliothèque et les favoris sont actuellement partagés au niveau de l’appareil, pas isolés par compte."
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <MetricCard
                    label="Jeux sur l’appareil"
                    value={games.length}
                    detail="Partagé par tous les comptes locaux"
                    source="local"
                    icon={<Gamepad2 className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />}
                  />
                  <MetricCard
                    label="Favoris sur l’appareil"
                    value={favorites}
                    detail="Partagé par tous les comptes locaux"
                    source="local"
                    icon={<Heart className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />}
                  />
                </div>
                <div className="mt-3">
                  <InfoLine>
                    Ces chiffres décrivent le stockage de l’appareil et non la bibliothèque personnelle du
                    compte inspecté. Les bibliothèques par compte et les favoris par utilisateur nécessitent le
                    serveur central.
                  </InfoLine>
                </div>
              </Panel>

              <Panel
                title="Prévisualisation en lecture seule"
                description="Aperçu de l’interface effective, construit avec les couleurs réelles du thème local."
              >
                <p className="mb-3 flex items-start gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] leading-relaxed text-ink-secondary">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />
                  Prévisualisation en lecture seule — aucune session d’usurpation, aucune action exécutée.
                </p>

                <div
                  role="img"
                  aria-label={`Prévisualisation en lecture seule de l’interface de ${selected.displayName}, thème ${effectiveThemeName}.`}
                  className="overflow-hidden rounded-xl border"
                  style={{
                    backgroundColor: themeCanvas,
                    borderColor: themeBorder,
                    color: baseTheme.textPrimary,
                  }}
                >
                  <div
                    className="flex items-center gap-2 border-b px-3 py-2"
                    style={{ backgroundColor: baseTheme.base, borderColor: themeBorder }}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: themeAccent }} />
                    <span className="text-[11px] font-semibold">Game Launcher</span>
                    <span
                      className="ml-auto rounded-full px-2 py-0.5 text-[9px] font-medium"
                      style={{ backgroundColor: baseTheme.accentSoft, color: themeAccent }}
                    >
                      Aperçu
                    </span>
                  </div>

                  <div className="flex min-h-44">
                    <div
                      className="hidden w-36 shrink-0 border-r p-3 sm:block"
                      style={{ backgroundColor: baseTheme.base, borderColor: themeBorder }}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold"
                          style={{ backgroundColor: themeAccent, color: baseTheme.accentContrast }}
                        >
                          {initial}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[9px] font-semibold">{selected.displayName}</p>
                          <p className="truncate text-[8px]" style={{ color: baseTheme.textMuted }}>
                            @{selected.pseudo}
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 space-y-1">
                        {['Accueil', 'Bibliothèque', 'Réglages'].map((label, index) => (
                          <div
                            key={label}
                            className="rounded px-2 py-1.5 text-[9px]"
                            style={{
                              backgroundColor: index === 0 ? baseTheme.accentSoft : 'transparent',
                              color: index === 0 ? themeAccent : baseTheme.textSecondary,
                            }}
                          >
                            {label}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="min-w-0 flex-1 p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-semibold">Bonjour, {selected.displayName}</p>
                          <p className="text-[9px]" style={{ color: baseTheme.textSecondary }}>
                            Aperçu de l’interface locale
                          </p>
                        </div>
                        <span
                          className="h-6 w-14 rounded-md"
                          style={{ backgroundColor: themeAccent, opacity: 0.85 }}
                        />
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        {[0, 1].map((index) => (
                          <div
                            key={index}
                            className="border p-2"
                            style={{
                              backgroundColor: index === 0 ? baseTheme.elevated : baseTheme.surface,
                              borderColor: themeBorder,
                              borderRadius: themeRadius,
                            }}
                          >
                            <div
                              className="h-12 rounded"
                              style={{
                                backgroundColor:
                                  index === 0 ? baseTheme.accentSoft : 'rgba(255, 255, 255, 0.06)',
                              }}
                            />
                            <div
                              className="mt-2 h-1.5 w-2/3 rounded"
                              style={{ backgroundColor: baseTheme.textSecondary, opacity: 0.7 }}
                            />
                            <div
                              className="mt-1 h-1 w-1/2 rounded"
                              style={{ backgroundColor: baseTheme.textMuted, opacity: 0.7 }}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <p className="mt-2 text-[10px] leading-relaxed text-ink-muted">
                  Cette maquette est décorative et n’est pas connectée au compte. Elle ne remplace pas une
                  session réelle et ne permet aucune interaction.
                </p>
              </Panel>
            </>
          ) : null}
        </div>

        <div className="min-w-0 space-y-4">
          <Panel
            title="Champs serveur"
            description="Valeurs indisponibles tant que le serveur central n’existe pas."
            actions={<ServerOnlyBadge />}
          >
            <dl className="space-y-2">
              {SERVER_ACCOUNT_FIELDS.map((field) => (
                <div
                  key={field}
                  className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/15 px-3 py-2"
                >
                  <dt className="text-xs text-ink-secondary">{field}</dt>
                  <dd className="text-xs font-medium text-ink-muted">—</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-[10px] leading-relaxed text-ink-muted">
              Aucune session, statistique ou activité de démonstration n’est affichée pour un compte réel.
            </p>
          </Panel>

          <Panel
            title="Rôles et permissions"
            description="Aucune permission serveur n’est accordée par cette page."
            actions={<ShieldCheck className="h-4 w-4 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />}
          >
            <dl className="space-y-2">
              <ReadOnlyField
                label="Rôle serveur"
                value={<span className="text-ink-muted">—</span>}
                hint="Sera fourni par le RBAC du serveur."
              />
              <ReadOnlyField
                label="Permissions effectives"
                value="Aucune permission serveur"
                hint="Le serveur absent ne permet pas de calculer une permission effective."
              />
              <ReadOnlyField
                label="Modules autorisés"
                value={<span className="text-ink-muted">—</span>}
                hint="Aucun module n’est chargé ou exécuté localement."
              />
            </dl>
            <div className="mt-3">
              <SecurityLine>
                Cette fiche ne simule pas un accès administrateur et ne donne aucun droit supplémentaire.
              </SecurityLine>
            </div>
          </Panel>

          <Panel
            title="Bibliothèque administrative"
            description="L’ajout ou le retrait d’un jeu publié nécessitera le catalogue central et une entrée d’audit."
          >
            <div className="flex flex-wrap gap-2">
              <PendingAction label="Ajouter un jeu publié" />
              <PendingAction label="Retirer un jeu publié" />
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-ink-muted">
              Aucun jeu local n’est présenté comme publié et aucun faux jeu n’est créé. Le retrait prévu devra
              préserver les statistiques et les données de jeu existantes.
            </p>
          </Panel>

          <Panel
            title="Accès au compte"
            description="Les paramètres essentiels restent accessibles séparément."
          >
            <Link
              to="/settings"
              className="flex items-center gap-2.5 rounded-xl border border-white/12 bg-white/[0.04] px-3 py-3 text-sm font-medium text-ink-primary transition-colors hover:bg-white/[0.07]"
            >
              <Settings className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
              <span className="min-w-0 flex-1">Mot de passe, verrouillage et sécurité</span>
              <ArrowRight className="h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />
            </Link>
            <p className="mt-2 text-[10px] leading-relaxed text-ink-muted">
              Le centre de contrôle ne duplique pas ces contrôles et ne crée aucune session d’usurpation.
            </p>
          </Panel>

          <Panel title="Rappel des limites" className="bg-transparent">
            <div className="space-y-3">
              <InfoLine>
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                  {availableAccounts.length} compte(s) local(aux)
                </span>{' '}
                sur cet appareil ; chaque compte a ses préférences locales.
              </InfoLine>
              <InfoLine>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                  Dernière connexion
                </span>{' '}
                et sessions ne sont pas suivies par le launcher natif actuel.
              </InfoLine>
              <InfoLine>
                <span className="inline-flex items-center gap-1">
                  <Server className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                  Serveur central
                </span>{' '}
                requis pour les statistiques, collections, téléchargements, badges, studios et projets.
              </InfoLine>
            </div>
          </Panel>

          <LocalPreviewNotice>
            Seuls le profil, la date de création, les préférences, le thème local et les compteurs de
            l’appareil sont réels sur cette fiche. Tout le reste est explicitement marqué comme indisponible.
          </LocalPreviewNotice>
        </div>
      </div>
    </div>
  );
}
