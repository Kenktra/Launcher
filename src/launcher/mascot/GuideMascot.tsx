import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Glasses, X } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ModalDialog';
import {
  useAccountPreferences,
  useAccountPreferencesStore,
} from '@/launcher/accountPreferences';
import { useLauncherStore } from '@/launcher/store';
import { useEffectiveReducedMotion } from '@/launcher/useEffectiveReducedMotion';
import { OnyxMascot } from './OnyxMascot';
import { useGuideStore } from './guideStore';

const CHAR_W = 120;
const CHAR_H = 168;
const PAD = 14;
const GAP = 22;

interface SpotRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface TourStep {
  route: string;
  target: string | null;
  title: string;
  body: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    route: '/',
    target: '[data-guide="home-stats"]',
    title: 'Tes chiffres, en un regard',
    body: 'Ici, tu vois tes jeux, ton temps de jeu et le mode hors ligne. Ces valeurs viennent uniquement de cet appareil.',
  },
  {
    route: '/library',
    target: '[data-guide="library-controls"]',
    title: 'Ta bibliothèque',
    body: 'Toute ta collection locale. Cherche un titre, filtre par plateforme ou trie les jeux par temps de jeu.',
  },
  {
    route: '/add',
    target: '[data-guide="add-file"]',
    title: 'Ajouter un jeu',
    body: 'Choisis un fichier ou un dossier. Le titre, la jaquette et les arguments restent sur ton ordinateur.',
  },
  {
    route: '/scanner',
    target: null,
    title: 'Le scanner intelligent',
    body: 'Boss, le scanner classe chaque élément (jeux, applications, outils, émulateurs, inconnus) sans jamais rien modifier. Tu confirmes ce qui entre dans ta bibliothèque.',
  },
  {
    route: '/publish',
    target: null,
    title: 'Publier un jeu',
    body: 'L’assistant de publication te guide en cinq étapes, de la fiche au build. Rien n’est publié sans la validation administrative.',
  },
  {
    route: '/progress',
    target: '[data-guide="progress-xp"]',
    title: 'Ta progression',
    body: 'Chaque minute jouée rapporte de l’XP. Les succès se débloquent avec des faits réels, jamais avec des données inventées.',
  },
  {
    route: '/settings',
    target: '[data-guide="settings-guide"]',
    title: 'Mes réglages',
    body: 'C’est ici que tu me ranges ou que tu me rappelles. Tu peux aussi réduire les animations : je respecte ce choix.',
  },
  {
    route: '/control-center',
    target: '[data-guide="control-center-tabs"]',
    title: 'Le centre de contrôle',
    body: 'Les réglages avancés vivent ici : modules, thèmes, comptes, préférences et système. Ouvre un onglet quand tu veux.',
  },
  {
    route: '/control-center/modules',
    target: '[data-guide="modules-header"]',
    title: 'Les modules',
    body: 'Chaque module a sa page. Les modules locaux affichent les vrais chiffres de ton appareil. Les modules serveur restent vides, sans invention.',
  },
  {
    route: '/control-center/modules',
    target: null,
    title: 'La visite est finie',
    body: 'Tu connais l’essentiel. Clique sur moi pour refaire la visite ou pour me laisser partir. Tu peux toujours me rappeler dans les réglages.',
  },
];

type BubbleMode = 'tour' | 'intro' | 'menu' | 'farewell';

interface Stage {
  charX: number;
  charY: number;
  bubbleX: number;
  bubbleY: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, Math.max(min, max)));
}

function layoutCenter(
  viewportWidth: number,
  viewportHeight: number,
  bubbleWidth: number,
  bubbleHeight: number,
): Stage {
  const bubbleX = clamp((viewportWidth - bubbleWidth) / 2, 12, viewportWidth - bubbleWidth - 12);
  const bubbleY = clamp(
    (viewportHeight - bubbleHeight) / 2 + 20,
    12,
    viewportHeight - bubbleHeight - 12,
  );
  return {
    bubbleX,
    bubbleY,
    charX: clamp(bubbleX + bubbleWidth - CHAR_W + 8, 12, viewportWidth - CHAR_W - 12),
    charY: clamp(bubbleY - CHAR_H + 30, 64, viewportHeight - CHAR_H - 12),
  };
}

function layoutSpot(
  rect: SpotRect,
  viewportWidth: number,
  viewportHeight: number,
  bubbleWidth: number,
  bubbleHeight: number,
): Stage {
  const bubbleXMin = 12;
  const bubbleXMax = viewportWidth - bubbleWidth - 12;
  const bubbleYMax = viewportHeight - bubbleHeight - 12;

  if (viewportWidth < 640) {
    const bubbleX = 12;
    const bubbleY = clamp(viewportHeight - bubbleHeight - 12, 12, bubbleYMax);
    return {
      bubbleX,
      bubbleY,
      charX: clamp(bubbleX + bubbleWidth - CHAR_W - 4, PAD, viewportWidth - CHAR_W - PAD),
      charY: clamp(bubbleY - CHAR_H + 28, PAD, viewportHeight - CHAR_H - PAD),
    };
  }

  const rightRoom = viewportWidth - (rect.left + rect.width) - PAD;
  const leftRoom = rect.left - PAD;
  const belowRoom = viewportHeight - (rect.top + rect.height) - PAD;

  let bubbleX = bubbleXMin;
  let bubbleY = 12;
  let placement: 'right' | 'left' | 'below' | 'above' = 'below';

  if (rightRoom >= bubbleWidth + GAP) {
    placement = 'right';
    bubbleX = rect.left + rect.width + GAP;
    bubbleY = clamp(rect.top + rect.height / 2 - bubbleHeight / 2, 12, bubbleYMax);
  } else if (leftRoom >= bubbleWidth + GAP) {
    placement = 'left';
    bubbleX = rect.left - bubbleWidth - GAP;
    bubbleY = clamp(rect.top + rect.height / 2 - bubbleHeight / 2, 12, bubbleYMax);
  } else if (belowRoom >= bubbleHeight + GAP) {
    placement = 'below';
    bubbleY = rect.top + rect.height + GAP;
    bubbleX = clamp(rect.left + rect.width / 2 - bubbleWidth / 2, bubbleXMin, bubbleXMax);
  } else {
    placement = 'above';
    bubbleY = clamp(rect.top - bubbleHeight - GAP, 12, bubbleYMax);
    bubbleX = clamp(rect.left + rect.width / 2 - bubbleWidth / 2, bubbleXMin, bubbleXMax);
  }

  let charX: number;
  let charY: number;

  if (placement === 'right' || placement === 'left') {
    const anchorX =
      placement === 'right' ? bubbleX + bubbleWidth - CHAR_W : bubbleX;
    if (bubbleY + bubbleHeight + 10 + CHAR_H <= viewportHeight - PAD) {
      charX = anchorX;
      charY = bubbleY + bubbleHeight + 10;
    } else if (bubbleY - CHAR_H - 10 >= PAD) {
      charX = anchorX;
      charY = bubbleY - CHAR_H - 10;
    } else {
      charX =
        placement === 'right'
          ? bubbleX + bubbleWidth + 10
          : bubbleX - CHAR_W - 10;
      charY = clamp(bubbleY + bubbleHeight - CHAR_H, PAD, viewportHeight - CHAR_H - PAD);
    }
  } else {
    const roomRight = bubbleX + bubbleWidth + CHAR_W + 10 <= viewportWidth - PAD;
    charX = roomRight ? bubbleX + bubbleWidth + 10 : bubbleX - CHAR_W - 10;
    charY = clamp(bubbleY + bubbleHeight - CHAR_H, PAD, viewportHeight - CHAR_H - PAD);
  }

  return {
    bubbleX,
    bubbleY,
    charX: clamp(charX, PAD, viewportWidth - CHAR_W - PAD),
    charY: clamp(charY, PAD, viewportHeight - CHAR_H - PAD),
  };
}

export function GuideMascot({ hidden = false }: { hidden?: boolean }) {
  const profile = useLauncherStore((state) => state.profile);
  const preferences = useAccountPreferences(profile?.pseudo);
  const updatePreferences = useAccountPreferencesStore((state) => state.update);
  const reducedMotion = useEffectiveReducedMotion();
  const tourOpen = useGuideStore((state) => state.tourOpen);
  const runId = useGuideStore((state) => state.runId);
  const requestTour = useGuideStore((state) => state.startTour);
  const stopTour = useGuideStore((state) => state.stopTour);
  const navigate = useNavigate();
  const location = useLocation();

  const [viewport, setViewport] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));
  const [stepIndex, setStepIndex] = useState(0);
  const [spot, setSpot] = useState<SpotRect | null>(null);
  const [targetGaveUp, setTargetGaveUp] = useState(false);
  const [introOpen, setIntroOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [farewell, setFarewell] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [walking, setWalking] = useState(false);
  const [waving, setWaving] = useState(false);
  const [talking, setTalking] = useState(false);
  const [bubbleHeight, setBubbleHeight] = useState(224);

  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const charRef = useRef<HTMLDivElement | null>(null);
  const primaryRef = useRef<HTMLButtonElement | null>(null);
  const targetRef = useRef<HTMLElement | null>(null);
  const previousPosition = useRef('');
  const leaveTimer = useRef<number | null>(null);
  const farewellTimer = useRef<number | null>(null);
  const waveTimer = useRef<number | null>(null);
  const talkTimer = useRef<number | null>(null);

  const enabled = preferences.guide.enabled;
  const previousEnabled = useRef(enabled);
  const step = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
  const hasTarget = Boolean(step.target);
  const measuring = tourOpen && hasTarget && !spot && !targetGaveUp;
  const bubbleWidth = Math.min(352, Math.max(240, viewport.width - 24));
  const fittedBubbleHeight = Math.min(bubbleHeight, Math.max(180, viewport.height - 24));

  const bubbleMode: BubbleMode | null = leaving
    ? null
    : tourOpen
      ? measuring
        ? null
        : 'tour'
      : farewell
        ? 'farewell'
        : menuOpen
          ? 'menu'
          : introOpen
            ? 'intro'
            : null;
  const bubbleVisible = bubbleMode !== null;
  // Au repos, Onyx reste petit pour ne pas masquer les cartes. Il reprend sa
  // taille complète dès qu'un message, la visite ou un départ s'affiche.
  const idleCompact = !bubbleVisible && !tourOpen && !leaving;
  const idleScale = viewport.width < 640 ? 0.34 : 0.5;

  const greet = () => {
    setWaving(true);
    if (waveTimer.current !== null) window.clearTimeout(waveTimer.current);
    waveTimer.current = window.setTimeout(() => setWaving(false), 1600);
  };

  const rest = {
    x: viewport.width >= 1024 ? (preferences.compactNavigation ? 224 : 256) + 20 : 14,
    y: Math.max(12, viewport.height - CHAR_H - 16),
  };
  const centerStage = layoutCenter(
    viewport.width,
    viewport.height,
    bubbleWidth,
    fittedBubbleHeight,
  );
  const tourStage = spot
    ? layoutSpot(spot, viewport.width, viewport.height, bubbleWidth, fittedBubbleHeight)
    : centerStage;
  const stage: Stage = tourOpen
    ? measuring
      ? { ...centerStage, charX: rest.x, charY: rest.y }
      : tourStage
    : {
        charX: rest.x,
        charY: rest.y,
        bubbleX: clamp(rest.x - 6, 12, viewport.width - bubbleWidth - 12),
        bubbleY:
          rest.y - fittedBubbleHeight - 12 >= 12
            ? rest.y - fittedBubbleHeight - 12
            : rest.y + CHAR_H + 12,
      };

  useEffect(() => {
    const onResize = () =>
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!tourOpen) return;
    setStepIndex(0);
    setTargetGaveUp(false);
    setSpot(null);
    targetRef.current = null;
    setIntroOpen(false);
    setMenuOpen(false);
    setFarewell(false);
    setLeaveOpen(false);
    if (profile) {
      updatePreferences(profile.pseudo, { guide: { enabled: true, introSeen: true } });
    }
  }, [runId, tourOpen, profile, updatePreferences]);

  useEffect(() => {
    if (!tourOpen) {
      targetRef.current = null;
      setSpot(null);
      setTargetGaveUp(false);
      return;
    }

    setTargetGaveUp(false);
    if (location.pathname !== step.route) {
      navigate(step.route);
      return;
    }
    if (!step.target) {
      targetRef.current = null;
      setSpot(null);
      return;
    }

    let cancelled = false;
    let attempts = 0;
    const selector = step.target;

    const measure = () => {
      if (cancelled) return;
      const element = document.querySelector<HTMLElement>(selector);
      if (!element) {
        if (attempts < 20) {
          attempts += 1;
          window.setTimeout(measure, 70);
        } else {
          targetRef.current = null;
          setSpot(null);
          setTargetGaveUp(true);
        }
        return;
      }

      targetRef.current = element;
      element.scrollIntoView?.({ block: 'center', inline: 'nearest' });
      window.requestAnimationFrame(() => {
        if (cancelled || !element.isConnected) return;
        const rect = element.getBoundingClientRect();
        if (rect.width < 1 || rect.height < 1) {
          if (attempts < 20) {
            attempts += 1;
            window.setTimeout(measure, 70);
          } else {
            setSpot(null);
            setTargetGaveUp(true);
          }
          return;
        }
        setSpot({ left: rect.left, top: rect.top, width: rect.width, height: rect.height });
      });
    };

    measure();
    return () => {
      cancelled = true;
    };
  }, [tourOpen, stepIndex, step.route, step.target, location.pathname, navigate]);

  useEffect(() => {
    if (!tourOpen) return;
    let frame = 0;
    const refresh = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const element = targetRef.current;
        if (!element || !element.isConnected) return;
        const rect = element.getBoundingClientRect();
        if (rect.width < 1 || rect.height < 1) return;
        setSpot({ left: rect.left, top: rect.top, width: rect.width, height: rect.height });
      });
    };
    window.addEventListener('scroll', refresh, true);
    window.addEventListener('resize', refresh);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', refresh, true);
      window.removeEventListener('resize', refresh);
    };
  }, [tourOpen, stepIndex]);

  useLayoutEffect(() => {
    if (!bubbleVisible) return;
    const element = bubbleRef.current;
    if (!element) return;
    const height = element.offsetHeight;
    if (height > 0) setBubbleHeight(height);
  }, [bubbleVisible, bubbleMode, stepIndex, viewport.width]);

  useEffect(() => {
    const key = `${Math.round(stage.charX)}:${Math.round(stage.charY)}`;
    const changed = previousPosition.current !== '' && previousPosition.current !== key;
    previousPosition.current = key;
    if (!tourOpen || !changed || reducedMotion) {
      if (!tourOpen) setWalking(false);
      return;
    }
    setWalking(true);
    const timer = window.setTimeout(() => setWalking(false), 760);
    return () => window.clearTimeout(timer);
  }, [stage.charX, stage.charY, tourOpen, reducedMotion]);

  useEffect(() => {
    if (!profile || !enabled || preferences.guide.introSeen || tourOpen || leaving) return;
    const timer = window.setTimeout(() => {
      setIntroOpen(true);
      greet();
      updatePreferences(profile.pseudo, { guide: { introSeen: true } });
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [
    profile,
    enabled,
    preferences.guide.introSeen,
    tourOpen,
    leaving,
    updatePreferences,
  ]);

  useEffect(() => {
    if (!bubbleVisible) {
      setTalking(false);
      return;
    }
    setTalking(true);
    if (talkTimer.current !== null) window.clearTimeout(talkTimer.current);
    talkTimer.current = window.setTimeout(() => setTalking(false), 2400);
    return () => {
      if (talkTimer.current !== null) window.clearTimeout(talkTimer.current);
    };
  }, [bubbleVisible, bubbleMode, stepIndex]);

  useEffect(() => {
    if (enabled && !previousEnabled.current) greet();
    previousEnabled.current = enabled;
  }, [enabled]);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (bubbleRef.current?.contains(target) || charRef.current?.contains(target)) return;
      setMenuOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [menuOpen]);

  useEffect(() => {
    if (!bubbleVisible || (!tourOpen && !menuOpen)) return;
    const timer = window.setTimeout(() => {
      primaryRef.current?.focus({ preventScroll: true });
    }, 40);
    return () => window.clearTimeout(timer);
  }, [bubbleVisible, tourOpen, menuOpen, stepIndex]);

  useEffect(() => {
    if (enabled) return;
    stopTour();
    setIntroOpen(false);
    setMenuOpen(false);
    setFarewell(false);
    setLeaveOpen(false);
  }, [enabled, stopTour]);

  useEffect(
    () => () => {
      if (leaveTimer.current !== null) window.clearTimeout(leaveTimer.current);
      if (farewellTimer.current !== null) window.clearTimeout(farewellTimer.current);
      if (waveTimer.current !== null) window.clearTimeout(waveTimer.current);
      if (talkTimer.current !== null) window.clearTimeout(talkTimer.current);
    },
    [],
  );

  const closeBubble = () => {
    setIntroOpen(false);
    setMenuOpen(false);
    setFarewell(false);
  };

  const beginTour = () => {
    setIntroOpen(false);
    setMenuOpen(false);
    setFarewell(false);
    setLeaveOpen(false);
    setWaving(false);
    requestTour();
  };

  const finishTour = (withFarewell: boolean) => {
    if (profile) {
      updatePreferences(profile.pseudo, { guide: { introSeen: true } });
    }
    stopTour();
    setIntroOpen(false);
    setMenuOpen(false);
    setLeaveOpen(false);
    if (withFarewell) {
      setFarewell(true);
      greet();
      if (farewellTimer.current !== null) window.clearTimeout(farewellTimer.current);
      farewellTimer.current = window.setTimeout(() => setFarewell(false), 5200);
    }
  };

  const goNext = () => {
    if (stepIndex >= TOUR_STEPS.length - 1) {
      finishTour(true);
      return;
    }
    setStepIndex((current) => Math.min(TOUR_STEPS.length - 1, current + 1));
  };

  const handleCharacterClick = () => {
    if (leaving) return;
    if (tourOpen) {
      setLeaveOpen(true);
      return;
    }
    setIntroOpen(false);
    setFarewell(false);
    const opening = !menuOpen;
    setMenuOpen(opening);
    if (opening) greet();
  };

  const confirmLeave = () => {
    setLeaveOpen(false);
    setMenuOpen(false);
    setIntroOpen(false);
    setFarewell(false);
    setWaving(false);
    stopTour();
    setLeaving(true);
    if (leaveTimer.current !== null) window.clearTimeout(leaveTimer.current);
    leaveTimer.current = window.setTimeout(() => {
      if (profile) {
        updatePreferences(profile.pseudo, {
          guide: { enabled: false, introSeen: true },
        });
      }
      setLeaving(false);
    }, 900);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (leaveOpen) {
        setLeaveOpen(false);
        return;
      }
      if (tourOpen) {
        finishTour(false);
        return;
      }
      if (menuOpen) {
        setMenuOpen(false);
        return;
      }
      if (introOpen) {
        setIntroOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (hidden || !enabled) return null;

  const isLastStep = stepIndex >= TOUR_STEPS.length - 1;
  const eyebrow =
    bubbleMode === 'tour'
      ? 'Onyx · visite guidée'
      : bubbleMode === 'menu'
        ? 'Onyx · à ton service'
        : bubbleMode === 'farewell'
          ? 'Onyx'
          : 'Onyx · ton compagnon';

  const facing: 1 | -1 =
    spot && spot.left + spot.width / 2 < stage.charX + CHAR_W / 2 ? -1 : 1;
  const pointAngle = (() => {
    if (!spot) return 0;
    const scale = CHAR_W / 150;
    const shoulderX = stage.charX + (facing === 1 ? 97 * scale : CHAR_W - 97 * scale);
    const shoulderY = stage.charY + 101 * scale;
    const dx = spot.left + spot.width / 2 - shoulderX;
    const dy = spot.top + spot.height / 2 - shoulderY;
    const screenDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    const deg = facing === 1 ? screenDeg : 180 - screenDeg;
    return Math.max(-45, Math.min(25, deg));
  })();

  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-[74]">
        {tourOpen && !measuring ? (
          spot ? (
            <>
              <div className="pointer-events-auto absolute inset-0" aria-hidden="true" />
              <div
                className="nester-spotlight pointer-events-none absolute rounded-2xl border-2 border-amber-200/80"
                style={{
                  left: spot.left - 6,
                  top: spot.top - 6,
                  width: spot.width + 12,
                  height: spot.height + 12,
                }}
                aria-hidden="true"
              >
                <span className="nester-spotlight-pulse pointer-events-none absolute -inset-1 rounded-[1.1rem] border border-amber-200/35" />
              </div>
            </>
          ) : (
            <div
              className="pointer-events-auto absolute inset-0 bg-[#04070c]/70 backdrop-blur-[2px]"
              aria-hidden="true"
            />
          )
        ) : null}

        {bubbleVisible ? (
          <div
            ref={bubbleRef}
            role="dialog"
            aria-modal={tourOpen ? true : undefined}
            aria-label="Onyx, guide d’Onyx Boot"
            className="liquid-glass-panel pointer-events-auto absolute z-[79] overflow-y-auto rounded-2xl border border-white/15 bg-surface/95 p-4 text-ink-primary shadow-2xl backdrop-blur-xl transition-[left,top] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              left: stage.bubbleX,
              top: stage.bubbleY,
              width: bubbleWidth,
              maxHeight: Math.max(180, viewport.height - 24),
            }}
          >
            <div className="nester-bubble-in" key={`${bubbleMode}-${stepIndex}`}>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-amber-200/30 bg-amber-200/10 text-amber-100">
                  <Glasses className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-100/85">
                  {eyebrow}
                </p>
                <span className="ml-auto flex shrink-0 items-center gap-1.5">
                  {bubbleMode === 'tour' ? (
                    <span className="text-[10px] font-medium text-ink-muted">
                      {stepIndex + 1}/{TOUR_STEPS.length}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={closeBubble}
                      aria-label="Fermer le message d’Onyx"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                    </button>
                  )}
                </span>
              </div>

              {bubbleMode === 'tour' ? (
                <div className="mt-3 h-0.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-amber-200/80 transition-[width] duration-300"
                    style={{ width: `${((stepIndex + 1) / TOUR_STEPS.length) * 100}%` }}
                  />
                </div>
              ) : null}

              {bubbleMode === 'intro' ? (
                <>
                  <p className="mt-3 text-sm font-semibold tracking-tight">
                    Salut Boss, moi c’est Onyx.
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                    Je te fais visiter Onyx Boot, une étape à la fois. Tu peux arrêter quand tu veux.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={closeBubble}
                      className="inline-flex items-center rounded-lg border border-white/14 bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
                    >
                      Plus tard
                    </button>
                    <button
                      ref={primaryRef}
                      type="button"
                      onClick={beginTour}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[11px] font-semibold text-accent-contrast transition-opacity hover:opacity-90"
                    >
                      Oui, montre-moi
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>
                </>
              ) : null}

              {bubbleMode === 'menu' ? (
                <>
                  <p className="mt-3 text-sm font-semibold tracking-tight">Un coup de main ?</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                    Je peux reprendre la visite, ou m’en aller. Si je pars, tu me rappelles dans les
                    réglages.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setLeaveOpen(true);
                      }}
                      className="inline-flex items-center rounded-lg border border-rose-300/25 bg-rose-300/[0.07] px-3 py-1.5 text-[11px] font-medium text-rose-100 transition-colors hover:bg-rose-300/[0.12]"
                    >
                      M’en aller
                    </button>
                    <button
                      ref={primaryRef}
                      type="button"
                      onClick={beginTour}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[11px] font-semibold text-accent-contrast transition-opacity hover:opacity-90"
                    >
                      Refaire la visite
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>
                </>
              ) : null}

              {bubbleMode === 'farewell' ? (
                <>
                  <p className="mt-3 text-sm font-semibold tracking-tight">À bientôt !</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                    Clique sur moi si tu as besoin de moi. Je reste dans le coin, sans faire de
                    bruit.
                  </p>
                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setFarewell(false)}
                      className="inline-flex items-center rounded-lg border border-white/14 bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
                    >
                      D’accord
                    </button>
                  </div>
                </>
              ) : null}

              {bubbleMode === 'tour' ? (
                <>
                  <p className="mt-3 text-sm font-semibold tracking-tight">{step.title}</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">{step.body}</p>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => finishTour(false)}
                      className="text-[11px] font-medium text-ink-muted underline-offset-2 transition-colors hover:text-ink-secondary hover:underline"
                    >
                      Passer
                    </button>
                    <div className="flex items-center gap-1.5">
                      {stepIndex > 0 ? (
                        <button
                          type="button"
                          onClick={() => setStepIndex((current) => Math.max(0, current - 1))}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/14 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                          Précédent
                        </button>
                      ) : null}
                      <button
                        ref={primaryRef}
                        type="button"
                        onClick={goNext}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[11px] font-semibold text-accent-contrast transition-opacity hover:opacity-90"
                      >
                        {isLastStep ? 'Terminer' : 'Suivant'}
                        {isLastStep ? null : (
                          <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        ) : null}

        <div
          ref={charRef}
          className="pointer-events-none absolute z-[78] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            transformOrigin: 'left bottom',
            transform: `translate3d(${Math.round(stage.charX)}px, ${Math.round(stage.charY)}px, 0) scale(${idleCompact ? idleScale : 1})`,
          }}
        >
          <button
            type="button"
            onClick={handleCharacterClick}
            disabled={leaving}
            aria-label="Onyx, ton compagnon de visite"
            title={
              tourOpen
                ? 'Onyx — cliquer pour le laisser partir'
                : 'Onyx — cliquer pour ouvrir son menu'
            }
            className="nester-hover pointer-events-auto block cursor-pointer rounded-2xl border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/70"
          >
            <OnyxMascot
              expression={talking || leaving ? 'happy' : tourOpen ? 'neutral' : 'neutral'}
              pose={tourOpen && spot && !measuring ? 'point' : waving ? 'wave' : 'float'}
              size={112}
              animated={!reducedMotion}
              className={leaving ? 'opacity-60 transition-opacity' : ''}
            />
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={leaveOpen}
        onClose={() => setLeaveOpen(false)}
        onConfirm={confirmLeave}
        title="Onyx s’en va ?"
        description="Il quittera l’écran. Aucune donnée n’est supprimée."
        confirmLabel="Oui, au revoir"
        cancelLabel="Rester"
      >
        <p className="text-xs leading-relaxed text-ink-secondary">
          Tu pourras le rappeler dans{' '}
          <strong className="text-ink-primary">Réglages → Compagnon Onyx</strong>.
        </p>
      </ConfirmDialog>
    </>
  );
}
