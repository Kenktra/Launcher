import { useState } from 'react';
import { BellOff, Clock, RotateCcw, Send, Star } from 'lucide-react';
import { PageHeader } from '@/launcher/components';
import { OnyxHint } from '@/launcher/mascot/OnyxMascot';
import { useToastStore } from '@/stores/toastStore';
import { useLauncherStore } from '@/launcher/store';
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_GROUPS,
  categoryDef,
} from '@/launcher/notifications/categories';
import {
  useNotificationPrefs,
  useNotificationsStore,
} from '@/launcher/notifications/store';
import { notifyLauncher } from '@/launcher/notifications/service';
import { NotificationList } from '@/launcher/notifications/NotificationCenter';

const DND_PRESETS = [
  { label: '15 min', minutes: 15 },
  { label: '1 h', minutes: 60 },
  { label: '8 h', minutes: 480 },
];

function ToggleRow({
  label,
  description,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className={`flex items-start gap-2.5 rounded-lg px-1 py-1.5 ${disabled ? 'opacity-45' : 'cursor-pointer'}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        aria-label={label}
        className="mt-0.5 h-4 w-4 accent-[var(--accent-primary)]"
      />
      <span className="min-w-0">
        <span className="block text-xs font-medium text-ink-primary">{label}</span>
        {description ? <span className="block text-[11px] text-ink-muted">{description}</span> : null}
      </span>
    </label>
  );
}

export function NotificationsPage() {
  const account = useLauncherStore((state) => state.profile?.pseudo) ?? 'local';
  const prefs = useNotificationPrefs(account);
  const items = useNotificationsStore((state) => state.items);
  const setChannelEnabled = useNotificationsStore((state) => state.setChannelEnabled);
  const setChannelOption = useNotificationsStore((state) => state.setChannelOption);
  const setCategoryEnabled = useNotificationsStore((state) => state.setCategoryEnabled);
  const togglePriorityCategory = useNotificationsStore((state) => state.togglePriorityCategory);
  const updatePrefs = useNotificationsStore((state) => state.updatePrefs);
  const setDndMinutes = useNotificationsStore((state) => state.setDndMinutes);
  const setQuietHours = useNotificationsStore((state) => state.setQuietHours);
  const resetPrefs = useNotificationsStore((state) => state.resetPrefs);
  const pushToast = useToastStore((state) => state.pushToast);
  const [testFeedback, setTestFeedback] = useState<string | null>(null);

  const dndActive = typeof prefs.dndUntil === 'number' && prefs.dndUntil > Date.now();
  const accountItems = items.filter((item) => item.account === account);

  const testNotification = () => {
    const result = notifyLauncher({
      category: 'event',
      title: 'Notification de test',
      body: 'Tout fonctionne, Boss.',
      priority: 'normal',
      account,
    });
    if (!result.id) {
      setTestFeedback('La catégorie « Événement » est désactivée : active-la pour recevoir ce test.');
    } else if (!result.delivered) {
      setTestFeedback('Notification enregistrée, mais silencieuse (canal coupé, ne pas déranger ou heures silencieuses).');
    } else {
      setTestFeedback('Notification envoyée sur le canal ordinateur.');
    }
  };

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Notifications"
        description="Choisis ce que tu veux recevoir, quand, et sur quel appareil. Les préférences sont enregistrées par compte local."
        actions={
          <button
            type="button"
            onClick={testNotification}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast hover:opacity-90"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" /> Tester une notification
          </button>
        }
      />
      <OnyxHint context="notifications" className="mb-4" />
      {testFeedback ? (
        <p role="status" className="mb-4 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs text-ink-secondary">
          {testFeedback}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label="Canaux de notification">
          <h2 className="text-sm font-semibold text-ink-primary">Canaux</h2>
          <p className="mt-1 text-xs text-ink-muted">Choisis séparément les notifications sur ordinateur et sur mobile, avec son et retour visuel.</p>
          <div className="mt-3 space-y-2">
            <div className="rounded-xl border border-white/10 bg-black/15 p-2.5">
              <ToggleRow
                label="Notifications sur ordinateur"
                description="Toasts et centre de notifications sur desktop."
                checked={prefs.desktopEnabled}
                onChange={(value) => setChannelEnabled(account, 'desktop', value)}
              />
              <div className="ml-6 mt-1 grid gap-1 sm:grid-cols-2">
                <ToggleRow
                  label="Sons sur ordinateur"
                  checked={prefs.desktop.sound}
                  disabled={!prefs.desktopEnabled}
                  onChange={(value) => setChannelOption(account, 'desktop', 'sound', value)}
                />
                <ToggleRow
                  label="Visuels sur ordinateur"
                  checked={prefs.desktop.visual}
                  disabled={!prefs.desktopEnabled}
                  onChange={(value) => setChannelOption(account, 'desktop', 'visual', value)}
                />
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/15 p-2.5">
              <ToggleRow
                label="Notifications sur mobile"
                description="Retour visuel et discret sur téléphone."
                checked={prefs.mobileEnabled}
                onChange={(value) => setChannelEnabled(account, 'mobile', value)}
              />
              <div className="ml-6 mt-1 grid gap-1 sm:grid-cols-2">
                <ToggleRow
                  label="Sons sur mobile"
                  checked={prefs.mobile.sound}
                  disabled={!prefs.mobileEnabled}
                  onChange={(value) => setChannelOption(account, 'mobile', 'sound', value)}
                />
                <ToggleRow
                  label="Visuels sur mobile"
                  checked={prefs.mobile.visual}
                  disabled={!prefs.mobileEnabled}
                  onChange={(value) => setChannelOption(account, 'mobile', 'visual', value)}
                />
              </div>
            </div>
          </div>
        </section>

        <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label="Ne pas déranger et horaires silencieux">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
            <BellOff className="h-3.5 w-3.5 text-accent" strokeWidth={1.8} aria-hidden="true" /> Ne pas déranger
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            {dndActive && prefs.dndUntil
              ? `Actif jusqu’à ${new Date(prefs.dndUntil).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}. Seules les notifications prioritaires passent.`
              : 'Inactif. Coupe temporairement les notifications non prioritaires.'}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {DND_PRESETS.map((preset) => (
              <button
                key={preset.minutes}
                type="button"
                onClick={() => setDndMinutes(account, preset.minutes)}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                  dndActive && prefs.dndUntil && prefs.dndUntil - Date.now() <= preset.minutes * 60_000 + 1500
                    ? 'border-accent/45 bg-accent/15 text-accent'
                    : 'border-white/12 text-ink-secondary hover:bg-white/[0.06]'
                }`}
              >
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              disabled={!dndActive}
              onClick={() => setDndMinutes(account, null)}
              className="rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] disabled:opacity-40"
            >
              Désactiver
            </button>
          </div>

          <div className="mt-4 border-t border-white/10 pt-3">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
              <Clock className="h-3.5 w-3.5 text-accent" strokeWidth={1.8} aria-hidden="true" /> Horaires silencieux
            </h3>
            <ToggleRow
              label="Activer les heures silencieuses"
              description="Les notifications non prioritaires restent dans le centre sans toast ni son."
              checked={prefs.quietEnabled}
              onChange={(value) => setQuietHours(account, { enabled: value })}
            />
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <label className="text-[11px] text-ink-muted">
                Début
                <input
                  type="time"
                  value={prefs.quietStart}
                  aria-label="Début des heures silencieuses"
                  onChange={(event) => setQuietHours(account, { start: event.target.value })}
                  className="mt-1 block w-full rounded-lg border border-white/12 bg-black/25 px-2 py-1.5 text-xs text-ink-primary outline-none focus:border-accent/60"
                />
              </label>
              <label className="text-[11px] text-ink-muted">
                Fin
                <input
                  type="time"
                  value={prefs.quietEnd}
                  aria-label="Fin des heures silencieuses"
                  onChange={(event) => setQuietHours(account, { end: event.target.value })}
                  className="mt-1 block w-full rounded-lg border border-white/12 bg-black/25 px-2 py-1.5 text-xs text-ink-primary outline-none focus:border-accent/60"
                />
              </label>
            </div>
          </div>
        </section>

        <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label="Priorités">
          <h2 className="text-sm font-semibold text-ink-primary">Priorités</h2>
          <ToggleRow
            label="Ne recevoir que les notifications prioritaires"
            description="Les autres notifications restent dans le centre, sans alerte."
            checked={prefs.priorityOnly}
            onChange={(value) => updatePrefs(account, { priorityOnly: value })}
          />
          <p className="mt-2 text-[11px] text-ink-muted">
            Les catégories marquées « Toujours prioritaire » traversent le mode prioritaire, le ne pas déranger et les heures silencieuses.
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {NOTIFICATION_CATEGORIES.map((category) => {
              const active = prefs.priorityCategories.includes(category.id);
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => togglePriorityCategory(account, category.id)}
                  aria-label={`Toujours prioritaire : ${category.label}`}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-medium transition-colors ${
                    active
                      ? 'border-amber-300/40 bg-amber-300/12 text-amber-100'
                      : 'border-white/12 text-ink-secondary hover:bg-white/[0.06]'
                  }`}
                >
                  <Star className={`h-2.5 w-2.5 ${active ? 'fill-current' : ''}`} aria-hidden="true" />
                  {category.label}
                </button>
              );
            })}
          </div>
        </section>

        <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label="Catégories de notifications">
          <h2 className="text-sm font-semibold text-ink-primary">Catégories</h2>
          <p className="mt-1 text-xs text-ink-muted">Active ou coupe chaque type de notification pour ce compte.</p>
          <div className="mt-2 space-y-3">
            {NOTIFICATION_GROUPS.map((group) => (
              <div key={group}>
                <h3 className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">{group}</h3>
                <div className="space-y-0.5">
                  {NOTIFICATION_CATEGORIES.filter((category) => category.group === group).map((category) => {
                    const definition = categoryDef(category.id);
                    return (
                      <ToggleRow
                        key={category.id}
                        label={`Activer : ${category.label}`}
                        description={`${definition.description}${definition.sensitive ? ' (contenu sensible)' : ''}`}
                        checked={prefs.categories[category.id] !== false}
                        onChange={(value) => setCategoryEnabled(account, category.id, value)}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4 lg:col-span-2" aria-label="Historique des notifications">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink-primary">Historique</h2>
              <p className="mt-1 text-xs text-ink-muted">
                {accountItems.length} notification{accountItems.length > 1 ? 's' : ''} pour ce compte. Clic droit sur une notification pour son menu contextuel.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  resetPrefs(account);
                  pushToast({ tone: 'info', title: 'Préférences de notifications réinitialisées' });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] text-ink-secondary hover:bg-white/[0.06]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" /> Réinitialiser les réglages
              </button>
            </div>
          </div>
          <div className="mt-3">
            <NotificationList account={account} filter="all" />
          </div>
        </section>
      </div>
    </div>
  );
}
