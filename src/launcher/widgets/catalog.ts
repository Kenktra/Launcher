import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  AppWindow,
  CalendarDays,
  Clock,
  CloudSun,
  Download,
  Gamepad2,
  Hourglass,
  Info,
  NotebookPen,
  Timer,
  Users,
} from 'lucide-react';

export type WidgetPriority = 'essential' | 'normal' | 'low';
export type WidgetCategory = 'Temps' | 'Productivité' | 'Jeux' | 'Système' | 'Communauté';

export interface BuiltinWidgetDefinition {
  type: string;
  name: string;
  description: string;
  category: WidgetCategory;
  icon: LucideIcon;
  defaultSize: { w: number; h: number };
  minSize: { w: number; h: number };
  priority: WidgetPriority;
  configurable: boolean;
}

export const BUILTIN_WIDGETS: BuiltinWidgetDefinition[] = [
  {
    type: 'clock',
    name: 'Horloge',
    description: 'Heure locale et date du jour.',
    category: 'Temps',
    icon: Clock,
    defaultSize: { w: 2, h: 1 },
    minSize: { w: 1, h: 1 },
    priority: 'normal',
    configurable: true,
  },
  {
    type: 'calendar',
    name: 'Calendrier',
    description: 'Mois en cours, jour actuel mis en avant.',
    category: 'Temps',
    icon: CalendarDays,
    defaultSize: { w: 2, h: 2 },
    minSize: { w: 2, h: 2 },
    priority: 'low',
    configurable: false,
  },
  {
    type: 'quickNotes',
    name: 'Notes rapides',
    description: 'Bloc-notes local, enregistré sur cet appareil.',
    category: 'Productivité',
    icon: NotebookPen,
    defaultSize: { w: 2, h: 2 },
    minSize: { w: 1, h: 1 },
    priority: 'normal',
    configurable: false,
  },
  {
    type: 'weather',
    name: 'Météo',
    description: 'Météo réelle via Open-Meteo quand une ville est indiquée et que l’appareil est en ligne.',
    category: 'Temps',
    icon: CloudSun,
    defaultSize: { w: 2, h: 1 },
    minSize: { w: 1, h: 1 },
    priority: 'low',
    configurable: true,
  },
  {
    type: 'timer',
    name: 'Minuteur',
    description: 'Compte à rebours avec notification à la fin.',
    category: 'Temps',
    icon: Timer,
    defaultSize: { w: 2, h: 1 },
    minSize: { w: 1, h: 1 },
    priority: 'normal',
    configurable: true,
  },
  {
    type: 'stopwatch',
    name: 'Chronomètre',
    description: 'Chronomètre avec tours et remise à zéro.',
    category: 'Temps',
    icon: Hourglass,
    defaultSize: { w: 2, h: 1 },
    minSize: { w: 1, h: 1 },
    priority: 'normal',
    configurable: false,
  },
  {
    type: 'gameStats',
    name: 'Statistiques de jeu',
    description: 'Jeux, favoris et temps de jeu réels de cet appareil.',
    category: 'Jeux',
    icon: Gamepad2,
    defaultSize: { w: 2, h: 1 },
    minSize: { w: 1, h: 1 },
    priority: 'normal',
    configurable: false,
  },
  {
    type: 'downloads',
    name: 'Suivi des téléchargements',
    description: 'Jeux installés sur cet appareil et ajouts récents.',
    category: 'Jeux',
    icon: Download,
    defaultSize: { w: 2, h: 1 },
    minSize: { w: 1, h: 1 },
    priority: 'normal',
    configurable: false,
  },
  {
    type: 'friends',
    name: 'Activité des amis',
    description: 'Demandes d’amis et activité récente de la communauté locale.',
    category: 'Communauté',
    icon: Users,
    defaultSize: { w: 2, h: 2 },
    minSize: { w: 1, h: 1 },
    priority: 'low',
    configurable: false,
  },
  {
    type: 'system',
    name: 'Informations système',
    description: 'Plateforme, appareil, connexion et état du mode Lite.',
    category: 'Système',
    icon: Info,
    defaultSize: { w: 2, h: 1 },
    minSize: { w: 1, h: 1 },
    priority: 'low',
    configurable: false,
  },
  {
    type: 'shortcuts',
    name: 'Raccourcis vers les applications',
    description: 'Accès rapide aux espaces Onyx Boot, avec dossiers.',
    category: 'Productivité',
    icon: AppWindow,
    defaultSize: { w: 2, h: 1 },
    minSize: { w: 1, h: 1 },
    priority: 'normal',
    configurable: true,
  },
];

export const BUILTIN_WIDGET_TYPES = new Set(BUILTIN_WIDGETS.map((widget) => widget.type));

export function builtinWidget(type: string): BuiltinWidgetDefinition | undefined {
  return BUILTIN_WIDGETS.find((widget) => widget.type === type);
}

export interface ShortcutApp {
  id: string;
  label: string;
  to: string;
  icon: LucideIcon;
  hint: string;
}

export const SHORTCUT_APPS: ShortcutApp[] = [
  { id: 'home', label: 'Accueil', to: '/', icon: Activity, hint: 'Point de départ' },
  { id: 'library', label: 'Bibliothèque', to: '/library', icon: Gamepad2, hint: 'Tes jeux' },
  { id: 'catalog', label: 'Catalogue', to: '/catalog', icon: AppWindow, hint: 'Découvrir' },
  { id: 'downloads', label: 'Téléchargements', to: '/downloads', icon: Download, hint: 'Installés' },
  { id: 'scanner', label: 'Scanner', to: '/scanner', icon: AppWindow, hint: 'Analyser' },
  { id: 'publish', label: 'Publier', to: '/publish', icon: AppWindow, hint: 'Assistant' },
  { id: 'dlcs', label: 'DLC', to: '/dlcs', icon: AppWindow, hint: 'Contenus' },
  { id: 'presets', label: 'Presets', to: '/presets', icon: AppWindow, hint: 'Partager' },
  { id: 'widgets', label: 'Widgets', to: '/widgets', icon: AppWindow, hint: 'Personnaliser' },
  { id: 'profiles', label: 'Profils', to: '/profiles', icon: AppWindow, hint: 'Modes' },
  { id: 'themes', label: 'Thèmes', to: '/themes', icon: AppWindow, hint: 'Éditeur' },
  { id: 'shop', label: 'Boutique', to: '/shop', icon: AppWindow, hint: 'Communauté' },
  { id: 'notifications', label: 'Notifications', to: '/notifications', icon: AppWindow, hint: 'Centre' },
  { id: 'settings', label: 'Réglages', to: '/settings', icon: AppWindow, hint: 'Options' },
];

export function shortcutApp(id: string): ShortcutApp | undefined {
  return SHORTCUT_APPS.find((app) => app.id === id);
}
