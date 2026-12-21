/**
 * Model provider calls. Gale talks to two kinds of endpoint:
 *
 * - Local Ollama on this PC (a chat-completions API under /v1 and /api/tags
 *   for the pulled models).
 * - Any cloud endpoint the user configures, using the same chat-completions
 *   request shape. The key goes only to that address.
 *
 * No vendor is built in. `fetch` is injectable so tests can use a fake server.
 */

import { DEFAULT_LOCAL_BASE, normalizeBaseUrl } from './config.ts';

export type ChatContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string | ChatContentPart[];
};

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type ProviderErrorCode =
  | 'network'
  | 'timeout'
  | 'aborted'
  | 'auth'
  | 'not-found'
  | 'rate-limit'
  | 'server'
  | 'bad-response'
  | 'http';

export class ProviderError extends Error {
  code: ProviderErrorCode;
  status?: number;

  constructor(code: ProviderErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'ProviderError';
    this.code = code;
    this.status = status;
  }
}

export function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

function statusError(status: number, what: string): ProviderError {
  if (status === 401 || status === 403) {
    return new ProviderError('auth', `The ${what} refused the key. Check the API key.`, status);
  }
  if (status === 404) {
    return new ProviderError('not-found', `The ${what} was not found. Check the base URL and model name.`, status);
  }
  if (status === 429) {
    return new ProviderError('rate-limit', `The ${what} is busy right now. Try again in a moment.`, status);
  }
  if (status >= 500) {
    return new ProviderError('server', `The ${what} had a server error (${status}).`, status);
  }
  return new ProviderError('http', `The ${what} answered with an error (${status}).`, status);
}

async function request(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit,
  what: string,
  options: { signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<Response> {
  const timeoutMs = options.timeoutMs ?? 60_000;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener('abort', onAbort, { once: true });
  }

  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (timedOut) {
      throw new ProviderError('timeout', `The ${what} took too long to answer.`);
    }
    if (options.signal?.aborted) {
      throw new ProviderError('aborted', 'Stopped.');
    }
    void error;
    throw new ProviderError('network', `Could not reach the ${what}. Check that it is running and the address is right.`);
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onAbort);
  }
}

export type LocalModelsResult = {
  found: boolean;
  models: string[];
  baseUrl: string;
  error?: string;
};

/**
 * Looks for Ollama on this PC and lists the models the user has pulled.
 * Uses /api/tags on the local port; chat itself goes through /v1.
 */
export async function listLocalModels(options: {
  baseUrl?: string;
  tagsUrl?: string;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
  timeoutMs?: number;
} = {}): Promise<LocalModelsResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const baseUrl = options.baseUrl ?? DEFAULT_LOCAL_BASE;
  const tagsUrl = options.tagsUrl ?? 'http://127.0.0.1:11434/api/tags';
  try {
    const response = await request(
      fetchImpl,
      tagsUrl,
      { method: 'GET', headers: { Accept: 'application/json' } },
      'local model service',
      { signal: options.signal, timeoutMs: options.timeoutMs ?? 4000 },
    );
    if (!response.ok) {
      const error = statusError(response.status, 'local model service');
      return { found: false, models: [], baseUrl, error: error.message };
    }
    const data = (await response.json()) as unknown;
    const rawModels = Array.isArray((data as { models?: unknown })?.models) ? (data as { models: unknown[] }).models : [];
    const names = new Set<string>();
    for (const entry of rawModels) {
      if (typeof entry === 'string') {
        names.add(entry.trim());
      } else if (entry && typeof entry === 'object') {
        const record = entry as Record<string, unknown>;
        const name = typeof record.name === 'string' ? record.name : typeof record.model === 'string' ? record.model : '';
        if (name.trim()) names.add(name.trim());
      }
    }
    const models = [...names].filter(Boolean).sort((a, b) => a.localeCompare(b));
    return { found: true, models, baseUrl };
  } catch (error) {
    const message =
      error instanceof ProviderError
        ? error.code === 'timeout'
          ? 'No answer from the local model service on this PC.'
          : 'No local model service was found on this PC.'
        : 'No local model service was found on this PC.';
    return { found: false, models: [], baseUrl, error: message };
  }
}

export type ChatOptions = {
  baseUrl: string;
  model: string;
  messages: ChatMessage[];
  apiKey?: string;
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  temperature?: number;
};

function readMessageContent(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const choices = (data as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const first = choices[0] as { message?: { content?: unknown }; text?: unknown };
  const content = first?.message?.content ?? first?.text;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    const parts: string[] = [];
    for (const part of content) {
      if (typeof part === 'string') parts.push(part);
      else if (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string') {
        parts.push((part as { text: string }).text);
      }
    }
    return parts.join('');
  }
  return null;
}

/** One chat-completions call. Returns the raw reply text from the model. */
export async function chatCompletion(options: ChatOptions): Promise<string> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  if (!baseUrl) throw new ProviderError('network', 'The model address is not valid.');
  const model = options.model.trim();
  if (!model) throw new ProviderError('network', 'No model name is set.');

  const url = joinUrl(baseUrl, 'chat/completions');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (options.apiKey) headers.Authorization = `Bearer ${options.apiKey}`;

  const body = JSON.stringify({
    model,
    messages: options.messages,
    temperature: options.temperature ?? 0.1,
    stream: false,
  });

  const response = await request(fetchImpl, url, { method: 'POST', headers, body }, 'model endpoint', {
    signal: options.signal,
    timeoutMs: options.timeoutMs ?? 60_000,
  });

  if (!response.ok) throw statusError(response.status, 'model endpoint');

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new ProviderError('bad-response', 'The model endpoint sent a reply that was not JSON.');
  }
  const content = readMessageContent(data);
  if (content === null) {
    throw new ProviderError('bad-response', 'The model endpoint sent a reply without a message.');
  }
  return content;
}

export type CheckResult = { ok: boolean; message: string };

/** Checks a cloud endpoint by listing its models with the saved key. */
export async function checkCloud(options: {
  baseUrl: string;
  apiKey?: string;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<CheckResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  if (!baseUrl) return { ok: false, message: 'Enter a valid http or https base URL.' };
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.apiKey) headers.Authorization = `Bearer ${options.apiKey}`;
  try {
    const response = await request(fetchImpl, joinUrl(baseUrl, 'models'), { method: 'GET', headers }, 'model endpoint', {
      signal: options.signal,
      timeoutMs: options.timeoutMs ?? 10_000,
    });
    if (!response.ok) {
      throw statusError(response.status, 'model endpoint');
    }
    let count = 0;
    try {
      const data = (await response.json()) as { data?: unknown };
      if (Array.isArray(data?.data)) count = data.data.length;
    } catch {
      // A 200 answer is enough. Some servers return an empty body here.
    }
    return {
      ok: true,
      message: count > 0 ? `Connected. The endpoint lists ${count} model${count === 1 ? '' : 's'}.` : 'Connected to the endpoint.',
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof ProviderError ? error.message : 'Could not reach the model endpoint.',
    };
  }
}
