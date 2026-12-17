import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Pencil,
  Plus,
  Save,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ModalDialog';
import { PageHeader } from '@/launcher/components';
import { useToastStore } from '@/stores/toastStore';
import { useWidgetStore } from '@/launcher/widgets/store';
import { shortcutApp, builtinWidget } from '@/launcher/widgets/catalog';
import { PROFILE_ICONS } from '@/launcher/profiles/ModePill';
import { useProfileStore } from '@/launcher/profiles/store';
import {
  PROFILE_NAME_MAX,
  profileModeLabel,
  profileShopPayload,
  type UsageProfile,
} from '@/launcher/profiles/types';
import { ShopPublishDialog } from '@/launcher/shop/ShopPublishDialog';

const VIEW_LABELS: Record<string, string> = {
  covers: 'Pochettes',
  cards: 'Cartes',
  list: 'Liste',
};

const CARD_SIZE_LABELS: Record<string, string> = {
  sm: 'Petites',
  md: 'Moyennes',
  lg: 'Grandes',
};

const DENSITY_LABELS: Record<string, string> = {
  compact: 'Compacte',
  comfortable: 'Confortable',
  spacious: 'Spacieuse',
};

function widgetLabel(type: string, community: { id: string; name: string }[]): string {
  if (type.startsWith('community:')) {
    const id = type.slice('community:'.length);
    return community.find((entry) => entry.id === id)?.name ?? 'Widget communautaire';
  }
  return builtinWidget(type)?.name ?? type;
}

export function ProfilesPage() {
  const profiles = useProfileStore((state) => state.profiles);
  const activeProfileId = useProfileStore((state) => state.activeProfileId);
  const applyProfile = useProfileStore((state) => state.applyProfile);
  const createProfile = useProfileStore((state) => state.createProfile);
  const duplicateProfile = useProfileStore((state) => state.duplicateProfile);
  const renameProfile = useProfileStore((state) => state.renameProfile);
  const deleteProfile = useProfileStore((state) => state.deleteProfile);
  const captureIntoProfile = useProfileStore((state) => state.captureIntoProfile);
  const exportProfile = useProfileStore((state) => state.exportProfile);
  const community = useWidgetStore((state) => state.community);
  const pushToast = useToastStore((state) => state.pushToast);

  const [newName, setNewName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<UsageProfile | null>(null);
  const [publishTarget, setPublishTarget] = useState<UsageProfile | null>(null);

  const active = profiles.find((profile) => profile.id === activeProfileId) ?? profiles[0];

  const handleCreate = () => {
    const result = createProfile({ name: newName, fromCurrent: true });
    if (!result.ok) {
      pushToast({ tone: 'error', title: 'Création impossible', description: result.error });
      return;
    }
    setNewName('');
    pushToast({
      tone: 'success',
      title: 'Profil créé',
      description: 'Il capture les widgets, raccourcis, notifications, fonds et réglages actuels.',
    });
  };

  const handleActivate = (profile: UsageProfile) => {
    if (applyProfile(profile.id)) {
      pushToast({
        tone: 'success',
        title: `${profileModeLabel(profile.name)} activé`,
        description: 'Réglages appliqués immédiatement, sans redémarrage.',
      });
    }
  };

  const handleDuplicate = (profile: UsageProfile) => {
    const id = duplicateProfile(profile.id);
    if (!id) {
      pushToast({ tone: 'error', title: 'Duplication impossible', description: 'Limite de profils atteinte.' });
      return;
    }
    pushToast({ tone: 'success', title: 'Profil dupliqué', description: `Copie de ${profile.name} créée.` });
  };

  const startRename = (profile: UsageProfile) => {
    setRenamingId(profile.id);
    setRenameValue(profile.name);
  };

  const submitRename = (profile: UsageProfile) => {
    if (!renameProfile(profile.id, renameValue)) {
      pushToast({
        tone: 'error',
        title: 'Renommage impossible',
        description: 'Nom vide ou déjà utilisé par un autre profil.',
      });
      return;
    }
    setRenamingId(null);
    pushToast({ tone: 'success', title: 'Profil renommé', description: renameValue.trim() });
  };

  const handleCapture = (profile: UsageProfile) => {
    if (captureIntoProfile(profile.id)) {
      pushToast({
        tone: 'success',
        title: 'Profil mis à jour',
        description: `L’état actuel du launcher est enregistré dans ${profile.name}.`,
      });
    }
  };

  const handleExport = (profile: UsageProfile) => {
    const ok = exportProfile(profile.id);
    pushToast(
      ok
        ? { tone: 'success', title: 'Profil exporté', description: 'Fichier .onyx-profile.json téléchargé.' }
        : { tone: 'info', title: 'Export indisponible', description: 'Le téléchargement de fichier n’est pas disponible ici.' },
    );
  };

  const ActiveIcon = PROFILE_ICONS[active.icon];

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Profils d’usage"
        description="Un mode par usage : widgets, raccourcis, notifications, animations, fonds, affichage et performance changent immédiatement. La pilule en haut de l’écran permet de basculer en un clic."
      />

      <section
        aria-label="Profil actif"
        className="liquid-glass-panel mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4"
      >
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10"
          style={{ backgroundColor: `${active.accent}22`, color: active.accent }}
          aria-hidden="true"
        >
          <ActiveIcon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">Profil actif</p>
          <h2 className="text-base font-semibold text-ink-primary">{profileModeLabel(active.name)}</h2>
          <p className="text-xs text-ink-secondary">{active.description || 'Profil personnalisé.'}</p>
        </div>
        {!active.builtin ? (
          <button
            type="button"
            onClick={() => handleCapture(active)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.09]"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" /> Enregistrer l’état actuel
          </button>
        ) : null}
      </section>

      <section
        aria-label="Créer un profil"
        className="liquid-glass-panel mb-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4"
      >
        <h2 className="text-sm font-semibold text-ink-primary">Créer un profil depuis ma configuration</h2>
        <p className="mt-1 text-xs text-ink-muted">
          Le nouveau profil capture immédiatement l’état réel du launcher : widgets, raccourcis mobiles,
          disposition de la bibliothèque, notifications autorisées, animations, fonds, applications
          favorites, affichage et performance. Tu pourras ensuite le renommer, le dupliquer, l’exporter ou le supprimer.
        </p>
        <form
          className="mt-3 flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            handleCreate();
          }}
        >
          <label className="min-w-[14rem] flex-1">
            <span className="mb-1 block text-xs font-medium text-ink-secondary">Nom du nouveau profil</span>
            <input
              type="text"
              value={newName}
              maxLength={PROFILE_NAME_MAX}
              aria-label="Nom du nouveau profil"
              placeholder="Ex. Streaming, Études, Musique…"
              onChange={(event) => setNewName(event.target.value)}
              className="w-full rounded-lg border border-white/12 bg-black/20 px-2.5 py-2 text-sm text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
            />
          </label>
          <button
            type="submit"
            disabled={!newName.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast hover:opacity-90 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Créer depuis l’état actuel
          </button>
        </form>
      </section>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="profiles-grid">
        {profiles.map((profile) => {
          const Icon = PROFILE_ICONS[profile.icon];
          const isActive = profile.id === active.id;
          const widgetNames = profile.widgets
            .map((widget) => widgetLabel(widget.type, community))
            .filter(Boolean);
          const backgroundIds = Array.from(new Set(Object.values(profile.backgrounds)));
          const disabledCount = profile.notifications.disabledCategories.length;
          const favoriteLabels = profile.favoriteApps
            .map((id) => shortcutApp(id)?.label ?? id)
            .join(', ');
          const isRenaming = renamingId === profile.id;
          return (
            <article
              key={profile.id}
              aria-label={profile.name}
              className={`liquid-glass-panel flex flex-col gap-2.5 rounded-2xl border p-4 ${
                isActive ? 'border-accent/40 bg-white/[0.05]' : 'border-white/10 bg-white/[0.03]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10"
                  style={{ backgroundColor: `${profile.accent}22`, color: profile.accent }}
                  aria-hidden="true"
                >
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-sm font-semibold text-ink-primary">{profileModeLabel(profile.name)}</h2>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1">
                    <span className="rounded-full border border-white/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-ink-muted">
                      {profile.builtin ? 'Intégré' : 'Personnalisé'}
                    </span>
                    {isActive ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-[9px] font-semibold text-accent">
                        <Check className="h-2.5 w-2.5" aria-hidden="true" /> Actif
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-ink-secondary">
                {profile.description || 'Profil personnalisé.'}
              </p>

              <ul className="space-y-1 text-[10px] leading-relaxed text-ink-muted">
                <li className="truncate" title={widgetNames.join(', ')}>
                  Widgets : {widgetNames.length > 0 ? widgetNames.join(', ') : 'aucun'}
                </li>
                <li>
                  Raccourcis mobiles : {profile.mobileShortcuts.length} · Apps favorites :{' '}
                  {favoriteLabels || 'aucune'}
                </li>
                <li>
                  Bibliothèque : {VIEW_LABELS[profile.library.view] ?? profile.library.view} ·{' '}
                  {CARD_SIZE_LABELS[profile.library.cardSize] ?? profile.library.cardSize} ·{' '}
                  {DENSITY_LABELS[profile.library.density] ?? profile.library.density}
                </li>
                <li>
                  Fond : {backgroundIds.length > 0 ? backgroundIds.join(', ') : 'inchangé'} · Animations :{' '}
                  {profile.motion.springAnimations ? 'ressort' : 'sans ressort'} · Haptique :{' '}
                  {profile.motion.hapticsEnabled ? 'oui' : 'non'}
                </li>
                <li>
                  Notifications :{' '}
                  {disabledCount === 0 ? 'toutes' : `${disabledCount} catégorie${disabledCount > 1 ? 's' : ''} coupée${disabledCount > 1 ? 's' : ''}`}
                  {profile.notifications.priorityOnly ? ' · prioritaires seulement' : ''}
                </li>
                <li>
                  Éco : {profile.performance.ecoMode ? 'oui' : 'non'} · Lite : {profile.performance.liteMode} ·
                  Affichage : {profile.display.miniMode ? 'mini' : 'standard'}
                  {profile.display.highContrast ? ' · contraste élevé' : ''}
                </li>
              </ul>

              {isRenaming ? (
                <div className="flex flex-wrap items-end gap-1.5 rounded-lg border border-white/10 bg-black/20 p-2">
                  <label className="min-w-[8rem] flex-1">
                    <span className="mb-1 block text-[10px] font-medium text-ink-secondary">Nouveau nom</span>
                    <input
                      type="text"
                      value={renameValue}
                      maxLength={PROFILE_NAME_MAX}
                      aria-label="Nouveau nom du profil"
                      onChange={(event) => setRenameValue(event.target.value)}
                      className="w-full rounded-md border border-white/12 bg-base px-2 py-1.5 text-xs text-ink-primary outline-none focus:border-accent/60"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => submitRename(profile)}
                    className="rounded-md bg-accent px-2 py-1.5 text-[11px] font-semibold text-accent-contrast hover:opacity-90"
                  >
                    Valider le renommage
                  </button>
                  <button
                    type="button"
                    onClick={() => setRenamingId(null)}
                    className="rounded-md border border-white/12 px-2 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06]"
                  >
                    Annuler le renommage
                  </button>
                </div>
              ) : null}

              <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  disabled={isActive}
                  aria-label={`Activer ${profile.name}`}
                  onClick={() => handleActivate(profile)}
                  className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-accent-contrast hover:opacity-90 disabled:cursor-default disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" /> {isActive ? 'Actif' : 'Activer'}
                </button>
                <button
                  type="button"
                  aria-label={`Dupliquer ${profile.name}`}
                  onClick={() => handleDuplicate(profile)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Dupliquer
                </button>
                {!profile.builtin ? (
                  <button
                    type="button"
                    aria-label={`Renommer ${profile.name}`}
                    onClick={() => startRename(profile)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Renommer
                  </button>
                ) : null}
                <button
                  type="button"
                  aria-label={`Exporter ${profile.name}`}
                  onClick={() => handleExport(profile)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" /> Exporter
                </button>
                <button
                  type="button"
                  aria-label={`Publier le profil ${profile.name} dans la boutique`}
                  onClick={() => setPublishTarget(profile)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
                >
                  <Store className="h-3.5 w-3.5" aria-hidden="true" /> Publier
                </button>
                {!profile.builtin ? (
                  <>
                    <button
                      type="button"
                      aria-label={`Enregistrer l’état actuel dans ${profile.name}`}
                      onClick={() => handleCapture(profile)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
                    >
                      <Save className="h-3.5 w-3.5" aria-hidden="true" /> Capturer
                    </button>
                    <button
                      type="button"
                      aria-label={`Supprimer ${profile.name}`}
                      onClick={() => setDeleteTarget(profile)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-300/20 px-2.5 py-1.5 text-[11px] font-medium text-rose-100/90 hover:bg-rose-400/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Supprimer
                    </button>
                  </>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            const wasActive = deleteTarget.id === activeProfileId;
            deleteProfile(deleteTarget.id);
            pushToast({
              tone: 'info',
              title: 'Profil supprimé',
              description: wasActive
                ? `${deleteTarget.name} retiré. Le mode Personnalisé devient actif.`
                : deleteTarget.name,
            });
          }
          setDeleteTarget(null);
        }}
        title="Supprimer ce profil ?"
        description="Le profil personnalisé est retiré de cet appareil. Les modes intégrés et les autres profils restent intacts."
        confirmLabel="Supprimer"
        destructive
      />

      {publishTarget ? (
        <ShopPublishDialog
          onClose={() => setPublishTarget(null)}
          initialKind="work-profiles"
          initialName={publishTarget.name}
          initialDescription={publishTarget.description}
          initialPayload={profileShopPayload(publishTarget)}
        />
      ) : null}
    </div>
  );
}
