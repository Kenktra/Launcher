/**
 * Lecture réelle de la batterie via l'API navigateur `getBattery()`.
 * Aucune valeur n'est inventée : sans API ou en cas d'erreur, rien n'est signalé.
 */
export interface BatteryInfo {
  level: number;
  charging: boolean;
}

interface BatteryManagerLike {
  level?: unknown;
  charging?: unknown;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

type NavigatorWithBattery = Navigator & { getBattery?: () => Promise<BatteryManagerLike> };

export function batteryPercent(level: unknown): number | null {
  if (typeof level !== 'number' || !Number.isFinite(level)) return null;
  const clamped = Math.min(1, Math.max(0, level));
  return Math.round(clamped * 100);
}

export function batteryInfoFrom(manager: BatteryManagerLike): BatteryInfo | null {
  const level = batteryPercent(manager.level);
  if (level === null) return null;
  return { level, charging: manager.charging === true };
}

export function batteryApiSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  return typeof (navigator as NavigatorWithBattery).getBattery === 'function';
}

export async function readBatteryInfo(): Promise<BatteryInfo | null> {
  if (!batteryApiSupported()) return null;
  try {
    const manager = await (navigator as NavigatorWithBattery).getBattery!();
    return batteryInfoFrom(manager);
  } catch {
    return null;
  }
}

/**
 * S'abonne aux changements réels de batterie. Appelle immédiatement `onChange`
 * avec les informations disponibles (ou `null`). Retourne une fonction de
 * désabonnement sûre même si la promesse n'est pas encore résolue.
 */
export function subscribeBatteryInfo(onChange: (info: BatteryInfo | null) => void): () => void {
  let cancelled = false;
  let cleanup: (() => void) | null = null;
  if (!batteryApiSupported()) {
    onChange(null);
    return () => undefined;
  }
  void (async () => {
    try {
      const manager = await (navigator as NavigatorWithBattery).getBattery!();
      if (cancelled) return;
      const update = () => {
        if (!cancelled) onChange(batteryInfoFrom(manager));
      };
      update();
      if (typeof manager.addEventListener === 'function') {
        manager.addEventListener('levelchange', update);
        manager.addEventListener('chargingchange', update);
        cleanup = () => {
          manager.removeEventListener?.('levelchange', update);
          manager.removeEventListener?.('chargingchange', update);
        };
      }
    } catch {
      if (!cancelled) onChange(null);
    }
  })();
  return () => {
    cancelled = true;
    cleanup?.();
  };
}
