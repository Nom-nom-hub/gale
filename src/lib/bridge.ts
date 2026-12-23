import type {
  CaptureKind,
  CheckResult,
  ConfigPatch,
  GaleBridge,
  GaleConfig,
  LocalModelInfo,
  LocalModelsResult,
  ModelPatch,
  OverlayEvent,
  PermissionState,
  PublicModelChoice,
  RunUpdate,
  ScreenSource,
  StartRunResult,
} from '../types';

const CONFIG_KEY = 'gale.preview.config.v2';
const PERMISSION_KEY = 'gale.preview.permissions.v1';

const PREVIEW_LOCAL_MODELS: LocalModelInfo[] = [
  { name: 'gemma3:12b', vision: true },
  { name: 'llama3.2-vision:11b', vision: true },
  { name: 'llama3.2:3b', vision: false },
  { name: 'qwen2.5vl:7b', vision: true },
];
const PREVIEW_IMAGE = { width: 1280, height: 720, kb: 96 };
const PREVIEW_DEFAULT_TIMEOUT_SEC = 180;

function cleanBaseUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    url.pathname = url.pathname
      .replace(/\/+$/, '')
      .replace(/\/chat\/completions$/i, '')
      .replace(/\/models$/i, '');
    url.hash = '';
    url.search = '';
    return url.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function cleanTimeoutSec(raw: unknown): number {
  const value = Number(raw);
  if (!Number.isFinite(value)) return PREVIEW_DEFAULT_TIMEOUT_SEC;
  return Math.min(600, Math.max(15, Math.round(value)));
}

function readLocalConfig(): GaleConfig {
  try {
    const raw = window.localStorage.getItem(CONFIG_KEY);
    if (!raw) return { onboarded: false, model: { mode: 'demo' }, requestTimeoutSec: PREVIEW_DEFAULT_TIMEOUT_SEC };
    const parsed = JSON.parse(raw) as { onboarded?: unknown; model?: Partial<PublicModelChoice>; requestTimeoutSec?: unknown };
    let model: PublicModelChoice = { mode: 'demo' };
    if (parsed.model?.mode === 'local' && typeof parsed.model.model === 'string' && parsed.model.model.trim()) {
      model = {
        mode: 'local',
        baseUrl: cleanBaseUrl(parsed.model.baseUrl) ?? 'http://127.0.0.1:11434/v1',
        model: parsed.model.model.trim(),
      };
    } else if (
      parsed.model?.mode === 'cloud' &&
      typeof parsed.model.model === 'string' &&
      parsed.model.model.trim() &&
      cleanBaseUrl(parsed.model.baseUrl)
    ) {
      model = {
        mode: 'cloud',
        baseUrl: cleanBaseUrl(parsed.model.baseUrl) as string,
        model: parsed.model.model.trim(),
        hasKey: parsed.model.hasKey === true,
      };
    }
    return { onboarded: parsed.onboarded === true, model, requestTimeoutSec: cleanTimeoutSec(parsed.requestTimeoutSec) };
  } catch {
    return { onboarded: false, model: { mode: 'demo' }, requestTimeoutSec: PREVIEW_DEFAULT_TIMEOUT_SEC };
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

function mergePreviewConfig(current: GaleConfig, patch: ConfigPatch): GaleConfig {
  const next: GaleConfig = {
    onboarded: typeof patch?.onboarded === 'boolean' ? patch.onboarded : current.onboarded,
    model: current.model,
    requestTimeoutSec:
      patch?.requestTimeoutSec === undefined ? current.requestTimeoutSec : cleanTimeoutSec(patch.requestTimeoutSec),
  };
  const model: ModelPatch | undefined = patch?.model;
  if (model && typeof model === 'object') {
    if (model.mode === 'demo') {
      next.model = { mode: 'demo' };
    } else if (model.mode === 'local') {
      const name = typeof model.model === 'string' ? model.model.trim() : '';
      if (name) next.model = { mode: 'local', baseUrl: 'http://127.0.0.1:11434/v1', model: name };
    } else if (model.mode === 'cloud') {
      const baseUrl = cleanBaseUrl(model.baseUrl);
      const name = typeof model.model === 'string' ? model.model.trim() : '';
      const incoming = typeof model.apiKey === 'string' ? model.apiKey.trim() : '';
      const saved = current.model.mode === 'cloud' ? current.model.hasKey : false;
      const hasKey = incoming.length > 0 || (saved && model.clearKey !== true);
      if (baseUrl && name && hasKey) next.model = { mode: 'cloud', baseUrl, model: name, hasKey: true };
    }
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

/** Fake run used by the browser preview, so the run panel can be reviewed without Electron. */
const previewRun = (() => {
  const listeners = new Set<(update: RunUpdate) => void>();
  let token = 0;
  let pendingConfirm: ((allow: boolean) => void) | null = null;

  const emit = (update: RunUpdate) => {
    for (const listener of listeners) listener(update);
  };

  const stop = (): boolean => {
    token += 1;
    const resolve = pendingConfirm;
    pendingConfirm = null;
    resolve?.(false);
    return true;
  };

  const start = async (prompt: string): Promise<StartRunResult> => {
    const config = readLocalConfig();
    if (config.model.mode === 'demo') return { ok: false, error: 'no-model' };
    stop();
    const run = ++token;
    const limit = 20;
    const steps: RunUpdate['steps'] = [];
    const alive = () => run === token;
    const pause = async (ms: number) => {
      const slices = Math.max(1, Math.round(ms / 50));
      for (let index = 0; index < slices; index += 1) {
        if (!alive()) return false;
        await wait(50);
      }
      return alive();
    };

    const script = prompt.toLowerCase().includes('pay') || prompt.toLowerCase().includes('checkout');
    const sendLabel = script ? 'Pay now' : 'Send';

    void (async () => {
      emit({ phase: 'thinking', text: 'Thinking', count: 0, limit, steps: [], confirm: null });
      if (!(await pause(600))) return;
      // A cold local model counts the seconds while it loads.
      emit({ phase: 'loading', text: 'Loading model · 1s', count: 0, limit, steps: [], confirm: null, image: PREVIEW_IMAGE });
      if (!(await pause(850))) return;
      emit({ phase: 'loading', text: 'Loading model · 2s', count: 0, limit, steps: [], confirm: null, image: PREVIEW_IMAGE });
      if (!(await pause(850))) return;
      if (script) {
        emit({
          phase: 'confirm',
          text: `Clicking ${sendLabel}`,
          count: 0,
          limit,
          steps: [],
          confirm: {
            id: 'preview-confirm',
            title: 'Gale needs your OK',
            detail: '“Checkout” looks like a payment screen. Gale will ask before it clicks or types there.',
            actionText: `Clicking ${sendLabel}`,
          },
        });
        const allow = await new Promise<boolean>((resolve) => {
          pendingConfirm = resolve;
        });
        pendingConfirm = null;
        if (!alive()) return;
        if (!allow) {
          emit({ phase: 'stopped', text: 'Stopped.', count: 0, limit, steps: [], finalMessage: 'Stopped. Gale did nothing there.', confirm: null, code: 'stopped' });
          return;
        }
      }

      steps.push({ index: 1, text: `Clicking ${sendLabel}`, state: 'active' });
      emit({ phase: 'acting', text: `Clicking ${sendLabel}`, count: 1, limit, steps: steps.map((s) => ({ ...s })), confirm: null, image: PREVIEW_IMAGE });
      if (!(await pause(1500))) return;
      steps[0].state = 'done';
      steps.push({ index: 2, text: 'Typing “Thanks, I will review the draft.”', state: 'active' });
      emit({ phase: 'acting', text: 'Typing “Thanks, I will review the draft.”', count: 2, limit, steps: steps.map((s) => ({ ...s })), confirm: null, image: PREVIEW_IMAGE });
      if (!(await pause(1100))) return;
      steps[1].state = 'done';
      steps.push({ index: 3, text: 'Pressing Ctrl + S', state: 'active' });
      emit({ phase: 'acting', text: 'Pressing Ctrl + S', count: 3, limit, steps: steps.map((s) => ({ ...s })), confirm: null, image: PREVIEW_IMAGE });
      if (!(await pause(900))) return;
      steps[2].state = 'done';
      emit({
        phase: 'done',
        text: 'Done. This was a preview run in the browser.',
        count: 3,
        limit,
        steps: steps.map((s) => ({ ...s })),
        finalMessage: 'Done. This was a preview run in the browser. No mouse or keyboard actions were sent.',
        confirm: null,
        code: 'done',
        image: PREVIEW_IMAGE,
      });
    })();

    return { ok: true };
  };

  return {
    start,
    stop,
    respondConfirm: (id: string, allow: boolean): boolean => {
      if (id !== 'preview-confirm' || !pendingConfirm) return false;
      const resolve = pendingConfirm;
      pendingConfirm = null;
      resolve(allow);
      return true;
    },
    subscribe: (callback: (update: RunUpdate) => void) => {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },
  };
})();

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
    return writeLocalConfig(mergePreviewConfig(current, patch ?? {}));
  },
  getAppInfo: async () => ({ version: '0.2.1', platform: 'web', isPackaged: false }),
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
  getCaptureSource: async (_kind: CaptureKind): Promise<ScreenSource | null> => null,
  discoverLocalModels: async (options): Promise<LocalModelsResult> => {
    await wait(420);
    const baseUrl = cleanBaseUrl(options?.baseUrl) ?? 'http://127.0.0.1:11434/v1';
    return { found: true, models: PREVIEW_LOCAL_MODELS.map((model) => ({ ...model })), baseUrl };
  },
  checkCloud: async (options): Promise<CheckResult> => {
    const baseUrl = cleanBaseUrl(options?.baseUrl);
    if (!baseUrl) return { ok: false, message: 'Enter a valid http or https base URL.' };
    const incoming = typeof options?.apiKey === 'string' ? options.apiKey.trim() : '';
    const saved = readLocalConfig().model;
    const hasSaved =
      saved.mode === 'cloud' && saved.hasKey && cleanBaseUrl(saved.baseUrl) === baseUrl;
    if (!incoming && !hasSaved) return { ok: false, message: 'Paste an API key first.' };
    await wait(450);
    return { ok: true, message: 'Connected. This is the browser preview, so nothing was sent.' };
  },
  startRun: (prompt) => previewRun.start(prompt),
  stopRun: async () => previewRun.stop(),
  respondConfirm: async (id, allow) => previewRun.respondConfirm(id, allow),
  onRunUpdate: (callback) => previewRun.subscribe(callback),
  onOverlayEvent: (_callback) => () => undefined,
  setWindowHeight: () => undefined,
  closeWindow: () => undefined,
};

export const bridge: GaleBridge = window.gale ?? previewBridge;

export const isDesktop = bridge.isDesktop;

export type { OverlayEvent };
