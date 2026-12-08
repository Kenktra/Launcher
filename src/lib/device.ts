export type DeviceOS =
  | 'windows'
  | 'macos'
  | 'linux'
  | 'android'
  | 'ios'
  | 'chromeos'
  | 'unknown';

export type DeviceKind = 'desktop' | 'tablet' | 'mobile' | 'unknown';

export type DesktopPlatform = 'windows' | 'macos' | 'linux';

export interface DetectedDevice {
  os: DeviceOS;
  kind: DeviceKind;
  label: string;
  browser: string;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  /** Plateforme d'installation correspondante, uniquement sur ordinateur. */
  desktopPlatform: DesktopPlatform | null;
}

const OS_LABEL: Record<DeviceOS, string> = {
  windows: 'Windows',
  macos: 'macOS',
  linux: 'Linux',
  android: 'Android',
  ios: 'iOS',
  chromeos: 'ChromeOS',
  unknown: 'Appareil inconnu',
};

function detectBrowser(ua: string): string {
  if (/EdgiOS|Edg\//i.test(ua)) return 'Edge';
  if (/OPR\/|Opera/i.test(ua)) return 'Opera';
  if (/CriOS|Chrome\//i.test(ua)) return 'Chrome';
  if (/FxiOS|Firefox\//i.test(ua)) return 'Firefox';
  if (/Safari\//i.test(ua)) return 'Safari';
  return 'Navigateur';
}

/**
 * Détection volontairement simple et testable : elle sert à proposer le bon
 * point d'entrée (web, mobile ou installateur de bureau), jamais à prendre une
 * décision de sécurité.
 */
export function detectDevice(
  userAgent: string,
  options: { maxTouchPoints?: number } = {},
): DetectedDevice {
  const ua = userAgent || '';
  const maxTouchPoints = options.maxTouchPoints ?? 0;
  const browser = detectBrowser(ua);

  // Un iPhone contient aussi « like Mac OS X » : le tester avant l’iPadOS.
  if (/iPhone|iPod/i.test(ua)) {
    return {
      os: 'ios',
      kind: 'mobile',
      label: 'iPhone',
      browser,
      isMobile: true,
      isTablet: false,
      isDesktop: false,
      desktopPlatform: null,
    };
  }

  const isIPadOS = /Macintosh/i.test(ua) && maxTouchPoints > 1;
  if (isIPadOS || /iPad/i.test(ua)) {
    return {
      os: 'ios',
      kind: 'tablet',
      label: isIPadOS ? 'iPadOS' : 'iPad',
      browser,
      isMobile: false,
      isTablet: true,
      isDesktop: false,
      desktopPlatform: null,
    };
  }

  if (/Android/i.test(ua)) {
    const isTablet = !/Mobile/i.test(ua);
    return {
      os: 'android',
      kind: isTablet ? 'tablet' : 'mobile',
      label: isTablet ? 'Android (tablette)' : 'Android',
      browser,
      isMobile: !isTablet,
      isTablet,
      isDesktop: false,
      desktopPlatform: null,
    };
  }

  if (/CrOS/i.test(ua)) {
    return {
      os: 'chromeos',
      kind: 'desktop',
      label: 'ChromeOS',
      browser,
      isMobile: false,
      isTablet: false,
      isDesktop: true,
      desktopPlatform: null,
    };
  }

  if (/Windows/i.test(ua)) {
    return {
      os: 'windows',
      kind: 'desktop',
      label: 'Windows',
      browser,
      isMobile: false,
      isTablet: false,
      isDesktop: true,
      desktopPlatform: 'windows',
    };
  }

  if (/Macintosh|Mac OS X/i.test(ua)) {
    return {
      os: 'macos',
      kind: 'desktop',
      label: 'macOS',
      browser,
      isMobile: false,
      isTablet: false,
      isDesktop: true,
      desktopPlatform: 'macos',
    };
  }

  if (/Linux/i.test(ua)) {
    return {
      os: 'linux',
      kind: 'desktop',
      label: 'Linux',
      browser,
      isMobile: false,
      isTablet: false,
      isDesktop: true,
      desktopPlatform: 'linux',
    };
  }

  return {
    os: 'unknown',
    kind: 'unknown',
    label: OS_LABEL.unknown,
    browser,
    isMobile: false,
    isTablet: false,
    isDesktop: false,
    desktopPlatform: null,
  };
}
