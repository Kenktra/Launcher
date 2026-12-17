/**
 * Widgets communautaires : manifeste validé, environnement contrôlé.
 *
 * Un widget communautaire est du HTML/JS exécuté dans une iframe
 * `sandbox="allow-scripts"` (sans same-origin, sans réseau via CSP). Il ne
 * communique avec le launcher que par messages `postMessage` filtrés par
 * `WidgetBridge` : lecture du thème, stockage limité, notification autorisée.
 */

export const WIDGET_PERMISSIONS = ['theme:read', 'storage', 'time:read', 'notifications:post'] as const;
export type WidgetPermission = (typeof WIDGET_PERMISSIONS)[number];

export const COMMUNITY_WIDGET_FORMAT = 'onyx.widget';
export const COMMUNITY_WIDGET_VERSION = 1;
export const WIDGET_SOURCE_MAX = 20_000;
export const WIDGET_STORAGE_QUOTA = 16_384;
export const WIDGET_RATE_LIMIT = 40;
export const WIDGET_NOTIFY_LIMIT = 5;

export interface CommunityWidgetManifest {
  format: typeof COMMUNITY_WIDGET_FORMAT;
  version: number;
  id: string;
  name: string;
  author: string;
  description: string;
  versionTag: string;
  permissions: WidgetPermission[];
  source: string;
  defaultSize?: { w: number; h: number };
}

export interface WidgetValidationResult {
  ok: boolean;
  manifest?: CommunityWidgetManifest;
  errors: string[];
}

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{2,40}$/;
const SEMVER_PATTERN = /^\d+\.\d+\.\d+$/;

export function validateCommunityWidget(input: unknown): WidgetValidationResult {
  const errors: string[] = [];
  let raw: unknown = input;
  if (typeof input === 'string') {
    if (input.length > WIDGET_SOURCE_MAX * 2) {
      return { ok: false, errors: ['Paquet de widget trop volumineux (20 Ko de code maximum).'] };
    }
    try {
      raw = JSON.parse(input);
    } catch {
      return { ok: false, errors: ['JSON invalide : paquet de widget illisible.'] };
    }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['Le widget doit être un objet JSON.'] };
  }
  const value = raw as Record<string, unknown>;
  if (value.format !== COMMUNITY_WIDGET_FORMAT) errors.push('Format inconnu : « onyx.widget » attendu.');
  if (value.version !== COMMUNITY_WIDGET_VERSION) errors.push('Version de widget non prise en charge.');
  const id = typeof value.id === 'string' ? value.id.trim() : '';
  if (!ID_PATTERN.test(id)) errors.push('Identifiant invalide (minuscules, chiffres et tirets, 3 à 41 caractères).');
  const name = typeof value.name === 'string' ? value.name.trim() : '';
  if (!name || name.length > 60) errors.push('Nom obligatoire (60 caractères maximum).');
  const author = (typeof value.author === 'string' && value.author.trim()) || 'Anonyme';
  if (author.length > 60) errors.push('Nom d’auteur trop long.');
  const description = typeof value.description === 'string' ? value.description.trim() : '';
  if (description.length > 300) errors.push('Description trop longue (300 caractères maximum).');
  const versionTag = typeof value.versionTag === 'string' ? value.versionTag.trim() : '';
  if (!SEMVER_PATTERN.test(versionTag)) errors.push('Version du widget invalide (format x.y.z).');

  const permissions: WidgetPermission[] = [];
  if (value.permissions !== undefined) {
    if (!Array.isArray(value.permissions)) {
      errors.push('Les permissions doivent être une liste.');
    } else {
      for (const permission of value.permissions) {
        if (typeof permission !== 'string' || !WIDGET_PERMISSIONS.includes(permission as WidgetPermission)) {
          errors.push(`Permission inconnue refusée : ${String(permission)}.`);
        } else if (!permissions.includes(permission as WidgetPermission)) {
          permissions.push(permission as WidgetPermission);
        }
      }
    }
  }

  const source = typeof value.source === 'string' ? value.source : '';
  if (source.trim().length < 10) errors.push('Code du widget manquant.');
  if (source.length > WIDGET_SOURCE_MAX) errors.push('Code du widget trop long (20 000 caractères maximum).');
  if (/<script\b/i.test(source)) errors.push('Le code ne doit pas contenir de balise <script> : il est déjà exécuté dans son bac à sable.');

  let defaultSize: { w: number; h: number } | undefined;
  if (value.defaultSize && typeof value.defaultSize === 'object') {
    const size = value.defaultSize as { w?: unknown; h?: unknown };
    const w = typeof size.w === 'number' && Number.isFinite(size.w) ? Math.min(4, Math.max(1, Math.round(size.w))) : 2;
    const h = typeof size.h === 'number' && Number.isFinite(size.h) ? Math.min(4, Math.max(1, Math.round(size.h))) : 1;
    defaultSize = { w, h };
  }

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    errors: [],
    manifest: {
      format: COMMUNITY_WIDGET_FORMAT,
      version: COMMUNITY_WIDGET_VERSION,
      id,
      name,
      author,
      description,
      versionTag,
      permissions,
      source,
      defaultSize: defaultSize ?? { w: 2, h: 1 },
    },
  };
}

export interface WidgetThemePayload {
  accent: string;
  text: string;
  muted: string;
  surface: string;
  radius: number;
}

export interface WidgetBridgeReply {
  reply?: unknown;
  notify?: { title: string; body: string };
  error?: string;
}

/**
 * Filtre les messages d'un widget communautaire : permissions, quota de
 * stockage et limitation de débit. Aucun message n'est exécuté comme du code.
 */
export class WidgetBridge {
  private storage: Record<string, string> = {};
  private windowStart = 0;
  private messageCount = 0;
  private notifyWindowStart = 0;
  private notifyCount = 0;

  constructor(
    private readonly manifest: CommunityWidgetManifest,
    private readonly now: () => number = () => Date.now(),
  ) {}

  getStorage(): Record<string, string> {
    return { ...this.storage };
  }

  handle(data: unknown, sourceOk: boolean): WidgetBridgeReply {
    if (!sourceOk) return { error: 'source-refusee' };
    if (!data || typeof data !== 'object' || (data as { onnxWidget?: unknown }).onnxWidget !== true) {
      return { error: 'message-invalide' };
    }
    const time = this.now();
    if (time - this.windowStart > 1000) {
      this.windowStart = time;
      this.messageCount = 0;
    }
    this.messageCount += 1;
    if (this.messageCount > WIDGET_RATE_LIMIT) return { error: 'debit-depasse' };

    const message = data as { type?: unknown; key?: unknown; value?: unknown; text?: unknown };
    const has = (permission: WidgetPermission) => this.manifest.permissions.includes(permission);

    switch (message.type) {
      case 'ready':
        return { reply: { type: 'init', time: new Date(time).toISOString() } };
      case 'time:get':
        if (!has('time:read')) return { error: 'permission-refusee' };
        return { reply: { type: 'time', iso: new Date(time).toISOString() } };
      case 'storage:get': {
        if (!has('storage')) return { error: 'permission-refusee' };
        const key = typeof message.key === 'string' ? message.key.slice(0, 64) : '';
        return { reply: { type: 'storage', key, value: this.storage[key] ?? null } };
      }
      case 'storage:set': {
        if (!has('storage')) return { error: 'permission-refusee' };
        const key = typeof message.key === 'string' ? message.key.slice(0, 64) : '';
        const value = typeof message.value === 'string' ? message.value : '';
        if (!key) return { error: 'cle-invalide' };
        const next = { ...this.storage, [key]: value };
        const bytes = new TextEncoder().encode(JSON.stringify(next)).length;
        if (bytes > WIDGET_STORAGE_QUOTA) return { error: 'quota-depasse' };
        this.storage = next;
        return { reply: { type: 'storage:set', ok: true } };
      }
      case 'notifications:post': {
        if (!has('notifications:post')) return { error: 'permission-refusee' };
        if (time - this.notifyWindowStart > 60_000) {
          this.notifyWindowStart = time;
          this.notifyCount = 0;
        }
        this.notifyCount += 1;
        if (this.notifyCount > WIDGET_NOTIFY_LIMIT) return { error: 'debit-depasse' };
        const text = typeof message.text === 'string' ? message.text.trim().slice(0, 140) : '';
        if (!text) return { error: 'message-vide' };
        return { notify: { title: this.manifest.name, body: text } };
      }
      default:
        return { error: 'type-inconnu' };
    }
  }
}

/** Construit le document isolé du widget (CSP stricte, aucun réseau). */
export function buildWidgetSrcDoc(manifest: CommunityWidgetManifest, theme: WidgetThemePayload): string {
  const safeSource = manifest.source.replace(/<\/script/gi, '<\\/script');
  const permissions = JSON.stringify(manifest.permissions);
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; font-src 'none'; media-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'">
<style>
:root{color-scheme:dark light}
html,body{margin:0;height:100%;background:transparent;color:${theme.text};font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;font-size:13px}
body{padding:10px;box-sizing:border-box;overflow:hidden}
button{font:inherit;color:inherit;background:${theme.surface};border:1px solid ${theme.muted}55;border-radius:${Math.max(4, theme.radius - 4)}px;padding:4px 8px;cursor:pointer}
button:hover{border-color:${theme.accent}}
.accent{color:${theme.accent}}
.muted{color:${theme.muted}}
</style></head><body><div id="root"></div>
<script>
(function(){
  var PERMS = ${permissions};
  var pending = {};
  var seq = 0;
  function send(type, payload){
    return new Promise(function(resolve){
      var id = ++seq;
      pending[id] = resolve;
      parent.postMessage(Object.assign({onnxWidget:true, type:type, id:id}, payload||{}), '*');
    });
  }
  window.addEventListener('message', function(event){
    var data = event.data;
    if(!data || data.onnxWidget !== true) return;
    if(data.type === 'reply' && data.id && pending[data.id]){ pending[data.id](data.payload); delete pending[data.id]; }
    if(data.type === 'theme' && typeof window.OnyxWidgetOnTheme === 'function') window.OnyxWidgetOnTheme(data.theme);
  });
  window.OnyxWidget = {
    permissions: PERMS.slice(),
    getTheme: function(){ return send('theme:get'); },
    getTime: function(){ return send('time:get'); },
    storage: {
      get: function(key){ return send('storage:get', {key:String(key)}); },
      set: function(key, value){ return send('storage:set', {key:String(key), value:String(value)}); }
    },
    notify: function(text){ return send('notifications:post', {text:String(text)}); }
  };
  try {
    ${safeSource}
  } catch (error) {
    document.getElementById('root').innerHTML = '<p class="muted">Le widget a rencontré une erreur.</p>';
    parent.postMessage({onnxWidget:true, type:'error', message:String(error && error.message || error)}, '*');
  }
})();
</script></body></html>`;
}
