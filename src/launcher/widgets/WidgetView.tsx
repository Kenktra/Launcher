import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsDown,
  ChevronsUp,
  CloudSun,
  Maximize2,
  Minimize2,
  Puzzle,
  Settings2,
  Trash2,
  Plus,
} from 'lucide-react';
import { formatDuration, formatRelativeDate } from '@/launcher/components';
import { useLauncherStore } from '@/launcher/store';
import { useCommunityStore } from '@/launcher/community/store';
import { usePreferences } from '@/launcher/preferences';
import { useToastStore } from '@/stores/toastStore';
import { BUILTIN_WIDGETS, SHORTCUT_APPS, builtinWidget, shortcutApp } from './catalog';
import { widgetMeta, useWidgetStore, type WidgetInstance, type WidgetMeta } from './store';
import { CommunityWidgetFrame } from './CommunityWidgetFrame';
import { ContextMenu } from './ContextMenu';
import { AppFolderIcon } from './AppFolderIcon';
import { triggerHaptic } from '@/launcher/motion/haptics';
import { useLiteActive } from '@/launcher/lite/store';

const SINGLE_INSTANCE = new Set(['clock', 'timer', 'stopwatch', 'weather']);

function pad(value: number): string {
  return String(Math.max(0, Math.floor(value))).padStart(2, '0');
}

function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${pad(minutes)}:${pad(secs)}`;
}

// --- Horloge ---------------------------------------------------------------

function ClockContent({ instance }: { instance: WidgetInstance }) {
  const [now, setNow] = useState(() => new Date());
  const liteActive = useLiteActive();
  useEffect(() => {
    setNow(new Date());
    // Mode Lite : actualisation ralentie (toutes les 30 s au lieu de 1 s).
    const timer = window.setInterval(() => setNow(new Date()), liteActive ? 30000 : 1000);
    return () => window.clearInterval(timer);
  }, [liteActive]);
  const format = instance.config.format === '12h' ? '12h' : '24h';
  const time = now.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: format === '12h',
  });
  return (
    <div className="flex h-full flex-col justify-center">
      <p className="text-2xl font-semibold tabular-nums tracking-tight text-ink-primary">{time}</p>
      {instance.config.showDate !== false ? (
        <p className="mt-0.5 text-[11px] capitalize text-ink-muted">
          {now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
      ) : null}
    </div>
  );
}

// --- Calendrier ------------------------------------------------------------

function CalendarContent() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7; // lundi en premier
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-semibold capitalize text-ink-secondary">
        {now.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}
      </p>
      <div className="grid grid-cols-7 gap-0.5 text-center text-[9px] text-ink-muted">
        {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((day, index) => (
          <span key={`${day}-${index}`} className="font-semibold">{day}</span>
        ))}
        {cells.map((day, index) => (
          <span
            key={index}
            className={`rounded-md py-0.5 text-[10px] tabular-nums ${
              day === now.getDate()
                ? 'bg-accent font-semibold text-accent-contrast'
                : day
                  ? 'text-ink-secondary'
                  : ''
            }`}
          >
            {day ?? ''}
          </span>
        ))}
      </div>
    </div>
  );
}

// --- Notes rapides ---------------------------------------------------------

function QuickNotesContent({ instance }: { instance: WidgetInstance }) {
  const configureWidget = useWidgetStore((state) => state.configureWidget);
  const text = typeof instance.config.text === 'string' ? instance.config.text : '';
  return (
    <textarea
      value={text}
      onChange={(event) => configureWidget(instance.id, { text: event.target.value.slice(0, 4000) })}
      placeholder="Note rapide enregistrée sur cet appareil…"
      aria-label="Notes rapides"
      className="h-full min-h-[72px] w-full resize-none rounded-lg border border-white/10 bg-black/20 p-2 text-xs leading-relaxed text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/50"
    />
  );
}

// --- Météo (Open-Meteo, aucune donnée inventée) ----------------------------

const WEATHER_LABELS: Record<number, string> = {
  0: 'Ciel dégagé',
  1: 'Plutôt dégagé',
  2: 'Partiellement nuageux',
  3: 'Couvert',
  45: 'Brouillard',
  48: 'Brouillard givrant',
  51: 'Bruine légère',
  53: 'Bruine',
  55: 'Bruine dense',
  61: 'Pluie faible',
  63: 'Pluie',
  65: 'Pluie forte',
  71: 'Neige faible',
  73: 'Neige',
  75: 'Neige forte',
  80: 'Averses',
  81: 'Averses',
  82: 'Fortes averses',
  95: 'Orage',
  96: 'Orage grêle',
  99: 'Orage violent',
};

function WeatherContent({ instance }: { instance: WidgetInstance }) {
  const city = typeof instance.config.city === 'string' ? instance.config.city.trim() : '';
  const [state, setState] = useState<{ status: 'idle' | 'loading' | 'ready' | 'error' | 'offline'; text?: string; temp?: number }>({ status: 'idle' });

  useEffect(() => {
    if (!city) {
      setState({ status: 'idle' });
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setState({ status: 'offline' });
      return;
    }
    const controller = new AbortController();
    let active = true;
    setState({ status: 'loading' });
    (async () => {
      try {
        const geo = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=fr&format=json`,
          { signal: controller.signal },
        );
        if (!geo.ok) throw new Error('geo');
        const geoData = (await geo.json()) as { results?: { name: string; latitude: number; longitude: number }[] };
        const place = geoData.results?.[0];
        if (!place) throw new Error('ville');
        const forecast = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code&timezone=auto`,
          { signal: controller.signal },
        );
        if (!forecast.ok) throw new Error('meteo');
        const data = (await forecast.json()) as { current?: { temperature_2m?: number; weather_code?: number } };
        if (!active) return;
        const code = data.current?.weather_code ?? -1;
        setState({
          status: 'ready',
          text: `${place.name} · ${WEATHER_LABELS[code] ?? 'Conditions inconnues'}`,
          temp: data.current?.temperature_2m,
        });
      } catch {
        if (active) setState({ status: 'error' });
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [city]);

  if (!city) {
    return (
      <p className="text-[11px] leading-relaxed text-ink-muted">
        Indique une ville dans les options du widget pour afficher la météo réelle (Open-Meteo).
      </p>
    );
  }
  if (state.status === 'offline') {
    return <p className="text-[11px] text-ink-muted">Météo indisponible hors ligne.</p>;
  }
  if (state.status === 'loading') {
    return <p className="text-[11px] text-ink-muted">Chargement de la météo…</p>;
  }
  if (state.status === 'error') {
    return <p className="text-[11px] text-ink-muted">Météo indisponible pour le moment (service injoignable ou ville introuvable).</p>;
  }
  if (state.status === 'ready') {
    return (
      <div className="flex items-center gap-3">
        <CloudSun className="h-7 w-7 shrink-0 text-accent" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-xl font-semibold tabular-nums text-ink-primary">
            {typeof state.temp === 'number' ? `${Math.round(state.temp)} °C` : '—'}
          </p>
          <p className="truncate text-[10px] text-ink-muted">{state.text}</p>
        </div>
      </div>
    );
  }
  return null;
}

// --- Minuteur --------------------------------------------------------------

function TimerContent({ instance }: { instance: WidgetInstance }) {
  const configureWidget = useWidgetStore((state) => state.configureWidget);
  const total = typeof instance.config.seconds === 'number' ? instance.config.seconds : 300;
  const running = instance.config.running === true;
  const endsAt = typeof instance.config.endsAt === 'number' ? instance.config.endsAt : 0;
  const storedRemaining = typeof instance.config.remaining === 'number' ? instance.config.remaining : total;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [running]);

  const remaining = running ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : storedRemaining;

  useEffect(() => {
    if (running && remaining <= 0 && instance.config.notified !== true) {
      configureWidget(instance.id, { running: false, remaining: 0, endsAt: null, notified: true });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('onyx:timer-finished', { detail: { label: instance.config.label ?? 'Minuteur' } }));
      }
    }
  }, [running, remaining, instance.id, instance.config.notified, instance.config.label, configureWidget]);

  const start = () => {
    const base = remaining > 0 ? remaining : total;
    configureWidget(instance.id, { remaining: base, endsAt: Date.now() + base * 1000, running: true, notified: false });
    setNow(Date.now());
  };
  const pause = () => {
    configureWidget(instance.id, { remaining: Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)), running: false, endsAt: null });
  };
  const reset = () => configureWidget(instance.id, { remaining: total, running: false, endsAt: null, notified: false });

  return (
    <div className="flex h-full flex-col justify-between gap-2">
      <div>
        <p className="text-[10px] uppercase tracking-wider text-ink-muted">{String(instance.config.label ?? 'Minuteur')}</p>
        <p className="text-2xl font-semibold tabular-nums text-ink-primary" data-testid="timer-display">{formatClock(remaining)}</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {running ? (
          <button type="button" onClick={pause} className="rounded-md bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-contrast">Pause</button>
        ) : (
          <button type="button" onClick={start} className="rounded-md bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-contrast">Démarrer</button>
        )}
        <button type="button" onClick={reset} className="rounded-md border border-white/12 px-2.5 py-1 text-[11px] text-ink-secondary hover:bg-white/[0.06]">Réinitialiser</button>
      </div>
    </div>
  );
}

// --- Chronomètre -----------------------------------------------------------

function StopwatchContent({ instance }: { instance: WidgetInstance }) {
  const configureWidget = useWidgetStore((state) => state.configureWidget);
  const running = instance.config.running === true;
  const startedAt = typeof instance.config.startedAt === 'number' ? instance.config.startedAt : 0;
  const accumulatedMs = typeof instance.config.accumulatedMs === 'number' ? instance.config.accumulatedMs : 0;
  const laps = Array.isArray(instance.config.laps) ? (instance.config.laps as number[]) : [];
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setTick((value) => value + 1), 100);
    return () => window.clearInterval(timer);
  }, [running]);

  const elapsed = accumulatedMs + (running && startedAt ? Date.now() - startedAt : 0);
  const minutes = Math.floor(elapsed / 60000);
  const seconds = Math.floor((elapsed % 60000) / 1000);
  const centis = Math.floor((elapsed % 1000) / 10);

  return (
    <div className="flex h-full flex-col justify-between gap-2">
      <p className="text-2xl font-semibold tabular-nums text-ink-primary">
        {pad(minutes)}:{pad(seconds)}<span className="text-sm text-ink-muted">.{pad(centis)}</span>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {running ? (
          <button
            type="button"
            onClick={() => configureWidget(instance.id, { running: false, accumulatedMs: elapsed, startedAt: null })}
            className="rounded-md bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-contrast"
          >
            Pause
          </button>
        ) : (
          <button
            type="button"
            onClick={() => configureWidget(instance.id, { running: true, startedAt: Date.now() })}
            className="rounded-md bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-contrast"
          >
            Démarrer
          </button>
        )}
        <button
          type="button"
          onClick={() => configureWidget(instance.id, { laps: [elapsed, ...laps].slice(0, 20) })}
          disabled={elapsed === 0}
          className="rounded-md border border-white/12 px-2.5 py-1 text-[11px] text-ink-secondary hover:bg-white/[0.06] disabled:opacity-40"
        >
          Tour
        </button>
        <button
          type="button"
          onClick={() => configureWidget(instance.id, { running: false, accumulatedMs: 0, startedAt: null, laps: [] })}
          className="rounded-md border border-white/12 px-2.5 py-1 text-[11px] text-ink-secondary hover:bg-white/[0.06]"
        >
          Réinitialiser
        </button>
      </div>
      {laps.length > 0 ? (
        <ul className="space-y-0.5 text-[10px] tabular-nums text-ink-muted">
          {laps.slice(0, 3).map((lap, index) => (
            <li key={index}>Tour {laps.length - index} · {formatClock(lap / 1000)}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

// --- Statistiques de jeu ---------------------------------------------------

function GameStatsContent() {
  const games = useLauncherStore((state) => state.games);
  const favorites = games.filter((game) => game.favorite).length;
  const total = games.reduce((sum, game) => sum + game.playtimeSeconds, 0);
  const top = [...games].sort((a, b) => b.playtimeSeconds - a.playtimeSeconds)[0];
  return (
    <div className="grid grid-cols-3 gap-2 text-center">
      <div>
        <p className="text-lg font-semibold tabular-nums text-ink-primary">{games.length}</p>
        <p className="text-[10px] text-ink-muted">Jeux</p>
      </div>
      <div>
        <p className="text-lg font-semibold tabular-nums text-ink-primary">{favorites}</p>
        <p className="text-[10px] text-ink-muted">Favoris</p>
      </div>
      <div>
        <p className="text-lg font-semibold tabular-nums text-ink-primary">{formatDuration(total)}</p>
        <p className="text-[10px] text-ink-muted">Temps de jeu</p>
      </div>
      {top ? (
        <p className="col-span-3 truncate text-[10px] text-ink-muted">
          Le plus joué : <span className="text-ink-secondary">{top.title}</span>
        </p>
      ) : null}
    </div>
  );
}

// --- Téléchargements -------------------------------------------------------

function DownloadsContent() {
  const games = useLauncherStore((state) => state.games);
  const latest = [...games].sort((a, b) => new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime())[0];
  return (
    <div className="space-y-1">
      <p className="text-sm font-semibold text-ink-primary">{games.length} jeu{games.length > 1 ? 'x' : ''} installé{games.length > 1 ? 's' : ''}</p>
      {latest ? (
        <p className="truncate text-[11px] text-ink-muted">
          Dernier ajout : <span className="text-ink-secondary">{latest.title}</span> · {formatRelativeDate(latest.addedAt).toLowerCase()}
        </p>
      ) : (
        <p className="text-[11px] text-ink-muted">Aucun jeu installé sur cet appareil pour le moment.</p>
      )}
      <Link to="/downloads" className="inline-block text-[11px] font-medium text-accent hover:underline">Ouvrir les téléchargements</Link>
    </div>
  );
}

// --- Activité des amis -----------------------------------------------------

function FriendsContent() {
  const snapshot = useCommunityStore((state) => state.snapshot);
  if (!snapshot) {
    return <p className="text-[11px] text-ink-muted">Communauté locale non chargée.</p>;
  }
  const incoming = snapshot.profiles.filter((profile) => profile.friendship === 'incoming');
  const friends = snapshot.profiles.filter((profile) => profile.friendship === 'friends');
  const activity = snapshot.activity.filter((event) => event.profileId !== snapshot.me.id).slice(0, 2);
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] text-ink-secondary">
        {friends.length} ami{friends.length > 1 ? 's' : ''} · {incoming.length} demande{incoming.length > 1 ? 's' : ''} en attente
      </p>
      {activity.length === 0 ? (
        <p className="text-[11px] text-ink-muted">Aucune activité récente.</p>
      ) : (
        <ul className="space-y-0.5 text-[10px] text-ink-muted">
          {activity.map((event) => (
            <li key={event.id} className="truncate">
              <span className="text-ink-secondary">{event.displayName}</span> {event.detail}
            </li>
          ))}
        </ul>
      )}
      <Link to="/friends" className="inline-block text-[11px] font-medium text-accent hover:underline">Voir les amis</Link>
    </div>
  );
}

// --- Informations système --------------------------------------------------

function SystemContent() {
  const platform = useLauncherStore((state) => state.platform);
  const preferences = usePreferences();
  const [online, setOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine !== false : true));
  useEffect(() => {
    const update = () => setOnline(navigator.onLine !== false);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return (
    <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
      <dt className="text-ink-muted">Appareil</dt>
      <dd className="truncate text-right text-ink-secondary">{preferences.appearance.miniMode ? 'Mini-mode' : 'Standard'}</dd>
      <dt className="text-ink-muted">Plateforme</dt>
      <dd className="text-right capitalize text-ink-secondary">{platform}</dd>
      <dt className="text-ink-muted">Connexion</dt>
      <dd className="text-right text-ink-secondary">{online ? 'En ligne' : 'Hors ligne'}</dd>
      <dt className="text-ink-muted">Mémoire</dt>
      <dd className="text-right text-ink-secondary">{typeof memory === 'number' ? `${memory} Go` : 'non communiquée'}</dd>
    </dl>
  );
}

// --- Raccourcis ------------------------------------------------------------

function ShortcutsContent({ instance }: { instance: WidgetInstance }) {
  const navigate = useNavigate();
  const [menu, setMenu] = useState<{ x: number; y: number; appId: string } | null>(null);
  const configured = Array.isArray(instance.config.apps)
    ? (instance.config.apps as string[])
    : ['library', 'catalog', 'downloads', 'scanner'];
  const apps = configured.map((id) => shortcutApp(id)).filter((app): app is NonNullable<typeof app> => Boolean(app));
  if (apps.length === 0) {
    return <p className="text-[11px] text-ink-muted">Aucun raccourci sélectionné. Configure le widget pour en ajouter.</p>;
  }
  // Dossiers : logo de la première application + minuscule indicateur de coin.
  const rawFolders = Array.isArray(instance.config.folders) ? instance.config.folders : [];
  const folderEntries: { name: string; apps: typeof apps }[] = [];
  const usedInFolders = new Set<string>();
  for (const raw of rawFolders) {
    if (!raw || typeof raw !== 'object') continue;
    const value = raw as { name?: unknown; apps?: unknown };
    if (!Array.isArray(value.apps)) continue;
    const folderApps = value.apps
      .filter((id): id is string => typeof id === 'string')
      .map((id) => apps.find((app) => app.id === id))
      .filter((app): app is (typeof apps)[number] => Boolean(app) && !usedInFolders.has(app!.id));
    if (folderApps.length < 2) continue;
    const name = (typeof value.name === 'string' && value.name.trim()) || 'Dossier';
    folderEntries.push({ name: name.trim().slice(0, 30), apps: folderApps });
    for (const app of folderApps) usedInFolders.add(app.id);
  }
  const standaloneApps = apps.filter((app) => !usedInFolders.has(app.id));
  return (
    <>
      <div className="grid grid-cols-4 gap-1.5">
        {folderEntries.map((folder) => (
          <AppFolderIcon key={`folder-${folder.name}`} name={folder.name} apps={folder.apps} />
        ))}
        {standaloneApps.map((app) => {
          const Icon = app.icon;
          return (
            <Link
              key={app.id}
              to={app.to}
              title={`${app.label} — ${app.hint}`}
              onContextMenu={(event) => {
                event.preventDefault();
                setMenu({ x: event.clientX, y: event.clientY, appId: app.id });
              }}
              className="flex flex-col items-center gap-1 rounded-lg border border-white/8 bg-white/[0.03] px-1 py-2 text-center transition-colors hover:border-white/20 hover:bg-white/[0.07]"
            >
              <Icon className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
              <span className="w-full truncate text-[9px] text-ink-secondary">{app.label}</span>
            </Link>
          );
        })}
      </div>
      {menu ? (
        <ContextMenu
          context="shortcut"
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          actions={{
            open: () => {
              const app = shortcutApp(menu.appId);
              if (app) navigate(app.to);
            },
            pin: () => {
              const current = Array.isArray(instance.config.apps) ? (instance.config.apps as string[]) : configured;
              const next = [menu.appId, ...current.filter((id) => id !== menu.appId)];
              useWidgetStore.getState().configureWidget(instance.id, { apps: next });
            },
            hide: () => {
              const current = Array.isArray(instance.config.apps) ? (instance.config.apps as string[]) : configured;
              useWidgetStore.getState().configureWidget(instance.id, { apps: current.filter((id) => id !== menu.appId) });
            },
          }}
        />
      ) : null}
    </>
  );
}

// --- Panneau de configuration ----------------------------------------------

function WidgetConfigPanel({ instance, meta }: { instance: WidgetInstance; meta: WidgetMeta }) {
  const configureWidget = useWidgetStore((state) => state.configureWidget);
  const [city, setCity] = useState(typeof instance.config.city === 'string' ? instance.config.city : '');
  const [minutes, setMinutes] = useState(() => {
    const seconds = typeof instance.config.seconds === 'number' ? instance.config.seconds : 300;
    return Math.max(1, Math.round(seconds / 60));
  });
  const [folderName, setFolderName] = useState('');
  const [folderSelection, setFolderSelection] = useState<string[]>([]);

  if (instance.type === 'clock') {
    return (
      <div className="space-y-2 text-xs">
        <label className="flex items-center justify-between gap-2">
          <span className="text-ink-secondary">Format</span>
          <select
            value={instance.config.format === '12h' ? '12h' : '24h'}
            onChange={(event) => configureWidget(instance.id, { format: event.target.value })}
            className="rounded-md border border-white/12 bg-base px-2 py-1 text-xs text-ink-primary"
            aria-label="Format de l’horloge"
          >
            <option value="24h">24 heures</option>
            <option value="12h">12 heures</option>
          </select>
        </label>
        <label className="flex items-center justify-between gap-2">
          <span className="text-ink-secondary">Afficher la date</span>
          <input
            type="checkbox"
            checked={instance.config.showDate !== false}
            onChange={(event) => configureWidget(instance.id, { showDate: event.target.checked })}
            className="h-4 w-4 accent-[var(--accent-primary)]"
          />
        </label>
      </div>
    );
  }
  if (instance.type === 'weather') {
    return (
      <div className="space-y-2 text-xs">
        <label className="block">
          <span className="mb-1 block text-ink-secondary">Ville</span>
          <input
            value={city}
            onChange={(event) => setCity(event.target.value)}
            placeholder="Ex. Lyon"
            aria-label="Ville pour la météo"
            className="w-full rounded-md border border-white/12 bg-black/20 px-2 py-1.5 text-xs text-ink-primary outline-none focus:border-accent/60"
          />
        </label>
        <button
          type="button"
          onClick={() => configureWidget(instance.id, { city: city.trim() })}
          className="rounded-md bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-contrast"
        >
          Enregistrer la ville
        </button>
      </div>
    );
  }
  if (instance.type === 'timer') {
    return (
      <div className="space-y-2 text-xs">
        <label className="block">
          <span className="mb-1 block text-ink-secondary">Durée (minutes)</span>
          <input
            type="number"
            min={1}
            max={1440}
            value={minutes}
            onChange={(event) => setMinutes(Math.max(1, Math.min(1440, Number(event.target.value) || 1)))}
            aria-label="Durée du minuteur en minutes"
            className="w-full rounded-md border border-white/12 bg-black/20 px-2 py-1.5 text-xs text-ink-primary outline-none focus:border-accent/60"
          />
        </label>
        <button
          type="button"
          onClick={() =>
            configureWidget(instance.id, {
              seconds: minutes * 60,
              remaining: minutes * 60,
              running: false,
              endsAt: null,
              notified: false,
            })
          }
          className="rounded-md bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-contrast"
        >
          Régler le minuteur
        </button>
      </div>
    );
  }
  if (instance.type === 'shortcuts') {
    const current = Array.isArray(instance.config.apps)
      ? (instance.config.apps as string[])
      : ['library', 'catalog', 'downloads', 'scanner'];
    const folders = (Array.isArray(instance.config.folders) ? instance.config.folders : [])
      .filter(
        (entry): entry is { name: string; apps: unknown[] } =>
          Boolean(entry) &&
          typeof entry === 'object' &&
          !Array.isArray(entry) &&
          typeof (entry as { name?: unknown }).name === 'string' &&
          Array.isArray((entry as { apps?: unknown }).apps),
      )
      .map((entry) => ({
        name: entry.name.trim().slice(0, 30) || 'Dossier',
        apps: entry.apps.filter(
          (id): id is string => typeof id === 'string' && current.includes(id),
        ),
      }))
      .filter((entry) => entry.apps.length >= 2);
    return (
      <div className="space-y-2 text-[11px]">
        <div className="grid max-h-40 grid-cols-2 gap-1 overflow-y-auto">
          {SHORTCUT_APPS.map((app) => (
            <label key={app.id} className="flex items-center gap-1.5 text-ink-secondary">
              <input
                type="checkbox"
                checked={current.includes(app.id)}
                onChange={() =>
                  configureWidget(instance.id, {
                    apps: current.includes(app.id)
                      ? current.filter((id) => id !== app.id)
                      : [...current, app.id],
                  })
                }
                className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
              />
              {app.label}
            </label>
          ))}
        </div>
        <div className="space-y-1.5 border-t border-white/10 pt-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
            Dossiers d’applications
          </p>
          {folders.length > 0 ? (
            <ul className="space-y-1">
              {folders.map((folder) => (
                <li
                  key={folder.name}
                  className="flex items-center justify-between gap-2 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1"
                >
                  <span className="min-w-0 truncate text-ink-secondary">
                    {folder.name} · {folder.apps.length} applications
                  </span>
                  <button
                    type="button"
                    aria-label={`Supprimer le dossier ${folder.name}`}
                    onClick={() =>
                      configureWidget(instance.id, {
                        folders: folders.filter((entry) => entry.name !== folder.name),
                      })
                    }
                    className="rounded p-0.5 text-ink-muted hover:text-rose-100"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[10px] text-ink-muted">
              Aucun dossier. Regroupe au moins deux applications : l’icône affichera le logo de
              l’application principale avec un minuscule indicateur de dossier.
            </p>
          )}
          {current.length >= 2 ? (
            <>
              <div className="flex flex-wrap gap-1.5">
                {current.map((id) => {
                  const app = shortcutApp(id);
                  if (!app) return null;
                  const checked = folderSelection.includes(id);
                  return (
                    <label
                      key={id}
                      className="inline-flex items-center gap-1 rounded-md border border-white/10 px-1.5 py-1 text-[10px] text-ink-secondary"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        aria-label={`Inclure ${app.label} dans le dossier`}
                        onChange={() =>
                          setFolderSelection((selection) =>
                            checked ? selection.filter((item) => item !== id) : [...selection, id],
                          )
                        }
                        className="h-3 w-3 accent-[var(--accent-primary)]"
                      />
                      {app.label}
                    </label>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-end gap-1.5">
                <label className="min-w-[8rem] flex-1">
                  <span className="mb-1 block text-[10px] text-ink-muted">Nom du dossier</span>
                  <input
                    type="text"
                    value={folderName}
                    maxLength={30}
                    aria-label="Nom du dossier d’applications"
                    placeholder="Ex. Jeux"
                    onChange={(event) => setFolderName(event.target.value)}
                    className="w-full rounded-md border border-white/12 bg-black/20 px-2 py-1.5 text-[11px] text-ink-primary outline-none focus:border-accent/60"
                  />
                </label>
                <button
                  type="button"
                  disabled={folderSelection.length < 2}
                  onClick={() => {
                    const selectedApps = current.filter((id) => folderSelection.includes(id));
                    if (selectedApps.length < 2) return;
                    const label = folderName.trim().slice(0, 30) || `Dossier ${folders.length + 1}`;
                    const nextFolders = folders
                      .map((folder) => ({
                        ...folder,
                        apps: folder.apps.filter((id) => !selectedApps.includes(id)),
                      }))
                      .filter((folder) => folder.apps.length >= 2 && folder.name !== label);
                    nextFolders.push({ name: label, apps: selectedApps });
                    configureWidget(instance.id, { folders: nextFolders, apps: current });
                    setFolderName('');
                    setFolderSelection([]);
                  }}
                  className="rounded-md bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-accent-contrast hover:opacity-90 disabled:opacity-40"
                >
                  Créer le dossier
                </button>
              </div>
              {folderSelection.length < 2 ? (
                <p className="text-[10px] text-ink-muted">Sélectionne au moins deux applications.</p>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    );
  }
  return <p className="text-[11px] text-ink-muted">Aucune option pour {meta.name}.</p>;
}

// --- Carte widget ----------------------------------------------------------

function WidgetContent({ instance, meta }: { instance: WidgetInstance; meta: WidgetMeta }) {
  if (meta.community) {
    const manifest = useWidgetStore.getState().community.find((item) => `community:${item.id}` === instance.type);
    return manifest ? <CommunityWidgetFrame manifest={manifest} /> : null;
  }
  switch (instance.type) {
    case 'clock':
      return <ClockContent instance={instance} />;
    case 'calendar':
      return <CalendarContent />;
    case 'quickNotes':
      return <QuickNotesContent instance={instance} />;
    case 'weather':
      return <WeatherContent instance={instance} />;
    case 'timer':
      return <TimerContent instance={instance} />;
    case 'stopwatch':
      return <StopwatchContent instance={instance} />;
    case 'gameStats':
      return <GameStatsContent />;
    case 'downloads':
      return <DownloadsContent />;
    case 'friends':
      return <FriendsContent />;
    case 'system':
      return <SystemContent />;
    case 'shortcuts':
      return <ShortcutsContent instance={instance} />;
    default:
      return null;
  }
}

export function WidgetCard({
  instance,
  meta,
  index,
  total,
  onDragStart,
  onDrop,
}: {
  instance: WidgetInstance;
  meta: WidgetMeta;
  index: number;
  total: number;
  onDragStart?: () => void;
  onDrop?: () => void;
}) {
  const removeWidget = useWidgetStore((state) => state.removeWidget);
  const moveWidget = useWidgetStore((state) => state.moveWidget);
  const resizeWidget = useWidgetStore((state) => state.resizeWidget);
  const toggleCollapse = useWidgetStore((state) => state.toggleCollapse);
  const [configOpen, setConfigOpen] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const Icon = builtinWidget(instance.type)?.icon ?? Puzzle;

  const actions: Record<string, () => void> = {
    collapse: () => toggleCollapse(instance.id),
    moveBack: () => moveWidget(instance.id, 'back'),
    moveForward: () => moveWidget(instance.id, 'forward'),
    resizeUp: () => resizeWidget(instance.id, 1, 1),
    resizeDown: () => resizeWidget(instance.id, -1, -1),
    remove: () => removeWidget(instance.id),
  };
  if (meta.configurable) actions.configure = () => setConfigOpen((value) => !value);

  return (
    <article
      data-widget-id={instance.id}
      data-widget-type={instance.type}
      aria-label={`Widget ${meta.name}`}
      draggable
      onDragStart={(event) => {
        event.dataTransfer?.setData('text/plain', instance.id);
        triggerHaptic('selection');
        onDragStart?.();
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        triggerHaptic('light');
        onDrop?.();
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        setMenu({ x: event.clientX, y: event.clientY });
      }}
      style={{ gridColumn: `span ${instance.w} / span ${instance.w}` }}
      className="widget-card liquid-glass-panel flex min-w-0 flex-col rounded-2xl border border-white/10 bg-white/[0.035] p-3"
    >
      <header className="flex items-center gap-1.5">
        <Icon className="h-3.5 w-3.5 shrink-0 text-accent" strokeWidth={1.8} aria-hidden="true" />
        <h3 className="min-w-0 flex-1 truncate text-xs font-semibold text-ink-primary">{meta.name}</h3>
        {meta.community ? (
          <span className="rounded border border-white/12 px-1 py-0.5 text-[9px] text-ink-muted">Communauté</span>
        ) : null}
        <div className="flex shrink-0 items-center gap-0.5">
          {meta.configurable ? (
            <button
              type="button"
              onClick={() => setConfigOpen((value) => !value)}
              aria-label={`Configurer ${meta.name}`}
              aria-pressed={configOpen}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-muted hover:bg-white/[0.08] hover:text-ink-primary"
            >
              <Settings2 className="h-3 w-3" aria-hidden="true" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => toggleCollapse(instance.id)}
            aria-label={instance.collapsed ? `Déplier ${meta.name}` : `Réduire ${meta.name}`}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-muted hover:bg-white/[0.08] hover:text-ink-primary"
          >
            {instance.collapsed ? <ChevronsDown className="h-3 w-3" aria-hidden="true" /> : <ChevronsUp className="h-3 w-3" aria-hidden="true" />}
          </button>
          <button
            type="button"
            disabled={index === 0}
            onClick={() => moveWidget(instance.id, 'back')}
            aria-label={`Déplacer ${meta.name} avant`}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-muted hover:bg-white/[0.08] hover:text-ink-primary disabled:opacity-30"
          >
            <ChevronLeft className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            onClick={() => moveWidget(instance.id, 'forward')}
            aria-label={`Déplacer ${meta.name} après`}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-muted hover:bg-white/[0.08] hover:text-ink-primary disabled:opacity-30"
          >
            <ChevronRight className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => resizeWidget(instance.id, -1, -1)}
            aria-label={`Réduire la taille de ${meta.name}`}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-muted hover:bg-white/[0.08] hover:text-ink-primary"
          >
            <Minimize2 className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => resizeWidget(instance.id, 1, 1)}
            aria-label={`Agrandir ${meta.name}`}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-muted hover:bg-white/[0.08] hover:text-ink-primary"
          >
            <Maximize2 className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => removeWidget(instance.id)}
            aria-label={`Supprimer ${meta.name}`}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-muted hover:bg-rose-300/10 hover:text-rose-200"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      </header>
      {!instance.collapsed ? (
        <div className="mt-2 min-h-0 flex-1">
          {configOpen ? <WidgetConfigPanel instance={instance} meta={meta} /> : <WidgetContent instance={instance} meta={meta} />}
        </div>
      ) : null}
      {menu ? (
        <ContextMenu context="widget" x={menu.x} y={menu.y} onClose={() => setMenu(null)} actions={actions} />
      ) : null}
    </article>
  );
}

/** Tableau de widgets personnalisable (accueil et page Widgets). */
export function WidgetBoard({ showPicker = true }: { showPicker?: boolean }) {
  const instances = useWidgetStore((state) => state.instances);
  const community = useWidgetStore((state) => state.community);
  const addWidget = useWidgetStore((state) => state.addWidget);
  const reorderWidgets = useWidgetStore((state) => state.reorderWidgets);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);

  const liteActive = useLiteActive();
  const presentTypes = useMemo(() => new Set(instances.map((instance) => instance.type)), [instances]);
  const allCards = instances
    .map((instance) => ({ instance, meta: widgetMeta(instance.type, community) }))
    .filter((entry): entry is { instance: WidgetInstance; meta: WidgetMeta } => entry.meta !== null);
  // Mode Lite : les widgets secondaires (priorité basse) sont suspendus.
  const suspended = liteActive ? allCards.filter((entry) => entry.meta.priority === 'low') : [];
  const cards = liteActive ? allCards.filter((entry) => entry.meta.priority !== 'low') : allCards;

  return (
    <section data-testid="widget-board" aria-label="Widgets de l’accueil">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold tracking-tight text-ink-primary">Widgets</h2>
        <div className="flex items-center gap-1.5">
          {showPicker ? (
            <button
              type="button"
              onClick={() => setPickerOpen((value) => !value)}
              aria-expanded={pickerOpen}
              className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Ajouter un widget
            </button>
          ) : null}
          <Link
            to="/widgets"
            className="rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
          >
            Gérer
          </Link>
        </div>
      </div>

      {pickerOpen ? (
        <div data-testid="widget-picker" className="mb-3 grid gap-1.5 rounded-xl border border-white/10 bg-black/20 p-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {BUILTIN_WIDGETS.map((widget) => {
            const Icon = widget.icon;
            const already = SINGLE_INSTANCE.has(widget.type) && presentTypes.has(widget.type);
            return (
              <button
                key={widget.type}
                type="button"
                disabled={already}
                onClick={() => {
                  addWidget(widget.type);
                  setPickerOpen(false);
                }}
                className="flex items-start gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-left transition-colors hover:border-white/20 hover:bg-white/[0.07] disabled:opacity-40"
              >
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={1.8} aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-xs font-medium text-ink-primary">{widget.name}</span>
                  <span className="block text-[10px] leading-snug text-ink-muted">{already ? 'Déjà ajouté' : widget.description}</span>
                </span>
              </button>
            );
          })}
          {community.map((manifest) => {
            const type = `community:${manifest.id}`;
            return (
              <button
                key={type}
                type="button"
                onClick={() => {
                  addWidget(type);
                  setPickerOpen(false);
                }}
                className="flex items-start gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-left transition-colors hover:border-white/20 hover:bg-white/[0.07]"
              >
                <Puzzle className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={1.8} aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-xs font-medium text-ink-primary">{manifest.name}</span>
                  <span className="block text-[10px] leading-snug text-ink-muted">Widget communautaire · {manifest.author}</span>
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {suspended.length > 0 ? (
        <p
          data-testid="lite-widgets-suspended"
          className="mb-2 rounded-lg border border-emerald-300/25 bg-emerald-300/[0.06] px-2.5 py-1.5 text-[11px] text-emerald-100"
        >
          Mode Lite : {suspended.length} widget{suspended.length > 1 ? 's' : ''} secondaire{suspended.length > 1 ? 's' : ''} suspendu{suspended.length > 1 ? 's' : ''} ({suspended.map((entry) => entry.meta.name).join(', ')}).
        </p>
      ) : null}

      {cards.length === 0 && suspended.length === 0 ? (
        <p className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-4 text-xs text-ink-muted">
          Aucun widget sur l’accueil. Ajoute une horloge, des notes rapides, un minuteur ou un widget communautaire.
        </p>
      ) : null}
      {cards.length > 0 ? (
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {cards.map(({ instance, meta }, index) => (
            <WidgetCard
              key={instance.id}
              instance={instance}
              meta={meta}
              index={index}
              total={cards.length}
              onDragStart={() => setDraggedId(instance.id)}
              onDrop={() => {
                if (draggedId) reorderWidgets(draggedId, instance.id);
                setDraggedId(null);
              }}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}
