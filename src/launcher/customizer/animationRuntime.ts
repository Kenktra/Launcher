import {
  DEFAULT_ANIMATION_DELAY,
  DEFAULT_CLICK_DURATION,
  isElementAnimationId,
} from './animations';
import type { ElementOverride, Overrides } from './store';

const clickTimers = new WeakMap<Element, number>();
const previewTimers = new WeakMap<Element, Partial<Record<'hover' | 'click', number>>>();

function clamp(value: number | null | undefined, min: number, max: number, fallback: number): number {
  if (value === null || value === undefined || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function depthOf(element: Element): number {
  let depth = 0;
  let node: Element | null = element;
  while (node) {
    depth += 1;
    node = node.parentElement;
  }
  return depth;
}

function clickDuration(style: ElementOverride): number {
  return (
    clamp(style.clickDuration, 100, 3000, DEFAULT_CLICK_DURATION) +
    clamp(style.clickDelay, 0, 2000, DEFAULT_ANIMATION_DELAY)
  );
}

/**
 * Joue l’animation de clic configurée pour l’élément cliqué.
 * Le listener est posé une seule fois par page, hors mode édition.
 */
export function playElementClickAnimation(target: Element, overrides: Overrides): void {
  if (typeof window === 'undefined') return;
  if (document.documentElement.classList.contains('reduce-motion')) return;
  if (document.documentElement.classList.contains('performance-mode')) return;
  if (target.closest('[data-editor-ui]')) return;

  let best: { element: Element; style: ElementOverride; depth: number } | null = null;
  for (const [selector, style] of Object.entries(overrides)) {
    if (!isElementAnimationId(style.clickAnimation)) continue;
    let element: Element | null = null;
    try {
      element = target.closest(selector);
    } catch {
      element = null;
    }
    if (!element) continue;
    const depth = depthOf(element);
    if (!best || depth > best.depth) best = { element, style, depth };
  }
  if (!best) return;

  const selected = best;
  const previous = clickTimers.get(selected.element);
  if (previous) window.clearTimeout(previous);
  selected.element.classList.remove('ui-click-playing');
  void selected.element.getBoundingClientRect();
  selected.element.classList.add('ui-click-playing');
  const timer = window.setTimeout(() => {
    selected.element.classList.remove('ui-click-playing');
    clickTimers.delete(selected.element);
  }, clickDuration(selected.style) + 80);
  clickTimers.set(selected.element, timer);
}

/** Joue l’animation sélectionnée sur l’élément en cours d’édition. */
export function previewElementAnimation(
  element: Element,
  kind: 'hover' | 'click',
  duration: number,
  delay = 0,
): void {
  if (typeof window === 'undefined') return;
  if (document.documentElement.classList.contains('reduce-motion')) return;
  if (document.documentElement.classList.contains('performance-mode')) return;
  const className = kind === 'hover' ? 'ui-anim-test-hover' : 'ui-anim-test-click';
  const otherKind = kind === 'hover' ? 'click' : 'hover';
  const otherClass = kind === 'hover' ? 'ui-anim-test-click' : 'ui-anim-test-hover';
  const timers = previewTimers.get(element) ?? {};
  if (timers[kind]) window.clearTimeout(timers[kind]);
  if (timers[otherKind]) window.clearTimeout(timers[otherKind]);
  delete timers[otherKind];
  element.classList.remove(otherClass);
  element.classList.remove(className);
  void element.getBoundingClientRect();
  element.classList.add(className);
  const timer = window.setTimeout(
    () => {
      element.classList.remove(className);
      const current = previewTimers.get(element);
      if (current) {
        delete current[kind];
        if (Object.keys(current).length === 0) previewTimers.delete(element);
      }
    },
    clamp(duration, 100, 3000, 600) + clamp(delay, 0, 2000, 0) + 80,
  );
  timers[kind] = timer;
  previewTimers.set(element, timers);
}
