import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useLocation } from 'react-router-dom';
import { Check, Pencil, Redo2, RotateCcw, Undo2, X } from 'lucide-react';
import { useLauncherStore } from '@/launcher/store';
import { useEffectiveReducedMotion } from '@/launcher/useEffectiveReducedMotion';
import { useThemeStore } from '@/stores/themeStore';
import {
  EDITOR_BUTTON_SELECTOR,
  applyOverrideCss,
  applyTextOverrides,
  computedInfo,
  describeElement,
  isTextEditable,
  keyForElement,
  rectOf,
  resolveEditableTarget,
  textValueOf,
  type ComputedElementInfo,
  type EditableTarget,
  type Rect,
} from './dom';
import { AnimationEditorSection } from './AnimationEditorSection';
import {
  cancelJelly,
  playJellyPress,
  playJellyRelease,
  startJellyResize,
} from './jelly';
import { playElementClickAnimation, previewElementAnimation } from './animationRuntime';
import './elementAnimations.css';
import {
  useCustomizerStore,
  type BorderStyle,
  type ElementOverride,
  type ShadowPreset,
} from './store';

type ResizeDirection = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

interface DragState {
  kind: 'move' | 'resize';
  key: string;
  element: Element;
  startX: number;
  startY: number;
  startOffsetX: number;
  startOffsetY: number;
  rect: Rect;
  direction: ResizeDirection | null;
  alignX: number[];
  alignY: number[];
  historyPushed: boolean;
  moved: boolean;
}

const HANDLES: { direction: ResizeDirection; left: string; top: string; cursor: string }[] = [
  { direction: 'nw', left: '0%', top: '0%', cursor: 'nwse-resize' },
  { direction: 'n', left: '50%', top: '0%', cursor: 'ns-resize' },
  { direction: 'ne', left: '100%', top: '0%', cursor: 'nesw-resize' },
  { direction: 'e', left: '100%', top: '50%', cursor: 'ew-resize' },
  { direction: 'se', left: '100%', top: '100%', cursor: 'nwse-resize' },
  { direction: 's', left: '50%', top: '100%', cursor: 'ns-resize' },
  { direction: 'sw', left: '0%', top: '100%', cursor: 'nesw-resize' },
  { direction: 'w', left: '0%', top: '50%', cursor: 'ew-resize' },
];

function sameRect(left: Rect | null, right: Rect): boolean {
  if (!left) return false;
  return (
    Math.abs(left.top - right.top) < 0.5 &&
    Math.abs(left.left - right.left) < 0.5 &&
    Math.abs(left.width - right.width) < 0.5 &&
    Math.abs(left.height - right.height) < 0.5
  );
}

function collectAlignTargets(element: Element): { x: number[]; y: number[] } {
  const x: number[] = [window.innerWidth / 2];
  const y: number[] = [window.innerHeight / 2];
  const parent = element.parentElement;
  if (parent) {
    const rect = parent.getBoundingClientRect();
    x.push(rect.left, rect.left + rect.width / 2, rect.right);
    y.push(rect.top, rect.top + rect.height / 2, rect.bottom);
    const siblings = Array.from(parent.children).filter((child) => child !== element).slice(0, 36);
    for (const sibling of siblings) {
      const siblingRect = sibling.getBoundingClientRect();
      x.push(siblingRect.left, siblingRect.left + siblingRect.width / 2, siblingRect.right);
      y.push(siblingRect.top, siblingRect.top + siblingRect.height / 2, siblingRect.bottom);
    }
  }
  return { x, y };
}

function snapAxis(edges: number[], targets: number[], threshold = 6): { delta: number; line: number } | null {
  let best: { delta: number; line: number } | null = null;
  for (const target of targets) {
    for (const edge of edges) {
      const delta = target - edge;
      if (Math.abs(delta) <= threshold && (!best || Math.abs(delta) < Math.abs(best.delta))) {
        best = { delta, line: target };
      }
    }
  }
  return best;
}

function ColorField({
  label,
  value,
  changed,
  onChange,
  onClear,
}: {
  label: string;
  value: string;
  changed: boolean;
  onChange: (value: string) => void;
  onClear: () => void;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-ink-secondary">{label}</span>
        {changed ? (
          <button type="button" onClick={onClear} className="text-[10px] text-ink-muted hover:text-ink-primary">
            Auto
          </button>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-9 w-12 cursor-pointer rounded-lg border border-white/14 bg-black/20 p-1"
          aria-label={label}
        />
        <span className="font-mono text-[10px] text-ink-muted">{value}</span>
      </div>
    </div>
  );
}

function NumberField({
  label,
  value,
  placeholder,
  min,
  max,
  step,
  changed,
  onChange,
  onClear,
}: {
  label: string;
  value: number | null;
  placeholder: string;
  min?: number;
  max?: number;
  step?: number;
  changed: boolean;
  onChange: (value: number | null) => void;
  onClear: () => void;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-ink-secondary">{label}</span>
        {changed ? (
          <button type="button" onClick={onClear} className="text-[10px] text-ink-muted hover:text-ink-primary">
            Auto
          </button>
        ) : null}
      </div>
      <input
        type="number"
        value={value ?? ''}
        placeholder={placeholder}
        min={min}
        max={max}
        step={step}
        onChange={(event) => {
          const raw = event.target.value;
          onChange(raw === '' ? null : Number(raw));
        }}
        className="w-full rounded-lg border border-white/14 bg-black/20 px-2.5 py-1.5 text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
      />
    </div>
  );
}

export function VisualEditor() {
  const ready = useLauncherStore((state) => state.ready);
  const profile = useLauncherStore((state) => state.profile);
  const savedThemeId = useLauncherStore((state) => state.settings.themeId);
  const performanceMode = useLauncherStore((state) => state.settings.performanceMode);
  const accountKey = profile?.pseudo.toLowerCase() ?? 'device';

  const editing = useCustomizerStore((state) => state.editing);
  const draft = useCustomizerStore((state) => state.draft);
  const selectedKey = useCustomizerStore((state) => state.selectedKey);
  const account = useCustomizerStore((state) => state.accounts[state.activeAccount]);
  const undoLength = useCustomizerStore((state) => state.undoStack.length);
  const redoLength = useCustomizerStore((state) => state.redoStack.length);
  const syncAccount = useCustomizerStore((state) => state.syncAccount);
  const startEditing = useCustomizerStore((state) => state.startEditing);
  const cancelEditing = useCustomizerStore((state) => state.cancelEditing);
  const saveEditing = useCustomizerStore((state) => state.saveEditing);
  const selectElement = useCustomizerStore((state) => state.selectElement);
  const updateElement = useCustomizerStore((state) => state.updateElement);
  const resetElement = useCustomizerStore((state) => state.resetElement);
  const undo = useCustomizerStore((state) => state.undo);
  const redo = useCustomizerStore((state) => state.redo);
  const activeTheme = useThemeStore((state) => state.activeTheme);
  const jellyOn = useCustomizerStore((state) => state.jellyEnabled);
  const jellyIntensity = useCustomizerStore((state) => state.jellyIntensity);
  const jellySpeed = useCustomizerStore((state) => state.jellySpeed);
  const setJellyOn = useCustomizerStore((state) => state.setJellyEnabled);
  const setJellyIntensity = useCustomizerStore((state) => state.setJellyIntensity);
  const setJellySpeed = useCustomizerStore((state) => state.setJellySpeed);
  const reducedMotion = useEffectiveReducedMotion();
  const jellyEnabled = !reducedMotion && jellyOn && jellyIntensity > 0;
  const toggleJelly = () => {
    const next = !jellyOn;
    setJellyOn(next);
    if (next && jellyIntensity <= 0) setJellyIntensity(85);
  };

  const location = useLocation();
  const [selectedElement, setSelectedElement] = useState<Element | null>(null);
  const [selectedLabel, setSelectedLabel] = useState('');
  const [selectedRect, setSelectedRect] = useState<Rect | null>(null);
  const [hoverRect, setHoverRect] = useState<Rect | null>(null);
  const [hoverLabel, setHoverLabel] = useState('');
  const [guideX, setGuideX] = useState<number | null>(null);
  const [guideY, setGuideY] = useState<number | null>(null);
  const [info, setInfo] = useState<ComputedElementInfo | null>(null);
  const [textValue, setTextValue] = useState('');
  const [textSupported, setTextSupported] = useState(false);
  const [acceptOpen, setAcceptOpen] = useState(false);
  const [saveMode, setSaveMode] = useState<'update' | 'create'>('update');
  const [themeName, setThemeName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const resizeJellyRef = useRef<(() => void) | null>(null);
  const jellyFrozenRef = useRef(false);
  const jellyFreezeTokenRef = useRef(0);
  const dragAbortRef = useRef<AbortController | null>(null);
  const selectedElementRef = useRef<Element | null>(null);

  const activeOverrides = useMemo(() => {
    if (editing) return draft ?? {};
    if (!account) return {};
    const custom = account.customThemes.find((theme) => theme.id === account.selectedThemeId);
    return custom ? custom.overrides : account.baseOverrides[account.selectedThemeId] ?? {};
  }, [account, editing, draft]);

  const hasOverrides = Object.keys(activeOverrides).length > 0;
  const activeCustomTheme = account?.customThemes.find(
    (theme) => theme.id === account.selectedThemeId,
  );
  const currentThemeName = activeCustomTheme?.name ?? activeTheme.name;
  const customThemes = account?.customThemes ?? [];
  const selectedStyle: ElementOverride =
    (selectedKey && draft ? draft[selectedKey] : undefined) ?? {};

  useEffect(() => {
    if (ready) syncAccount(accountKey, savedThemeId);
  }, [ready, accountKey, savedThemeId, syncAccount]);

  useEffect(() => {
    applyOverrideCss(activeOverrides);
  }, [activeOverrides]);

  useEffect(() => {
    applyTextOverrides(activeOverrides);
  }, [activeOverrides]);

  useEffect(() => {
    // Sans surcharge de texte, aucun observateur n'est installé : le DOM de
    // l'application n'est plus surveillé en permanence.
    if (!hasOverrides) return;
    const root = document.getElementById('root');
    if (!root) return;
    let scheduled = false;
    const observer = new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      window.setTimeout(() => {
        scheduled = false;
        applyTextOverrides(activeOverrides);
      }, 0);
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [location.pathname, activeOverrides, hasOverrides]);

  useEffect(() => {
    const stopMotion = () => {
      resizeJellyRef.current?.();
      resizeJellyRef.current = null;
      jellyFreezeTokenRef.current += 1;
      jellyFrozenRef.current = false;
      dragRef.current = null;
      dragAbortRef.current?.abort();
      dragAbortRef.current = null;
    };
    document.documentElement.classList.toggle('ui-editor-active', editing);
    if (!editing) stopMotion();
    return () => {
      document.documentElement.classList.remove('ui-editor-active');
      stopMotion();
      if (selectedElementRef.current) cancelJelly(selectedElementRef.current);
    };
  }, [editing]);

  useEffect(() => {
    if (!editing || !selectedKey) {
      setSelectedElement(null);
      setSelectedRect(null);
      setInfo(null);
      return;
    }
    const element = document.querySelector(selectedKey);
    selectedElementRef.current = element;
    setSelectedElement(element);
    if (element) {
      setSelectedLabel(describeElement(element));
      setSelectedRect(rectOf(element));
      setInfo(computedInfo(element));
      setTextValue(textValueOf(element));
      setTextSupported(isTextEditable(element));
    }
  }, [editing, selectedKey, location.pathname]);

  useEffect(() => {
    if (!editing) return;
    let frame = 0;
    const schedule = (callback: () => void): number => {
      if (typeof window.requestAnimationFrame === 'function') {
        return window.requestAnimationFrame(callback);
      }
      return window.setTimeout(callback, 16);
    };
    const cancel = (id: number) => {
      if (typeof window.cancelAnimationFrame === 'function') window.cancelAnimationFrame(id);
      else window.clearTimeout(id);
    };
    const tick = () => {
      const key = useCustomizerStore.getState().selectedKey;
      if (key) {
        const element = document.querySelector(key);
        if (element) {
          selectedElementRef.current = element;
          if (!jellyFrozenRef.current) {
            const rect = rectOf(element);
            setSelectedRect((previous) => (sameRect(previous, rect) ? previous : rect));
          }
        }
      }
      frame = schedule(tick);
    };
    frame = schedule(tick);
    return () => cancel(frame);
  }, [editing]);

  useEffect(() => {
    if (!selectedElement || !selectedElement.isConnected) return;
    const timer = window.setTimeout(() => {
      if (selectedElement.isConnected) setInfo(computedInfo(selectedElement));
    }, 40);
    return () => window.clearTimeout(timer);
  }, [activeOverrides, selectedElement]);

  useEffect(() => {
    if (!editing) setAcceptOpen(false);
  }, [editing]);

  const pushHistoryOnce = useCallback(() => {
    const drag = dragRef.current;
    if (!drag || drag.historyPushed) return;
    useCustomizerStore.getState().pushHistory();
    drag.historyPushed = true;
  }, []);

  const unfreezeSelection = useCallback(() => {
    jellyFrozenRef.current = false;
    const element = selectedElementRef.current;
    if (element?.isConnected) setSelectedRect(rectOf(element));
  }, []);

  const beginJellyFreeze = useCallback(() => {
    jellyFreezeTokenRef.current += 1;
    jellyFrozenRef.current = true;
  }, []);

  const finishJellyFreeze = useCallback(
    (animation: Animation | null) => {
      const token = jellyFreezeTokenRef.current;
      const finish = () => {
        if (jellyFreezeTokenRef.current !== token) return;
        unfreezeSelection();
      };
      if (!animation) {
        finish();
        return;
      }
      animation.addEventListener('finish', finish, { once: true });
      animation.addEventListener('cancel', finish, { once: true });
    },
    [unfreezeSelection],
  );

  const onDragMove = useCallback((event: PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 3) return;
      drag.moved = true;
      pushHistoryOnce();
    }

    if (drag.kind === 'move') {
      let nextX = drag.startOffsetX + dx;
      let nextY = drag.startOffsetY + dy;
      if (event.shiftKey) {
        if (Math.abs(dx) >= Math.abs(dy)) nextY = drag.startOffsetY;
        else nextX = drag.startOffsetX;
      }
      const movedX = drag.rect.left + (nextX - drag.startOffsetX);
      const movedY = drag.rect.top + (nextY - drag.startOffsetY);
      const snapX = snapAxis(
        [movedX, movedX + drag.rect.width / 2, movedX + drag.rect.width],
        drag.alignX,
      );
      const snapY = snapAxis(
        [movedY, movedY + drag.rect.height / 2, movedY + drag.rect.height],
        drag.alignY,
      );
      if (snapX) {
        nextX += snapX.delta;
        setGuideX(snapX.line);
      } else {
        setGuideX(null);
      }
      if (snapY) {
        nextY += snapY.delta;
        setGuideY(snapY.line);
      } else {
        setGuideY(null);
      }
      setSelectedRect({
        top: drag.rect.top + (Math.round(nextY) - drag.startOffsetY),
        left: drag.rect.left + (Math.round(nextX) - drag.startOffsetX),
        width: drag.rect.width,
        height: drag.rect.height,
      });
      useCustomizerStore
        .getState()
        .updateElement(
          drag.key,
          { offsetX: Math.round(nextX), offsetY: Math.round(nextY) },
          { history: false },
        );
      return;
    }

    const direction = drag.direction ?? 'se';
    let width = drag.rect.width;
    let height = drag.rect.height;
    let offsetX = drag.startOffsetX;
    let offsetY = drag.startOffsetY;
    if (direction.includes('e')) width = Math.max(8, drag.rect.width + dx);
    if (direction.includes('w')) {
      width = Math.max(8, drag.rect.width - dx);
      offsetX = drag.startOffsetX + (drag.rect.width - width);
    }
    if (direction.includes('s')) height = Math.max(8, drag.rect.height + dy);
    if (direction.includes('n')) {
      height = Math.max(8, drag.rect.height - dy);
      offsetY = drag.startOffsetY + (drag.rect.height - height);
    }
    setSelectedRect({
      top: drag.rect.top + (Math.round(offsetY) - drag.startOffsetY),
      left: drag.rect.left + (Math.round(offsetX) - drag.startOffsetX),
      width: Math.round(width),
      height: Math.round(height),
    });
    useCustomizerStore
      .getState()
      .updateElement(
        drag.key,
        {
          width: Math.round(width),
          height: Math.round(height),
          offsetX: Math.round(offsetX),
          offsetY: Math.round(offsetY),
        },
        { history: false },
      );
  }, [pushHistoryOnce]);

  const onDragEnd = useCallback(
    (event?: PointerEvent) => {
      const drag = dragRef.current;
      const latest = useCustomizerStore.getState();
      dragRef.current = null;
      resizeJellyRef.current?.();
      resizeJellyRef.current = null;
      if (drag) {
        cancelJelly(drag.element);
        if (drag.element.isConnected) setSelectedRect(rectOf(drag.element));
      }
      setGuideX(null);
      setGuideY(null);
      dragAbortRef.current?.abort();
      dragAbortRef.current = null;
      let release: Animation | null = null;
      if (drag && jellyEnabled && latest.editing && event?.type !== 'pointercancel') {
        release = playJellyRelease(drag.element, {
          intensity: latest.jellyIntensity,
          speed: latest.jellySpeed,
        });
      }
      finishJellyFreeze(release);
    },
    [jellyEnabled, finishJellyFreeze],
  );

  const attachDragListeners = useCallback(() => {
    dragAbortRef.current?.abort();
    const controller = new AbortController();
    dragAbortRef.current = controller;
    window.addEventListener('pointermove', onDragMove, { signal: controller.signal });
    window.addEventListener('pointerup', onDragEnd, { signal: controller.signal });
    window.addEventListener('pointercancel', onDragEnd, { signal: controller.signal });
  }, [onDragMove, onDragEnd]);

  const selectTarget = useCallback((target: EditableTarget) => {
    useCustomizerStore.getState().selectElement(target.key);
    selectedElementRef.current = target.element;
    setSelectedElement(target.element);
    setSelectedLabel(describeElement(target.element));
    setSelectedRect(rectOf(target.element));
    setInfo(computedInfo(target.element));
    setTextValue(textValueOf(target.element));
    setTextSupported(isTextEditable(target.element));
    setHoverRect(null);
    setHoverLabel('');
  }, []);

  const beginDrag = useCallback(
    (event: PointerEvent, target: EditableTarget) => {
      const state = useCustomizerStore.getState();
      if (!state.draft) return;
      const style = state.draft[target.key] ?? {};
      const align = collectAlignTargets(target.element);
      dragRef.current = {
        kind: 'move',
        key: target.key,
        element: target.element,
        startX: event.clientX,
        startY: event.clientY,
        startOffsetX: style.offsetX ?? 0,
        startOffsetY: style.offsetY ?? 0,
        rect: rectOf(target.element),
        direction: null,
        alignX: align.x,
        alignY: align.y,
        historyPushed: false,
        moved: false,
      };
      attachDragListeners();
    },
    [attachDragListeners],
  );

  useEffect(() => {
    if (!editing) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const element = event.target instanceof Element ? event.target : null;
      if (!element || element.closest('[data-editor-ui]')) return;
      const target = resolveEditableTarget(element, event.altKey);
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      cancelJelly(target.element);
      selectTarget(target);
      beginDrag(event, target);
      if (jellyEnabled) {
        const state = useCustomizerStore.getState();
        const animation = playJellyPress(target.element, {
          intensity: state.jellyIntensity,
          speed: state.jellySpeed,
        });
        if (animation) beginJellyFreeze();
      }
    };
    const onClick = (event: MouseEvent) => {
      const element = event.target instanceof Element ? event.target : null;
      if (!element || element.closest('[data-editor-ui]')) return;
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('click', onClick, true);
    };
  }, [editing, selectTarget, beginDrag, jellyEnabled, beginJellyFreeze]);

  useEffect(() => {
    if (editing) return;
    const onClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target) playElementClickAnimation(target, activeOverrides);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [editing, activeOverrides]);

  useEffect(() => {
    if (!editing) return;
    const onPointerMove = (event: PointerEvent) => {
      if (dragRef.current) return;
      const element = event.target instanceof Element ? event.target : null;
      if (!element || element.closest('[data-editor-ui]')) {
        setHoverRect(null);
        setHoverLabel('');
        return;
      }
      const target = resolveEditableTarget(element);
      if (!target) {
        setHoverRect(null);
        setHoverLabel('');
        return;
      }
      setHoverRect(rectOf(target.element));
      setHoverLabel(describeElement(target.element));
    };
    document.addEventListener('pointermove', onPointerMove, true);
    return () => document.removeEventListener('pointermove', onPointerMove, true);
  }, [editing]);

  useEffect(() => {
    if (!editing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('[data-editor-ui]') || acceptOpen) return;
      const modifier = event.ctrlKey || event.metaKey;
      if (modifier && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (modifier && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        cancelEditing();
        return;
      }
      if (event.key.startsWith('Arrow') && selectedKey) {
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
        const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
        const current = useCustomizerStore.getState().draft?.[selectedKey] ?? {};
        updateElement(selectedKey, {
          offsetX: (current.offsetX ?? 0) + dx,
          offsetY: (current.offsetY ?? 0) + dy,
        });
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [editing, acceptOpen, selectedKey, redo, undo, cancelEditing, updateElement]);

  const update = (patch: ElementOverride) => {
    if (selectedKey) updateElement(selectedKey, patch);
  };

  const beginResize =
    (direction: ResizeDirection) => (event: ReactPointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      const state = useCustomizerStore.getState();
      if (!state.selectedKey || !state.draft) return;
      const element = document.querySelector(state.selectedKey);
      if (!element) return;
      cancelJelly(element);
      const style = state.draft[state.selectedKey] ?? {};
      const startRect = rectOf(element);
      dragRef.current = {
        kind: 'resize',
        key: state.selectedKey,
        element,
        startX: event.clientX,
        startY: event.clientY,
        startOffsetX: style.offsetX ?? 0,
        startOffsetY: style.offsetY ?? 0,
        rect: startRect,
        direction,
        alignX: [],
        alignY: [],
        historyPushed: false,
        moved: false,
      };
      attachDragListeners();
      if (jellyEnabled) {
        const latest = useCustomizerStore.getState();
        resizeJellyRef.current?.();
        resizeJellyRef.current = startJellyResize(element, {
          intensity: latest.jellyIntensity,
          speed: latest.jellySpeed,
        });
        beginJellyFreeze();
      }
    };

  const selectModifierButton = () => {
    const element = document.querySelector(EDITOR_BUTTON_SELECTOR);
    if (!element) return;
    cancelJelly(element);
    const key = keyForElement(element) ?? EDITOR_BUTTON_SELECTOR;
    selectTarget({ key, element, scope: element });
    if (jellyEnabled) {
      const latest = useCustomizerStore.getState();
      const animation = playJellyPress(element, {
        intensity: latest.jellyIntensity,
        speed: latest.jellySpeed,
      });
      if (animation) {
        beginJellyFreeze();
        finishJellyFreeze(animation);
      }
    }
  };

  const openAccept = () => {
    setSaveMode('update');
    setThemeName(`Mon thème ${customThemes.length + 1}`);
    setNameError(null);
    setAcceptOpen(true);
  };

  const confirmSave = () => {
    if (saveMode === 'create') {
      const cleanName = themeName.trim();
      if (!cleanName) {
        setNameError('Choisis un nom pour le thème.');
        return;
      }
      if (customThemes.some((theme) => theme.name.toLowerCase() === cleanName.toLowerCase())) {
        setNameError('Un thème porte déjà ce nom.');
        return;
      }
    }
    const saved = saveEditing(saveMode, themeName);
    if (!saved) {
      setNameError('Enregistrement impossible. Vérifie le nom du thème.');
      return;
    }
    setAcceptOpen(false);
  };

  return (
    <>
      <button
        type="button"
        data-edit-id="launcher-modifier-button"
        onClick={() => {
          if (!editing) startEditing();
        }}
        className="fixed bottom-5 right-5 z-[60] hidden h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-accent text-accent-contrast shadow-2xl transition-transform hover:scale-[1.05] sm:inline-flex"
        title="Modifier l’interface"
        aria-label="Modifier l’interface"
      >
        <Pencil className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
      </button>

      {editing && hoverRect && (!selectedRect || !sameRect(hoverRect, selectedRect)) ? (
        <div
          className="pointer-events-none fixed z-40 rounded-md border border-dashed border-white/50 bg-white/[0.04]"
          style={{
            top: hoverRect.top,
            left: hoverRect.left,
            width: hoverRect.width,
            height: hoverRect.height,
          }}
        >
          <span className="absolute -top-5 left-0 max-w-[16rem] truncate rounded bg-black/75 px-1.5 py-0.5 text-[10px] text-white/90">
            {hoverLabel}
          </span>
        </div>
      ) : null}

      {editing && selectedRect ? (
        <div
          className="pointer-events-none fixed z-50 rounded-md border-2 border-accent"
          style={{
            top: selectedRect.top,
            left: selectedRect.left,
            width: selectedRect.width,
            height: selectedRect.height,
          }}
        >
          <span className="absolute -top-6 left-0 max-w-[18rem] truncate rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-accent-contrast">
            {selectedLabel}
          </span>
          {HANDLES.map((handle) => (
            <div
              key={handle.direction}
              data-editor-ui
              onPointerDown={beginResize(handle.direction)}
              className="pointer-events-auto absolute h-2.5 w-2.5 rounded-sm border border-white bg-accent shadow"
              style={{
                left: handle.left,
                top: handle.top,
                transform: 'translate(-50%, -50%)',
                cursor: handle.cursor,
              }}
            />
          ))}
        </div>
      ) : null}

      {guideX !== null ? (
        <div
          className="pointer-events-none fixed inset-y-0 z-40 border-l border-dashed border-accent/80"
          style={{ left: guideX }}
        />
      ) : null}
      {guideY !== null ? (
        <div
          className="pointer-events-none fixed inset-x-0 z-40 border-t border-dashed border-accent/80"
          style={{ top: guideY }}
        />
      ) : null}

      {editing ? (
        <>
          <div data-editor-ui className="fixed inset-x-0 top-0 z-[80] flex justify-center px-3 pt-3">
            <div className="flex max-w-full flex-wrap items-center gap-1.5 rounded-xl border border-white/15 bg-black/75 p-1.5 shadow-2xl backdrop-blur-xl">
              <span className="px-2 text-[11px] font-semibold uppercase tracking-wide text-white/80">
                Éditeur
              </span>
              <button
                type="button"
                onClick={undo}
                disabled={undoLength === 0}
                title="Annuler (Ctrl+Z)"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-35"
              >
                <Undo2 className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={redo}
                disabled={redoLength === 0}
                title="Rétablir (Ctrl+Shift+Z)"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-35"
              >
                <Redo2 className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => selectedKey && resetElement(selectedKey)}
                disabled={!selectedKey || Object.keys(selectedStyle).length === 0}
                title="Réinitialiser cet élément"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-35"
              >
                <RotateCcw className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={selectModifierButton}
                title="Sélectionner le bouton « Modifier »"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
              >
                <Pencil className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              </button>
              <span className="mx-1 hidden h-5 w-px bg-white/15 sm:block" />
              <button
                type="button"
                onClick={openAccept}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast hover:opacity-90"
              >
                <Check className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                Accepter
              </button>
              <button
                type="button"
                onClick={cancelEditing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-white/85 hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                Annuler
              </button>
              <span className="hidden px-2 text-[10px] text-white/55 lg:block">
                Clique un élément · Alt+clic pour viser précisément
              </span>
            </div>
          </div>

          <aside
            data-editor-ui
            className="fixed bottom-4 right-4 top-20 z-[70] w-[min(92vw,20rem)] overflow-y-auto rounded-2xl border border-white/15 bg-surface/95 p-3.5 shadow-2xl backdrop-blur-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                  Élément sélectionné
                </p>
                <p className="mt-0.5 text-sm font-semibold text-ink-primary">
                  {selectedElement ? selectedLabel : 'Aucun élément'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => selectElement(null)}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/12 text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
                aria-label="Désélectionner"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
              </button>
            </div>

            <section className="mt-4 space-y-2.5 rounded-xl border border-white/10 bg-white/[0.035] p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                  Effet gélatine
                </p>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-ink-muted">
                    {reducedMotion ? 'Réduit' : jellyEnabled ? 'Actif' : 'Désactivé'}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={jellyOn}
                    aria-label="Activer l’effet gélatine"
                    onClick={toggleJelly}
                    disabled={reducedMotion}
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors disabled:opacity-40 ${
                      jellyOn
                        ? 'border-accent/70 bg-accent/70'
                        : 'border-white/15 bg-white/10'
                    }`}
                  >
                    <span
                      className={`block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform ${
                        jellyOn ? 'translate-x-[18px]' : 'translate-x-[3px]'
                      }`}
                    />
                  </button>
                </div>
              </div>
              <label className="block">
                <span className="mb-1 flex items-center justify-between gap-2 text-[11px] font-medium text-ink-secondary">
                  Intensité
                  <span className="text-[10px] tabular-nums text-ink-muted">{jellyIntensity} %</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={jellyIntensity}
                  onChange={(event) => setJellyIntensity(Number(event.target.value))}
                  disabled={reducedMotion || !jellyOn}
                  className="w-full accent-[var(--accent-primary)] disabled:opacity-40"
                  aria-label="Intensité de l’effet gélatine"
                />
              </label>
              <label className="block">
                <span className="mb-1 flex items-center justify-between gap-2 text-[11px] font-medium text-ink-secondary">
                  Vitesse
                  <span className="text-[10px] tabular-nums text-ink-muted">
                    {jellySpeed.toFixed(1)}×
                  </span>
                </span>
                <input
                  type="range"
                  min={0.5}
                  max={2}
                  step={0.1}
                  value={jellySpeed}
                  onChange={(event) => setJellySpeed(Number(event.target.value))}
                  disabled={reducedMotion || !jellyOn}
                  className="w-full accent-[var(--accent-primary)] disabled:opacity-40"
                  aria-label="Vitesse de l’effet gélatine"
                />
              </label>
              <p className="text-[10px] leading-relaxed text-ink-muted">
                {reducedMotion
                  ? 'Désactivé par la préférence « Réduire les animations ».'
                  : !jellyOn
                    ? 'Désactivé par défaut. Active l’interrupteur pour retrouver l’effet gélatine sur les éléments.'
                    : jellyIntensity <= 0
                      ? 'Intensité à 0 % : l’effet est temporairement inactif.'
                      : 'Rebond à la sélection, ondulation pendant l’agrandissement, retour au relâchement.'}
              </p>
            </section>

            {!selectedElement ? (
              <div className="mt-4 space-y-3 text-xs leading-relaxed text-ink-muted">
                <p>Clique sur n’importe quel bloc, bouton, texte ou icône pour le modifier.</p>
                <p>Glisse l’élément pour le déplacer. Utilise les poignées pour changer sa taille.</p>
                <button
                  type="button"
                  onClick={selectModifierButton}
                  className="w-full rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-left text-xs font-medium text-ink-primary hover:bg-white/[0.09]"
                >
                  Sélectionner le bouton « Modifier »
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <section className="space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">Texte</p>
                  {textSupported ? (
                    <div>
                      <input
                        type="text"
                        value={selectedStyle.text ?? textValue}
                        onChange={(event) => update({ text: event.target.value })}
                        className="w-full rounded-lg border border-white/14 bg-black/20 px-2.5 py-1.5 text-xs text-ink-primary outline-none focus:border-accent/60"
                        aria-label="Texte de l’élément"
                      />
                      {selectedStyle.text !== undefined ? (
                        <button
                          type="button"
                          onClick={() => update({ text: null })}
                          className="mt-1 text-[10px] text-ink-muted hover:text-ink-primary"
                        >
                          Rétablir le texte d’origine
                        </button>
                      ) : null}
                    </div>
                  ) : (
                    <p className="text-[10px] leading-relaxed text-ink-muted">
                      Alt+clic sur le texte exact pour changer les mots.
                    </p>
                  )}
                </section>

                <section>
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                    Position
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <NumberField
                      label="X"
                      value={selectedStyle.offsetX ?? 0}
                      placeholder="0"
                      step={1}
                      changed={selectedStyle.offsetX !== undefined && selectedStyle.offsetX !== 0}
                      onChange={(value) => update({ offsetX: value ?? 0 })}
                      onClear={() => update({ offsetX: null })}
                    />
                    <NumberField
                      label="Y"
                      value={selectedStyle.offsetY ?? 0}
                      placeholder="0"
                      step={1}
                      changed={selectedStyle.offsetY !== undefined && selectedStyle.offsetY !== 0}
                      onChange={(value) => update({ offsetY: value ?? 0 })}
                      onClear={() => update({ offsetY: null })}
                    />
                  </div>
                </section>

                <section>
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                    Taille et texte
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <NumberField
                      label="Largeur"
                      value={selectedStyle.width ?? null}
                      placeholder={info ? String(Math.round(info.width)) : 'Auto'}
                      min={8}
                      changed={selectedStyle.width !== undefined}
                      onChange={(value) => update({ width: value })}
                      onClear={() => update({ width: null })}
                    />
                    <NumberField
                      label="Hauteur"
                      value={selectedStyle.height ?? null}
                      placeholder={info ? String(Math.round(info.height)) : 'Auto'}
                      min={8}
                      changed={selectedStyle.height !== undefined}
                      onChange={(value) => update({ height: value })}
                      onClear={() => update({ height: null })}
                    />
                    <NumberField
                      label="Police (px)"
                      value={selectedStyle.fontSize ?? null}
                      placeholder={info ? String(Math.round(info.fontSize)) : 'Auto'}
                      min={6}
                      max={160}
                      changed={selectedStyle.fontSize !== undefined}
                      onChange={(value) => update({ fontSize: value })}
                      onClear={() => update({ fontSize: null })}
                    />
                    <NumberField
                      label="Marge int. (px)"
                      value={selectedStyle.padding ?? null}
                      placeholder={info ? String(Math.round(info.padding)) : 'Auto'}
                      min={0}
                      changed={selectedStyle.padding !== undefined}
                      onChange={(value) => update({ padding: value })}
                      onClear={() => update({ padding: null })}
                    />
                  </div>
                </section>

                <section>
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                    Couleurs
                  </p>
                  <div className="space-y-2.5">
                    <ColorField
                      label="Fond"
                      value={selectedStyle.backgroundColor ?? info?.backgroundColor ?? '#ffffff'}
                      changed={selectedStyle.backgroundColor !== undefined}
                      onChange={(value) => update({ backgroundColor: value })}
                      onClear={() => update({ backgroundColor: null })}
                    />
                    <ColorField
                      label="Texte"
                      value={selectedStyle.textColor ?? info?.textColor ?? '#ffffff'}
                      changed={selectedStyle.textColor !== undefined}
                      onChange={(value) => update({ textColor: value })}
                      onClear={() => update({ textColor: null })}
                    />
                    <ColorField
                      label="Icône"
                      value={selectedStyle.iconColor ?? info?.iconColor ?? '#ffffff'}
                      changed={selectedStyle.iconColor !== undefined}
                      onChange={(value) => update({ iconColor: value })}
                      onClear={() => update({ iconColor: null })}
                    />
                  </div>
                </section>

                <section>
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                    Bordure
                  </p>
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="mb-1 block text-[11px] font-medium text-ink-secondary">Style</span>
                        <select
                          value={selectedStyle.borderStyle ?? (info?.borderStyle === 'none' ? '' : info?.borderStyle ?? '')}
                          onChange={(event) =>
                            update({ borderStyle: (event.target.value || null) as BorderStyle | null })
                          }
                          className="w-full rounded-lg border border-white/14 bg-black/20 px-2 py-1.5 text-xs text-ink-primary outline-none focus:border-accent/60"
                        >
                          <option value="">Auto</option>
                          <option value="solid">Continu</option>
                          <option value="dashed">Tirets</option>
                          <option value="dotted">Pointillés</option>
                          <option value="double">Double</option>
                          <option value="none">Aucune</option>
                        </select>
                      </div>
                      <NumberField
                        label="Épaisseur"
                        value={selectedStyle.borderWidth ?? null}
                        placeholder={info ? String(Math.round(info.borderWidth)) : '0'}
                        min={0}
                        max={24}
                        changed={selectedStyle.borderWidth !== undefined}
                        onChange={(value) => update({ borderWidth: value })}
                        onClear={() => update({ borderWidth: null })}
                      />
                    </div>
                    <ColorField
                      label="Couleur de bordure"
                      value={selectedStyle.borderColor ?? info?.borderColor ?? '#ffffff'}
                      changed={selectedStyle.borderColor !== undefined}
                      onChange={(value) => update({ borderColor: value })}
                      onClear={() => update({ borderColor: null })}
                    />
                    <NumberField
                      label="Arrondi (px)"
                      value={selectedStyle.borderRadius ?? null}
                      placeholder={info ? String(Math.round(info.borderRadius)) : '0'}
                      min={0}
                      max={200}
                      changed={selectedStyle.borderRadius !== undefined}
                      onChange={(value) => update({ borderRadius: value })}
                      onClear={() => update({ borderRadius: null })}
                    />
                  </div>
                </section>

                <AnimationEditorSection
                  style={selectedStyle}
                  performanceMode={performanceMode}
                  onChange={update}
                  onPreview={(kind, duration, delay) => {
                    if (selectedElement?.isConnected) {
                      previewElementAnimation(selectedElement, kind, duration, delay);
                    }
                  }}
                />

                <section>
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                    Effets
                  </p>
                  <div className="space-y-2">
                    <div>
                      <span className="mb-1 block text-[11px] font-medium text-ink-secondary">Ombre</span>
                      <select
                        value={selectedStyle.shadow ?? ''}
                        onChange={(event) =>
                          update({ shadow: (event.target.value || null) as ShadowPreset | null })
                        }
                        className="w-full rounded-lg border border-white/14 bg-black/20 px-2 py-1.5 text-xs text-ink-primary outline-none focus:border-accent/60"
                      >
                        <option value="">Auto</option>
                        <option value="none">Aucune</option>
                        <option value="soft">Douce</option>
                        <option value="strong">Forte</option>
                      </select>
                    </div>
                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-[11px] font-medium text-ink-secondary">Opacité</span>
                        <span className="text-[10px] text-ink-muted">
                          {selectedStyle.opacity ?? info?.opacity ?? 100} %
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={selectedStyle.opacity ?? info?.opacity ?? 100}
                        onChange={(event) => update({ opacity: Number(event.target.value) })}
                        className="w-full accent-[var(--accent-primary)]"
                        aria-label="Opacité de l’élément"
                      />
                    </div>
                    <NumberField
                      label="Ordre (calques)"
                      value={selectedStyle.zIndex ?? null}
                      placeholder="Auto"
                      min={-10}
                      max={200}
                      changed={selectedStyle.zIndex !== undefined}
                      onChange={(value) => update({ zIndex: value })}
                      onClear={() => update({ zIndex: null })}
                    />
                  </div>
                </section>

                <button
                  type="button"
                  onClick={() => selectedKey && resetElement(selectedKey)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.08]"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                  Réinitialiser cet élément
                </button>
              </div>
            )}
          </aside>
        </>
      ) : null}

      {acceptOpen ? (
        <div
          data-editor-ui
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={() => setAcceptOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/16 bg-surface p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-ink-primary">Accepter les modifications</h2>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  Garde le thème actuel ou crée un nouveau thème avec un nom.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAcceptOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              <button
                type="button"
                onClick={() => setSaveMode('update')}
                className={`flex w-full items-start gap-2.5 rounded-lg border p-3 text-left ${
                  saveMode === 'update'
                    ? 'border-accent/60 bg-accent/10'
                    : 'border-white/12 bg-white/[0.03]'
                }`}
              >
                <span
                  className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                    saveMode === 'update' ? 'border-accent bg-accent text-accent-contrast' : 'border-white/30'
                  }`}
                >
                  {saveMode === 'update' ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                </span>
                <span>
                  <span className="block text-xs font-medium text-ink-primary">
                    Mettre à jour « {currentThemeName} »
                  </span>
                  <span className="mt-0.5 block text-[11px] text-ink-muted">
                    Le thème reste le même, avec une banderole « Modifié ».
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSaveMode('create')}
                className={`flex w-full items-start gap-2.5 rounded-lg border p-3 text-left ${
                  saveMode === 'create'
                    ? 'border-accent/60 bg-accent/10'
                    : 'border-white/12 bg-white/[0.03]'
                }`}
              >
                <span
                  className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                    saveMode === 'create' ? 'border-accent bg-accent text-accent-contrast' : 'border-white/30'
                  }`}
                >
                  {saveMode === 'create' ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                </span>
                <span>
                  <span className="block text-xs font-medium text-ink-primary">Créer un nouveau thème</span>
                  <span className="mt-0.5 block text-[11px] text-ink-muted">
                    Le thème apparaît dans les réglages d’apparence de ce compte.
                  </span>
                </span>
              </button>

              {saveMode === 'create' ? (
                <input
                  type="text"
                  value={themeName}
                  onChange={(event) => {
                    setThemeName(event.target.value);
                    setNameError(null);
                  }}
                  placeholder="Nom du thème"
                  autoFocus
                  className="w-full rounded-lg border border-white/14 bg-black/20 px-3 py-2 text-sm text-ink-primary outline-none focus:border-accent/60"
                />
              ) : null}

              {nameError ? (
                <p className="rounded-lg border border-red-300/20 bg-red-300/10 px-3 py-2 text-xs text-red-200">
                  {nameError}
                </p>
              ) : null}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setAcceptOpen(false)}
                className="rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.08]"
              >
                Retour à l’édition
              </button>
              <button
                type="button"
                onClick={confirmSave}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast hover:opacity-90"
              >
                <Check className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
