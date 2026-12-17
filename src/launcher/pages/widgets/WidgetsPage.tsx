import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Puzzle,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Store,
  Trash2,
} from 'lucide-react';
import { PageHeader } from '@/launcher/components';
import { OnyxHint } from '@/launcher/mascot/OnyxMascot';
import { useToastStore } from '@/stores/toastStore';
import { WidgetBoard } from '@/launcher/widgets/WidgetView';
import { ShopPublishDialog } from '@/launcher/shop/ShopPublishDialog';
import { useWidgetStore, widgetMeta } from '@/launcher/widgets/store';
import { WIDGET_PERMISSIONS, validateCommunityWidget, type CommunityWidgetManifest, type WidgetPermission } from '@/launcher/widgets/types';
import {
  CONTEXT_ACTIONS,
  CONTEXT_LABELS,
  useContextMenuStore,
  type ContextMenuContext,
} from '@/launcher/widgets/contextMenus';

const PERMISSION_LABELS: Record<WidgetPermission, string> = {
  'theme:read': 'Lire le thème actif (couleurs, rayons)',
  'storage': 'Enregistrer un petit état local (16 Ko maximum)',
  'time:read': 'Lire l’heure et la date',
  'notifications:post': 'Afficher une notification (5 par minute maximum)',
};

const EXAMPLE_WIDGET = JSON.stringify(
  {
    format: 'onyx.widget',
    version: 1,
    id: 'exemple-horloge',
    name: 'Horloge communautaire',
    author: 'Boss',
    description: 'Exemple minimal : affiche l’heure locale avec le thème Onyx.',
    versionTag: '1.0.0',
    permissions: ['theme:read', 'time:read'],
    source: `
const root = document.getElementById('root');
root.innerHTML = '<div style="display:flex;flex-direction:column;gap:2px"><span class="muted" style="font-size:10px;text-transform:uppercase">Heure locale</span><strong id="clock" style="font-size:24px"></strong></div>';
async function tick(){
  const time = await window.OnyxWidget.getTime();
  if (time && time.iso) document.getElementById('clock').textContent = new Date(time.iso).toLocaleTimeString('fr-FR', {hour:'2-digit', minute:'2-digit'});
}
tick();
setInterval(tick, 15000);
`,
  },
  null,
  2,
);

export function WidgetsPage() {
  const pushToast = useToastStore((state) => state.pushToast);
  const community = useWidgetStore((state) => state.community);
  const installCommunityWidget = useWidgetStore((state) => state.installCommunityWidget);
  const uninstallCommunityWidget = useWidgetStore((state) => state.uninstallCommunityWidget);
  const resetWidgets = useWidgetStore((state) => state.resetWidgets);
  const addWidget = useWidgetStore((state) => state.addWidget);
  const menuConfig = useContextMenuStore((state) => state.config);
  const toggleAction = useContextMenuStore((state) => state.toggleAction);
  const moveAction = useContextMenuStore((state) => state.moveAction);
  const resetContextMenus = useContextMenuStore((state) => state.resetContextMenus);

  const [packageText, setPackageText] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [candidate, setCandidate] = useState<CommunityWidgetManifest | null>(null);
  const [consent, setConsent] = useState(false);
  const [menuContext, setMenuContext] = useState<ContextMenuContext>('library');
  const [publishManifest, setPublishManifest] = useState<CommunityWidgetManifest | null>(null);

  const analyze = () => {
    setErrors([]);
    setCandidate(null);
    setConsent(false);
    const result = validateCommunityWidget(packageText);
    if (!result.ok || !result.manifest) {
      setErrors(result.errors);
      return;
    }
    setCandidate(result.manifest);
  };

  const install = () => {
    if (!candidate || !consent) return;
    const result = installCommunityWidget(candidate);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    const type = `community:${candidate.id}`;
    addWidget(type);
    pushToast({
      tone: 'success',
      title: 'Widget communautaire installé',
      description: `${candidate.name} tourne dans un bac à sable isolé.`,
    });
    setCandidate(null);
    setPackageText('');
    setConsent(false);
  };

  const installedMeta = community.map((manifest) => ({
    manifest,
    meta: widgetMeta(`community:${manifest.id}`, community),
  }));

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Widgets & menus contextuels"
        description="Ajoute, déplace, redimensionne et configure tes widgets. Installe des widgets communautaires isolés et personnalise tes menus contextuels."
        actions={
          <button
            type="button"
            onClick={() => {
              resetWidgets();
              pushToast({ tone: 'info', title: 'Widgets réinitialisés' });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Réinitialiser les widgets
          </button>
        }
      />
      <OnyxHint context="widgets" className="mb-4" />

      <div className="mb-5">
        <WidgetBoard />
        <p className="mt-2 text-[11px] text-ink-muted">
          Clic droit sur un widget pour ouvrir son menu contextuel. Les widgets sont aussi disponibles sur l’accueil.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <h2 className="flex items-center gap-2 text-base font-semibold text-ink-primary">
            <Puzzle className="h-4 w-4 text-accent" aria-hidden="true" />
            Widgets communautaires
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            Un widget est un paquet JSON <code className="rounded bg-black/30 px-1">onyx.widget</code> exécuté dans une iframe isolée,
            sans réseau ni accès au launcher. Il demande des permissions explicites et reste limité en débit et en stockage.
          </p>

          <div className="mt-3 space-y-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setPackageText(EXAMPLE_WIDGET);
                  setErrors([]);
                  setCandidate(null);
                }}
                className="rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] text-ink-secondary hover:bg-white/[0.06]"
              >
                Remplir avec un exemple
              </button>
              <a
                href="#/widgets"
                onClick={(event) => event.preventDefault()}
                title="Documentation : docs/WIDGETS.md"
                className="rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] text-ink-muted"
              >
                API : docs/WIDGETS.md
              </a>
            </div>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-ink-secondary">Paquet du widget (JSON)</span>
              <textarea
                value={packageText}
                onChange={(event) => setPackageText(event.target.value)}
                rows={7}
                placeholder='{ "format": "onyx.widget", "id": "mon-widget", ... }'
                aria-label="Paquet du widget communautaire"
                className="w-full rounded-lg border border-white/12 bg-black/25 p-2 font-mono text-[10px] text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
              />
            </label>
            <button
              type="button"
              onClick={analyze}
              disabled={!packageText.trim()}
              className="rounded-lg border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-white/[0.1] disabled:opacity-40"
            >
              Analyser le widget
            </button>

            {errors.length > 0 ? (
              <ul className="space-y-1 rounded-lg border border-rose-300/25 bg-rose-400/[0.07] p-2.5 text-[11px] text-rose-100">
                {errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            ) : null}

            {candidate ? (
              <div data-testid="widget-candidate" className="space-y-2 rounded-xl border border-white/12 bg-black/20 p-3">
                <div>
                  <p className="text-sm font-semibold text-ink-primary">{candidate.name}</p>
                  <p className="text-[11px] text-ink-muted">
                    {candidate.author} · v{candidate.versionTag} · {candidate.id}
                  </p>
                  {candidate.description ? <p className="mt-1 text-xs text-ink-secondary">{candidate.description}</p> : null}
                </div>
                <div>
                  <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-ink-secondary">
                    {candidate.permissions.length === 0 ? (
                      <><ShieldCheck className="h-3.5 w-3.5 text-emerald-200" aria-hidden="true" /> Aucune permission demandée</>
                    ) : (
                      <><ShieldAlert className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" /> Permissions demandées</>
                    )}
                  </p>
                  {candidate.permissions.length > 0 ? (
                    <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-ink-secondary">
                      {candidate.permissions.map((permission) => (
                        <li key={permission}>{PERMISSION_LABELS[permission] ?? permission}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                <label className="flex items-start gap-2 text-[11px] text-ink-secondary">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(event) => setConsent(event.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 accent-[var(--accent-primary)]"
                  />
                  J’ai lu les permissions et j’autorise l’installation de ce widget dans son bac à sable.
                </label>
                <button
                  type="button"
                  disabled={!consent}
                  onClick={install}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast hover:opacity-90 disabled:opacity-40"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" /> Installer le widget
                </button>
              </div>
            ) : null}
          </div>

          <div className="mt-4">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Installés ({community.length})</h3>
            {installedMeta.length === 0 ? (
              <p className="mt-1.5 text-[11px] text-ink-muted">Aucun widget communautaire installé. Importe un paquet validé ci-dessus.</p>
            ) : (
              <ul className="mt-1.5 space-y-1.5">
                {installedMeta.map(({ manifest }) => (
                  <li key={manifest.id} className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/15 px-2.5 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-ink-primary">{manifest.name} <span className="text-ink-muted">v{manifest.versionTag}</span></p>
                      <p className="truncate text-[10px] text-ink-muted">
                        {manifest.author} · {manifest.permissions.length === 0 ? 'aucune permission' : manifest.permissions.join(', ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPublishManifest(manifest)}
                      aria-label={`Publier ${manifest.name} dans la boutique`}
                      title="Publier dans la boutique locale"
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/12 text-ink-muted hover:text-accent"
                    >
                      <Store className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        uninstallCommunityWidget(manifest.id);
                        pushToast({ tone: 'info', title: 'Widget désinstallé', description: manifest.name });
                      }}
                      aria-label={`Désinstaller ${manifest.name}`}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/12 text-ink-muted hover:text-rose-200"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-ink-primary">Menus contextuels</h2>
              <p className="mt-1 text-xs text-ink-muted">
                Choisis les actions affichées et leur ordre pour chaque menu (clic droit ou poignée du bord de l’écran).
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                resetContextMenus();
                pushToast({ tone: 'info', title: 'Menus contextuels réinitialisés' });
              }}
              className="shrink-0 rounded-lg border border-white/12 px-2 py-1 text-[10px] text-ink-muted hover:text-ink-primary"
            >
              Réinitialiser
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-1" role="tablist" aria-label="Contexte du menu">
            {(Object.keys(CONTEXT_LABELS) as ContextMenuContext[]).map((context) => (
              <button
                key={context}
                type="button"
                role="tab"
                aria-selected={menuContext === context}
                onClick={() => setMenuContext(context)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  menuContext === context
                    ? 'border-accent/45 bg-accent/15 text-accent'
                    : 'border-white/12 text-ink-secondary hover:bg-white/[0.06]'
                }`}
              >
                {CONTEXT_LABELS[context]}
              </button>
            ))}
          </div>

          <ul className="mt-3 space-y-1.5">
            {menuConfig[menuContext].map((entry, index) => {
              const definition = CONTEXT_ACTIONS[menuContext].find((action) => action.id === entry.id);
              if (!definition) return null;
              return (
                <li key={entry.id} className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/15 px-2.5 py-1.5">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
                    <input
                      type="checkbox"
                      checked={entry.enabled}
                      onChange={() => toggleAction(menuContext, entry.id)}
                      aria-label={`Activer ${definition.label}`}
                      className="mt-0.5 h-3.5 w-3.5 accent-[var(--accent-primary)]"
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-medium text-ink-primary">{definition.label}</span>
                      <span className="block truncate text-[10px] text-ink-muted">{definition.description}</span>
                    </span>
                  </label>
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => moveAction(menuContext, entry.id, 'up')}
                    aria-label={`Monter ${definition.label}`}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/10 text-ink-muted disabled:opacity-30"
                  >
                    <ArrowUp className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={index === menuConfig[menuContext].length - 1}
                    onClick={() => moveAction(menuContext, entry.id, 'down')}
                    aria-label={`Descendre ${definition.label}`}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/10 text-ink-muted disabled:opacity-30"
                  >
                    <ArrowDown className="h-3 w-3" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      {publishManifest ? (
        <ShopPublishDialog
          onClose={() => setPublishManifest(null)}
          initialKind="widgets"
          initialName={publishManifest.name}
          initialDescription={publishManifest.description}
          initialVersion={publishManifest.versionTag}
          initialPayload={{ widget: publishManifest }}
        />
      ) : null}
    </div>
  );
}
