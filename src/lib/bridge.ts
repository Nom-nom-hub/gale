import type { GaleBridge, GaleConfig, PermissionState, ScreenSource } from '../types';

const CONFIG_KEY = 'gale.preview.config.v1';
const PERMISSION_KEY = 'gale.preview.permissions.v1';

function readLocalConfig(): GaleConfig {
  try {
    const raw = window.localStorage.getItem(CONFIG_KEY);
    if (!raw) return { onboarded: false };
    const parsed = JSON.parse(raw) as Partial<GaleConfig>;
    return { onboarded: parsed.onboarded === true };
  } catch {
    return { onboarded: false };
  }
}

function writeLocalConfig(next: GaleConfig): GaleConfig {
  try {
    window.localStorage.setItem(CONFIG_KEY, JSON.stringify(next));
  } catch {
    // Storage can be unavailable in hardened browser contexts. Preview mode still works.
  }
  return next;
}

function readLocalPermissions(): Partial<Record<'screen' | 'microphone', PermissionState>> {
  try {
    const raw = window.localStorage.getItem(PERMISSION_KEY);
    return raw ? (JSON.parse(raw) as Partial<Record<'screen' | 'microphone', PermissionState>>) : {};
  } catch {
    return {};
  }
}

function writeLocalPermission(kind: 'screen' | 'microphone', value: PermissionState): void {
  try {
    window.localStorage.setItem(PERMISSION_KEY, JSON.stringify({ ...readLocalPermissions(), [kind]: value }));
  } catch {
    // Ignore storage failures in preview mode.
  }
}

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/**
 * Preview bridge used when the renderer runs in a normal browser (design review,
 * screenshots, `npm run dev:web`). The real desktop app supplies `window.gale`
 * from the Electron preload script.
 */
const previewBridge: GaleBridge = {
  isDesktop: false,
  initialConfig: readLocalConfig(),
  getConfig: async () => readLocalConfig(),
  setConfig: async (patch) => {
    const current = readLocalConfig();
    return writeLocalConfig({
      onboarded: typeof patch.onboarded === 'boolean' ? patch.onboarded : current.onboarded,
    });
  },
  getAppInfo: async () => ({ version: '0.1.0', platform: 'web', isPackaged: false }),
  getPermission: async (kind) => readLocalPermissions()[kind] ?? 'not-determined',
  requestScreenAccess: async () => {
    await wait(450);
    writeLocalPermission('screen', 'granted');
    return 'granted';
  },
  requestMicAccess: async () => {
    await wait(450);
    writeLocalPermission('microphone', 'granted');
    return 'granted';
  },
  getScreenSource: async (): Promise<ScreenSource | null> => null,
  setWindowHeight: () => undefined,
  closeWindow: () => undefined,
};

export const bridge: GaleBridge = window.gale ?? previewBridge;

export const isDesktop = bridge.isDesktop;
