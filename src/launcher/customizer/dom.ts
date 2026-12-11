import {
  DEFAULT_ANIMATION_DELAY,
  DEFAULT_ANIMATION_INTENSITY,
  DEFAULT_CLICK_DURATION,
  DEFAULT_HOVER_DURATION,
  easingForAnimation,
  isElementAnimationId,
} from './animations';
import type { ElementOverride, Overrides } from './store';

export const EDITOR_BUTTON_SELECTOR = '[data-edit-id="launcher-modifier-button"]';
const STYLE_ID = 'launcher-custom-overrides';

const MEANINGFUL_SELECTOR = [
  'button',
  'a',
  'input',
  'select',
  'textarea',
  'label',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'li',
  'img',
  'section',
  'article',
  'header',
  'footer',
  'aside',
  'nav',
  'main',
  'form',
  'table',
  'thead',
  'tbody',
  'tr',
  'td',
  'th',
  '[role="button"]',
].join(', ');

export interface EditableTarget {
  key: string;
  element: Element;
  scope: Element;
}

export interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface ComputedElementInfo {
  backgroundColor: string;
  textColor: string;
  iconColor: string;
  borderColor: string;
  borderWidth: number;
  borderStyle: string;
  fontSize: number;
  padding: number;
  borderRadius: number;
  opacity: number;
  width: number;
  height: number;
}

function escapeAttribute(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function rectOf(element: Element): Rect {
  const rect = element.getBoundingClientRect();
  return { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
}

function scopeSelector(scope: Element): string | null {
  const gameId = scope.getAttribute('data-game-id');
  if (gameId) return `[data-game-id="${escapeAttribute(gameId)}"]`;
  const screen = scope.getAttribute('data-screen');
  if (screen) return `[data-screen="${escapeAttribute(screen)}"]`;
  const editId = scope.getAttribute('data-edit-id');
  if (editId) return `[data-edit-id="${escapeAttribute(editId)}"]`;
  return null;
}

function cssPathWithin(element: Element, scope: Element): string {
  const parts: string[] = [];
  let node: Element | null = element;
  while (node && node !== scope) {
    const parent: Element | null = node.parentElement;
    if (!parent) return '';
    const tag = node.tagName.toLowerCase();
    let index = 0;
    for (const sibling of Array.from(parent.children)) {
      if (sibling.tagName === node.tagName) {
        index += 1;
        if (sibling === node) break;
      }
    }
    parts.unshift(`${tag}:nth-of-type(${index})`);
    node = parent;
  }
  return node === scope ? parts.join(' > ') : '';
}

/** Trouve l'élément à modifier sous le curseur, avec une clé CSS stable. */
export function resolveEditableTarget(target: Element, deep = false): EditableTarget | null {
  if (target.closest('[data-editor-ui]')) return null;

  const special = target.closest('[data-edit-id]');
  if (special) {
    const editId = special.getAttribute('data-edit-id');
    if (!editId) return null;
    return {
      key: `[data-edit-id="${escapeAttribute(editId)}"]`,
      element: special,
      scope: special,
    };
  }

  const scope = target.closest('[data-game-id]') ?? target.closest('[data-screen]');
  if (!scope) return null;
  const base = scopeSelector(scope);
  if (!base) return null;

  let element: Element | null;
  if (deep) {
    element = target.tagName.toLowerCase() === 'svg' ? target : target.closest('svg') ?? target;
  } else {
    const candidate = target.closest(MEANINGFUL_SELECTOR);
    element = candidate && scope.contains(candidate) ? candidate : target;
  }
  if (!element || !scope.contains(element)) return null;
  if (element === scope) return { key: base, element, scope };
  const path = cssPathWithin(element, scope);
  if (!path) return null;
  return { key: `${base} > ${path}`, element, scope };
}

/** Clé CSS d'un élément précis, hors sélection de la souris. */
export function keyForElement(element: Element): string | null {
  const editId = element.getAttribute('data-edit-id');
  if (editId) return `[data-edit-id="${escapeAttribute(editId)}"]`;
  const scope = element.closest('[data-game-id]') ?? element.closest('[data-screen]');
  if (!scope) return null;
  const base = scopeSelector(scope);
  if (!base) return null;
  if (element === scope) return base;
  const path = cssPathWithin(element, scope);
  return path ? `${base} > ${path}` : null;
}

export function describeElement(element: Element): string {
  const editId = element.getAttribute('data-edit-id');
  if (editId === 'launcher-modifier-button') return 'Bouton « Modifier »';
  const tag = element.tagName.toLowerCase();
  const text = (element.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 46);
  const labels: Record<string, string> = {
    button: 'Bouton',
    a: 'Lien',
    h1: 'Titre',
    h2: 'Titre',
    h3: 'Titre',
    h4: 'Titre',
    h5: 'Titre',
    h6: 'Titre',
    p: 'Texte',
    span: 'Texte',
    label: 'Libellé',
    input: 'Champ',
    select: 'Menu',
    textarea: 'Zone de texte',
    img: 'Image',
    svg: 'Icône',
    section: 'Section',
    article: 'Bloc',
    header: 'En-tête',
    footer: 'Pied de page',
    aside: 'Panneau',
    nav: 'Navigation',
    main: 'Zone principale',
    form: 'Formulaire',
    div: 'Bloc',
    li: 'Élément de liste',
  };
  const label = labels[tag] ?? tag;
  return text ? `${label} · ${text}` : label;
}

function findTextNode(element: Element): Text | null {
  const direct = Array.from(element.childNodes).filter(
    (node): node is Text => node.nodeType === Node.TEXT_NODE && Boolean(node.nodeValue?.trim()),
  );
  if (direct.length === 1) return direct[0];
  if (element.children.length === 0 && element.childNodes.length === 1) {
    const node = element.firstChild;
    return node && node.nodeType === Node.TEXT_NODE ? (node as Text) : null;
  }
  return null;
}

export function isTextEditable(element: Element): boolean {
  return findTextNode(element) !== null;
}

export function textValueOf(element: Element): string {
  return (findTextNode(element)?.nodeValue ?? '').trim();
}

const originalTexts = new Map<string, Map<Text, string>>();

/** Applique les textes modifiés et remet le texte d'origine quand le thème change. */
export function applyTextOverrides(overrides: Overrides): void {
  const active = new Set<string>();
  for (const [selector, style] of Object.entries(overrides)) {
    if (style.text === undefined || style.text === null) continue;
    const elements = Array.from(document.querySelectorAll(selector));
    if (elements.length === 0) continue;
    let saved = originalTexts.get(selector);
    if (!saved) {
      saved = new Map();
      originalTexts.set(selector, saved);
    }
    let applied = false;
    for (const element of elements) {
      const node = findTextNode(element);
      if (!node) continue;
      if (!saved.has(node)) saved.set(node, node.nodeValue ?? '');
      if (node.nodeValue !== style.text) node.nodeValue = style.text;
      applied = true;
    }
    if (applied) active.add(selector);
  }
  for (const [selector, saved] of originalTexts) {
    if (active.has(selector)) {
      for (const node of saved.keys()) {
        if (!node.isConnected) saved.delete(node);
      }
      continue;
    }
    for (const [node, value] of saved) {
      if (node.isConnected) node.nodeValue = value;
    }
    originalTexts.delete(selector);
  }
}

function cssColorToHex(value: string): string {
  const match = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(value);
  if (match) {
    return `#${[match[1], match[2], match[3]]
      .map((channel) => Math.round(Number(channel)).toString(16).padStart(2, '0'))
      .join('')}`;
  }
  if (/^#[0-9a-f]{6}$/i.test(value)) return value;
  if (/^#[0-9a-f]{3}$/i.test(value)) {
    return `#${value
      .slice(1)
      .split('')
      .map((char) => char + char)
      .join('')}`;
  }
  return '#ffffff';
}

export function computedInfo(element: Element): ComputedElementInfo {
  const style = window.getComputedStyle(element);
  return {
    backgroundColor: cssColorToHex(style.backgroundColor),
    textColor: cssColorToHex(style.color),
    iconColor: cssColorToHex(style.color),
    borderColor: cssColorToHex(style.borderTopColor || style.borderColor),
    borderWidth: Number.parseFloat(style.borderTopWidth) || 0,
    borderStyle: style.borderTopStyle || 'none',
    fontSize: Number.parseFloat(style.fontSize) || 16,
    padding: Number.parseFloat(style.paddingTop) || 0,
    borderRadius: Number.parseFloat(style.borderTopLeftRadius) || 0,
    opacity: Math.round((Number.parseFloat(style.opacity) || 1) * 100),
    width: element.getBoundingClientRect().width,
    height: element.getBoundingClientRect().height,
  };
}

const SHADOWS: Record<string, string> = {
  none: 'none',
  soft: '0 8px 24px -12px rgba(0, 0, 0, 0.55)',
  strong: '0 18px 50px -18px rgba(0, 0, 0, 0.8)',
};

/**
 * Les règles réelles d’animation sont désactivées pendant l’édition et quand
 * une préférence de confort est active. Le préfixe est identique pour le
 * survol et le clic : la règle de clic, écrite après, gagne sur un élément
 * survolé.
 */
const LIVE_ANIMATION_PREFIX =
  'html:not(.ui-editor-active):not(.reduce-motion):not(.performance-mode)';

function clampNumber(value: number | null | undefined, min: number, max: number, fallback: number): number {
  if (value === null || value === undefined || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function animationRule(
  selector: string,
  trigger: 'hover' | 'click',
  animation: string | null | undefined,
  duration: number | null | undefined,
  intensity: number | null | undefined,
  delay: number | null | undefined,
  suffix: string,
): string | null {
  if (!isElementAnimationId(animation)) return null;
  const durationMs = clampNumber(
    duration,
    100,
    3000,
    trigger === 'hover' ? DEFAULT_HOVER_DURATION : DEFAULT_CLICK_DURATION,
  );
  const intensityPercent = clampNumber(
    intensity,
    0,
    100,
    DEFAULT_ANIMATION_INTENSITY,
  );
  if (intensityPercent === 0) return null;
  const delayMs = clampNumber(delay, 0, 2000, DEFAULT_ANIMATION_DELAY);
  const factor = intensityPercent / 100;
  const amplitude = intensityPercent / 80;
  const x = Math.round(10 * factor);
  const y = Math.round(15 * factor);
  const rotation = (6 * factor).toFixed(1);
  const scale = (0.1 * factor).toFixed(3);
  const negativeScale = (-0.1 * factor).toFixed(3);
  const blur = Math.round(2.5 * factor);
  const glow = Math.round(20 * factor);
  const hue = Math.round(55 * factor);
  const turn = Math.min(360, Math.round(360 * amplitude));
  const flash = (0.65 * amplitude).toFixed(3);
  const flashSoft = (0.45 * amplitude).toFixed(3);
  const brightness = (0.42 * amplitude).toFixed(3);
  const brightnessStrong = (0.8 * amplitude).toFixed(3);
  const easing = easingForAnimation(animation);
  return `${selector}${suffix} { animation:ui-anim-${animation} ${durationMs}ms var(--ui-anim-ease, cubic-bezier(0.22, 1, 0.36, 1)) ${delayMs}ms 1 !important; --ui-anim-ease:${easing}; --ui-a-x:${x}px; --ui-a-x-neg:${-x}px; --ui-a-y:${y}px; --ui-a-y-neg:${-y}px; --ui-a-rot:${rotation}deg; --ui-a-rot-neg:-${rotation}deg; --ui-a-scale:${scale}; --ui-a-scale-neg:${negativeScale}; --ui-a-blur:${blur}px; --ui-a-glow:${glow}px; --ui-a-hue:${hue}deg; --ui-a-turn:${turn}deg; --ui-a-flash:${flash}; --ui-a-flash-soft:${flashSoft}; --ui-a-brightness:${brightness}; --ui-a-brightness-strong:${brightnessStrong}; transform-origin:center; }`;
}

function declarationsFor(style: ElementOverride): string[] {
  const declarations: string[] = [];
  if (style.backgroundColor) declarations.push(`background:${style.backgroundColor}`);
  if (style.textColor) declarations.push(`color:${style.textColor}`);
  if (style.width !== null && style.width !== undefined) declarations.push(`width:${style.width}px`);
  if (style.height !== null && style.height !== undefined) declarations.push(`height:${style.height}px`);
  if (style.fontSize !== null && style.fontSize !== undefined) declarations.push(`font-size:${style.fontSize}px`);
  if (style.padding !== null && style.padding !== undefined) declarations.push(`padding:${style.padding}px`);

  if (style.borderStyle) declarations.push(`border-style:${style.borderStyle}`);
  else if (style.borderColor || (style.borderWidth !== null && style.borderWidth !== undefined)) {
    declarations.push('border-style:solid');
  }
  if (style.borderWidth !== null && style.borderWidth !== undefined) {
    declarations.push(`border-width:${style.borderWidth}px`);
  }
  if (style.borderColor) declarations.push(`border-color:${style.borderColor}`);
  if (style.borderRadius !== null && style.borderRadius !== undefined) {
    declarations.push(`border-radius:${style.borderRadius}px`);
  }

  if (style.shadow) declarations.push(`box-shadow:${SHADOWS[style.shadow] ?? 'none'}`);
  if (style.opacity !== null && style.opacity !== undefined) {
    declarations.push(`opacity:${Math.max(0, Math.min(100, style.opacity)) / 100}`);
  }
  if (style.zIndex !== null && style.zIndex !== undefined) declarations.push(`z-index:${style.zIndex}`);
  if ((style.offsetX ?? 0) !== 0 || (style.offsetY ?? 0) !== 0) {
    declarations.push(`translate:${style.offsetX ?? 0}px ${style.offsetY ?? 0}px`);
  }
  return declarations;
}

/** Écrit une feuille de style globale. Les composants React ne peuvent pas écraser ces règles. */
export function applyOverrideCss(overrides: Overrides): void {
  if (typeof document === 'undefined') return;
  let styleElement = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!styleElement) {
    styleElement = document.createElement('style');
    styleElement.id = STYLE_ID;
    document.head.appendChild(styleElement);
  }
  const rules: string[] = [];
  for (const [selector, style] of Object.entries(overrides)) {
    const declarations = declarationsFor(style);
    if (declarations.length > 0) {
      rules.push(`${selector} { ${declarations.join('; ')} !important; }`);
    }
    if (style.iconColor) {
      rules.push(`${selector} svg { color:${style.iconColor} !important; stroke:${style.iconColor} !important; }`);
    }
    const hoverAnimation = animationRule(
      selector,
      'hover',
      style.hoverAnimation,
      style.hoverDuration,
      style.hoverIntensity,
      style.hoverDelay,
      ':hover',
    );
    if (hoverAnimation) {
      rules.push(`${LIVE_ANIMATION_PREFIX} ${hoverAnimation}`);
      const test = animationRule(
        selector,
        'hover',
        style.hoverAnimation,
        style.hoverDuration,
        style.hoverIntensity,
        style.hoverDelay,
        '.ui-anim-test-hover',
      );
      if (test) rules.push(test);
    }
    const clickAnimation = animationRule(
      selector,
      'click',
      style.clickAnimation,
      style.clickDuration,
      style.clickIntensity,
      style.clickDelay,
      '.ui-click-playing',
    );
    if (clickAnimation) {
      // Écrit après le survol, avec le même préfixe : le clic gagne à spécificité égale.
      rules.push(`${LIVE_ANIMATION_PREFIX} ${clickAnimation}`);
      const test = animationRule(
        selector,
        'click',
        style.clickAnimation,
        style.clickDuration,
        style.clickIntensity,
        style.clickDelay,
        '.ui-anim-test-click',
      );
      if (test) rules.push(test);
    }
  }
  styleElement.textContent = rules.join('\n');
}
