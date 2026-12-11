import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Check, Play, Sparkles, X } from 'lucide-react';
import {
  DEFAULT_ANIMATION_DELAY,
  DEFAULT_ANIMATION_INTENSITY,
  DEFAULT_CLICK_DURATION,
  DEFAULT_HOVER_DURATION,
  ELEMENT_ANIMATIONS,
  easingForAnimation,
  getElementAnimation,
  type ElementAnimationCategory,
} from './animations';
import type { ElementOverride } from './store';

export type AnimationKind = 'hover' | 'click';

interface AnimationEditorSectionProps {
  style: ElementOverride;
  performanceMode: boolean;
  onChange: (patch: ElementOverride) => void;
  onPreview: (kind: AnimationKind, duration: number, delay: number) => void;
}

const CATEGORIES: Array<ElementAnimationCategory | 'Tout'> = [
  'Tout',
  'Mouvement',
  'Forme',
  'Lumière',
  'Spécial',
];

function RangeRow({
  label,
  value,
  min,
  max,
  step,
  suffix,
  disabled,
  ariaLabel,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix: string;
  disabled: boolean;
  ariaLabel?: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 flex items-center justify-between gap-1 text-[10px] text-ink-muted">
        {label}
        <span className="tabular-nums">
          {value}
          {suffix}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-[var(--accent-primary)] disabled:opacity-35"
        aria-label={ariaLabel ?? label}
      />
    </label>
  );
}

function AnimationRow({
  kind,
  style,
  performanceMode,
  onChange,
  onOpen,
  onPreview,
}: {
  kind: AnimationKind;
  style: ElementOverride;
  performanceMode: boolean;
  onChange: (patch: ElementOverride) => void;
  onOpen: () => void;
  onPreview: () => void;
}) {
  const animationId = kind === 'hover' ? style.hoverAnimation : style.clickAnimation;
  const animation = getElementAnimation(animationId);
  const duration =
    (kind === 'hover' ? style.hoverDuration : style.clickDuration) ??
    (kind === 'hover' ? DEFAULT_HOVER_DURATION : DEFAULT_CLICK_DURATION);
  const intensity =
    (kind === 'hover' ? style.hoverIntensity : style.clickIntensity) ??
    DEFAULT_ANIMATION_INTENSITY;
  const delay =
    (kind === 'hover' ? style.hoverDelay : style.clickDelay) ?? DEFAULT_ANIMATION_DELAY;
  const enabled = Boolean(animation);

  const patchFor = (field: string, value: number): ElementOverride => {
    if (kind === 'hover') {
      if (field === 'duration') return { hoverDuration: value };
      if (field === 'intensity') return { hoverIntensity: value };
      return { hoverDelay: value };
    }
    if (field === 'duration') return { clickDuration: value };
    if (field === 'intensity') return { clickIntensity: value };
    return { clickDelay: value };
  };

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.025] p-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
            {kind === 'hover' ? 'Au survol' : 'Au clic'}
          </p>
          <p className="mt-0.5 truncate text-xs font-medium text-ink-primary">
            {animation?.label ?? 'Aucune animation'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onPreview}
            disabled={!enabled || performanceMode || intensity === 0}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/12 text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-35"
            title={`Tester l’animation ${kind === 'hover' ? 'de survol' : 'de clic'}`}
            aria-label={`Tester l’animation ${kind === 'hover' ? 'de survol' : 'de clic'}`}
          >
            <Play className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onOpen}
            className="rounded-lg border border-white/14 bg-white/[0.05] px-2 py-1 text-[10px] font-medium text-ink-primary hover:bg-white/[0.09]"
          >
            Choisir
          </button>
        </div>
      </div>

      {!enabled ? (
        <p className="mt-2 text-[10px] leading-relaxed text-ink-muted">
          Choisis un effet dans la galerie pour l’activer.
        </p>
      ) : (
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          <RangeRow
            label="Durée"
            value={duration}
            min={100}
            max={2000}
            step={50}
            suffix=" ms"
            disabled={!enabled}
            ariaLabel={`Durée de l’animation ${kind === 'hover' ? 'au survol' : 'au clic'}`}
            onChange={(value) => onChange(patchFor('duration', value))}
          />
          <RangeRow
            label="Intensité"
            value={intensity}
            min={0}
            max={100}
            step={5}
            suffix=" %"
            disabled={!enabled}
            ariaLabel={`Intensité de l’animation ${kind === 'hover' ? 'au survol' : 'au clic'}`}
            onChange={(value) => onChange(patchFor('intensity', value))}
          />
          <RangeRow
            label="Délai"
            value={delay}
            min={0}
            max={1000}
            step={50}
            suffix=" ms"
            disabled={!enabled}
            ariaLabel={`Délai de l’animation ${kind === 'hover' ? 'au survol' : 'au clic'}`}
            onChange={(value) => onChange(patchFor('delay', value))}
          />
        </div>
      )}
      {enabled && intensity === 0 ? (
        <p className="mt-2 text-[10px] leading-relaxed text-ink-muted">
          Intensité à 0 : l’effet est suspendu.
        </p>
      ) : null}
      {performanceMode ? (
        <p className="mt-2 text-[10px] leading-relaxed text-ink-muted">
          Le mode performance suspend cet effet.
        </p>
      ) : null}
    </div>
  );
}

function AnimationGallery({
  kind,
  current,
  onSelect,
  onClose,
}: {
  kind: AnimationKind;
  current: string | null | undefined;
  onSelect: (id: string | null) => void;
  onClose: () => void;
}) {
  const [category, setCategory] = useState<ElementAnimationCategory | 'Tout'>('Tout');
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const filtered =
    category === 'Tout'
      ? ELEMENT_ANIMATIONS
      : ELEMENT_ANIMATIONS.filter((animation) => animation.category === category);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      previous?.focus();
    };
  }, [onClose]);

  return createPortal(
    <div
      data-editor-ui
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-5"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="ui-anim-gallery flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-surface shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Galerie d’animations ${kind === 'hover' ? 'de survol' : 'de clic'}`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 p-4">
          <div>
            <p className="flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
              <Sparkles className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
              Animation {kind === 'hover' ? 'au survol' : 'au clic'}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
              {ELEMENT_ANIMATIONS.length} animations. Survole une carte pour la voir, puis clique
              pour l’ajouter à l’élément sélectionné.
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
            aria-label="Fermer la galerie"
          >
            <X className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-white/10 px-4 py-2.5">
          {CATEGORIES.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              aria-pressed={category === item}
              className={`rounded-md border px-2 py-1 text-[10px] font-medium ${
                category === item
                  ? 'border-accent/60 bg-accent/12 text-accent'
                  : 'border-white/10 text-ink-secondary hover:bg-white/[0.06]'
              }`}
            >
              {item}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            <button
              type="button"
              onClick={() => onSelect(null)}
              aria-pressed={!current}
              className={`ui-anim-tile flex min-h-24 flex-col items-center justify-center rounded-xl border p-2 text-center ${
                !current
                  ? 'border-accent/70 bg-accent/10 text-accent'
                  : 'border-white/10 bg-white/[0.03] text-ink-secondary hover:border-white/25'
              }`}
            >
              <span className="text-lg text-ink-muted">—</span>
              <span className="mt-1 text-[10px] font-medium">Aucune</span>
            </button>
            {filtered.map((animation) => {
              const active = current === animation.id;
              const demoStyle = {
                '--ui-anim-name': `ui-anim-${animation.id}`,
                '--ui-anim-ease': easingForAnimation(animation.id),
              } as CSSProperties;
              return (
                <button
                  key={animation.id}
                  type="button"
                  onClick={() => onSelect(animation.id)}
                  aria-pressed={active}
                  aria-label={`${animation.label}. ${animation.description}`}
                  title={animation.description}
                  className={`ui-anim-tile group flex min-h-24 flex-col items-center justify-center rounded-xl border p-2 text-center ${
                    active
                      ? 'border-accent/70 bg-accent/10'
                      : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="ui-anim-demo inline-flex h-9 min-w-12 items-center justify-center rounded-lg border border-white/15 bg-accent/15 px-2 text-xs font-semibold text-ink-primary"
                    style={demoStyle}
                  >
                    Aa
                  </span>
                  <span className="mt-1.5 flex items-center gap-1 text-[10px] font-medium text-ink-secondary">
                    {animation.label}
                    {active ? <Check className="h-3 w-3 text-accent" strokeWidth={2.5} /> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-white/10 px-4 py-2.5 text-[10px] leading-relaxed text-ink-muted">
          L’intensité, la durée et le délai se règlent dans le panneau après le choix. Le clic
          fonctionne aussi avec Entrée et Espace au clavier.
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function AnimationEditorSection({
  style,
  performanceMode,
  onChange,
  onPreview,
}: AnimationEditorSectionProps) {
  const [picker, setPicker] = useState<AnimationKind | null>(null);
  const currentPickerAnimation =
    picker === 'hover' ? style.hoverAnimation : picker === 'click' ? style.clickAnimation : null;
  const hoverLabel = getElementAnimation(style.hoverAnimation)?.label ?? 'Aucune';
  const clickLabel = getElementAnimation(style.clickAnimation)?.label ?? 'Aucune';
  const hasAnimation = Boolean(style.hoverAnimation || style.clickAnimation);

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
          Animations
        </p>
        <span className="text-[10px] text-ink-muted">{ELEMENT_ANIMATIONS.length} choix</span>
      </div>
      <div className="space-y-2">
        <AnimationRow
          kind="hover"
          style={style}
          performanceMode={performanceMode}
          onChange={onChange}
          onOpen={() => setPicker('hover')}
          onPreview={() =>
            onPreview(
              'hover',
              style.hoverDuration ?? DEFAULT_HOVER_DURATION,
              style.hoverDelay ?? DEFAULT_ANIMATION_DELAY,
            )
          }
        />
        <AnimationRow
          kind="click"
          style={style}
          performanceMode={performanceMode}
          onChange={onChange}
          onOpen={() => setPicker('click')}
          onPreview={() =>
            onPreview(
              'click',
              style.clickDuration ?? DEFAULT_CLICK_DURATION,
              style.clickDelay ?? DEFAULT_ANIMATION_DELAY,
            )
          }
        />
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-ink-muted">
        {hoverLabel === 'Aucune' && clickLabel === 'Aucune'
          ? 'Ajoute une réaction au survol et une autre au clic, indépendamment.'
          : `Survol : ${hoverLabel} · Clic : ${clickLabel}.`}
      </p>
      {hasAnimation && !performanceMode ? (
        <p className="mt-1 text-[10px] leading-relaxed text-ink-muted">
          Utilise « Tester » pour voir l’effet sur l’élément sélectionné.
        </p>
      ) : null}
      {performanceMode ? (
        <p className="mt-1 text-[10px] leading-relaxed text-ink-muted">
          Le mode performance suspend les animations d’éléments. Désactive-le dans Confort pour
          les voir.
        </p>
      ) : null}

      {picker ? (
        <AnimationGallery
          kind={picker}
          current={currentPickerAnimation}
          onSelect={(id) => {
            onChange(picker === 'hover' ? { hoverAnimation: id } : { clickAnimation: id });
            setPicker(null);
          }}
          onClose={() => setPicker(null)}
        />
      ) : null}
    </section>
  );
}
