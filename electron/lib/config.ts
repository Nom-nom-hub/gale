/**
 * Gale config: onboarding flag and the chosen model.
 *
 * The config lives in one JSON file in the app's user-data folder. The cloud
 * key is stored there and never sent back to the window. Public helpers are
 * pure so they can be tested without Electron.
 */

export type ModelChoice =
  | { mode: 'demo' }
  | { mode: 'local'; baseUrl: string; model: string }
  | { mode: 'cloud'; baseUrl: string; model: string; apiKey: string };

export type GaleConfig = {
  onboarded: boolean;
  model: ModelChoice;
  /** How long Gale waits for one model answer before it retries once. */
  requestTimeoutSec: number;
};

/** Config as the window may see it: the cloud key is replaced by a flag. */
export type PublicModelChoice =
  | { mode: 'demo' }
  | { mode: 'local'; baseUrl: string; model: string }
  | { mode: 'cloud'; baseUrl: string; model: string; hasKey: boolean };

export type PublicConfig = {
  onboarded: boolean;
  model: PublicModelChoice;
  requestTimeoutSec: number;
};

export type ModelPatch = {
  mode?: 'demo' | 'local' | 'cloud';
  baseUrl?: string;
  model?: string;
  apiKey?: string;
  /** Set to true to remove a saved key. */
  clearKey?: boolean;
};

export const LOCAL_HOST = '127.0.0.1:11434';
export const DEFAULT_LOCAL_BASE = 'http://127.0.0.1:11434/v1';
export const OLLAMA_TAGS_URL = 'http://127.0.0.1:11434/api/tags';

/** A cold local model can take minutes to answer its first request. */
export const DEFAULT_REQUEST_TIMEOUT_SEC = 180;
export const MIN_REQUEST_TIMEOUT_SEC = 15;
export const MAX_REQUEST_TIMEOUT_SEC = 600;

export const DEFAULT_CONFIG: GaleConfig = {
  onboarded: false,
  model: { mode: 'demo' },
  requestTimeoutSec: DEFAULT_REQUEST_TIMEOUT_SEC,
};

/** Clamps a timeout in seconds into the allowed range. Junk falls back to the default. */
export function normalizeTimeoutSec(raw: unknown): number {
  const value = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  if (!Number.isFinite(value)) return DEFAULT_REQUEST_TIMEOUT_SEC;
  return Math.min(MAX_REQUEST_TIMEOUT_SEC, Math.max(MIN_REQUEST_TIMEOUT_SEC, Math.round(value)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Cleans a base URL pasted by the user. Drops a trailing slash or a pasted
 * "/chat/completions" suffix. Accepts only http and https, with no embedded
 * user name or password.
 */
export function normalizeBaseUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let text = raw.trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    let path = url.pathname.replace(/\/+$/, '');
    path = path.replace(/\/chat\/completions$/i, '');
    path = path.replace(/\/models$/i, '');
    url.pathname = path;
    url.hash = '';
    url.search = '';
    text = url.toString();
  } catch {
    return null;
  }
  return text.replace(/\/+$/, '');
}

/** For the local option, Gale always talks to Ollama's own port on this PC. */
export function normalizeLocalBase(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return DEFAULT_LOCAL_BASE;
  const normalized = normalizeBaseUrl(raw);
  if (!normalized) return DEFAULT_LOCAL_BASE;
  try {
    const url = new URL(normalized);
    if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') return DEFAULT_LOCAL_BASE;
    return normalized;
  } catch {
    return DEFAULT_LOCAL_BASE;
  }
}

function cleanModelName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 200);
}

function cleanKey(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t]/g, '').trim().slice(0, 500);
}

function normalizeModelChoice(raw: unknown): ModelChoice {
  if (!isRecord(raw)) return { mode: 'demo' };
  const mode = raw.mode;
  if (mode === 'local') {
    const model = cleanModelName(raw.model);
    if (!model) return { mode: 'demo' };
    return { mode: 'local', baseUrl: normalizeLocalBase(raw.baseUrl), model };
  }
  if (mode === 'cloud') {
    const baseUrl = normalizeBaseUrl(raw.baseUrl);
    const model = cleanModelName(raw.model);
    const apiKey = cleanKey(raw.apiKey);
    if (!baseUrl || !model || !apiKey) return { mode: 'demo' };
    return { mode: 'cloud', baseUrl, model, apiKey };
  }
  return { mode: 'demo' };
}

/** Turns whatever is on disk into a valid config. Bad files fall back to demo mode. */
export function normalizeConfig(raw: unknown): GaleConfig {
  if (!isRecord(raw)) return { ...DEFAULT_CONFIG, model: { mode: 'demo' } };
  return {
    onboarded: raw.onboarded === true,
    model: normalizeModelChoice(raw.model),
    requestTimeoutSec: normalizeTimeoutSec(raw.requestTimeoutSec),
  };
}

/**
 * Applies a patch from the settings panel. A cloud patch without a new key
 * keeps the key already saved on this PC, so the user can rename the model or
 * edit the URL without pasting the key again. "demo" clears the saved key.
 */
export function mergeConfig(current: GaleConfig, patch: unknown): GaleConfig {
  const base: GaleConfig = normalizeConfig(current);
  if (!isRecord(patch)) return base;

  const next: GaleConfig = {
    onboarded: typeof patch.onboarded === 'boolean' ? patch.onboarded : base.onboarded,
    model: base.model,
    requestTimeoutSec:
      patch.requestTimeoutSec === undefined ? base.requestTimeoutSec : normalizeTimeoutSec(patch.requestTimeoutSec),
  };

  const modelPatch = patch.model;
  if (isRecord(modelPatch)) {
    if (modelPatch.mode === 'demo') {
      next.model = { mode: 'demo' };
    } else if (modelPatch.mode === 'local') {
      const model = cleanModelName(modelPatch.model);
      if (model) {
        next.model = { mode: 'local', baseUrl: normalizeLocalBase(modelPatch.baseUrl), model };
      }
    } else if (modelPatch.mode === 'cloud') {
      const baseUrl = normalizeBaseUrl(modelPatch.baseUrl);
      const model = cleanModelName(modelPatch.model);
      const incomingKey = modelPatch.clearKey === true ? '' : cleanKey(modelPatch.apiKey);
      // Only reuse the saved key for the same endpoint. A key is a secret for
      // one provider: pasting a new base URL must not send the old key there.
      const previousCloud = base.model.mode === 'cloud' ? base.model : null;
      const sameEndpoint = previousCloud !== null && previousCloud.baseUrl === baseUrl;
      const previousKey = sameEndpoint && previousCloud ? previousCloud.apiKey : '';
      const apiKey = incomingKey || (modelPatch.clearKey === true ? '' : previousKey);
      if (baseUrl && model && apiKey) {
        next.model = { mode: 'cloud', baseUrl, model, apiKey };
      } else if (modelPatch.clearKey === true || (baseUrl && model && !sameEndpoint)) {
        // A different endpoint with no key of its own: keep the stored config
        // out of the way instead of leaving the old key against a new host.
        next.model = { mode: 'demo' };
      }
    }
  }

  return next;
}

/** Strips the cloud key before the config crosses to the window. */
export function publicConfig(config: GaleConfig): PublicConfig {
  const clean = normalizeConfig(config);
  if (clean.model.mode === 'cloud') {
    return {
      onboarded: clean.onboarded,
      model: {
        mode: 'cloud',
        baseUrl: clean.model.baseUrl,
        model: clean.model.model,
        hasKey: clean.model.apiKey.length > 0,
      },
      requestTimeoutSec: clean.requestTimeoutSec,
    };
  }
  return { onboarded: clean.onboarded, model: clean.model, requestTimeoutSec: clean.requestTimeoutSec };
}

export type ModelSummary = {
  mode: 'demo' | 'local' | 'cloud';
  label: string;
  detail: string;
};

/** Short names for the bar pill and the activity panel. Never includes a key. */
export function summarizeModel(config: GaleConfig): ModelSummary {
  const model = normalizeConfig(config).model;
  if (model.mode === 'local') {
    return { mode: 'local', label: model.model, detail: `Local Ollama at ${LOCAL_HOST}` };
  }
  if (model.mode === 'cloud') {
    let host = 'cloud endpoint';
    try {
      host = new URL(model.baseUrl).host;
    } catch {
      // Keep the generic label.
    }
    return { mode: 'cloud', label: model.model, detail: `Cloud endpoint at ${host}` };
  }
  return { mode: 'demo', label: 'No model', detail: 'Demo mode. Set a model in Settings for real actions.' };
}
