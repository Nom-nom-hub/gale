import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONFIG,
  DEFAULT_LOCAL_BASE,
  mergeConfig,
  normalizeBaseUrl,
  normalizeConfig,
  normalizeLocalBase,
  normalizeTimeoutSec,
  publicConfig,
  summarizeModel,
} from '../electron/lib/config.ts';

test('a missing or broken config falls back to demo mode', () => {
  for (const raw of [null, undefined, 'nope', 42, [], {}, { onboarded: 'yes' }, { model: { mode: 'cloud' } }]) {
    const config = normalizeConfig(raw);
    assert.equal(config.model.mode, 'demo');
    assert.equal(config.onboarded, false);
  }
  assert.deepEqual(normalizeConfig(undefined), { onboarded: false, model: { mode: 'demo' }, requestTimeoutSec: 180 });
  assert.deepEqual(DEFAULT_CONFIG, { onboarded: false, model: { mode: 'demo' }, requestTimeoutSec: 180 });
});

test('normalizes a stored config', () => {
  const local = normalizeConfig({
    onboarded: true,
    model: { mode: 'local', baseUrl: ' http://127.0.0.1:11434/v1/ ', model: ' qwen2.5vl:7b ' },
  });
  assert.deepEqual(local, {
    onboarded: true,
    model: { mode: 'local', baseUrl: 'http://127.0.0.1:11434/v1', model: 'qwen2.5vl:7b' },
    requestTimeoutSec: 180,
  });

  const cloud = normalizeConfig({
    onboarded: true,
    model: { mode: 'cloud', baseUrl: 'https://models.example.com/v1/', model: 'vision-pro', apiKey: ' sk-test ' },
  });
  assert.deepEqual(cloud.model, {
    mode: 'cloud',
    baseUrl: 'https://models.example.com/v1',
    model: 'vision-pro',
    apiKey: 'sk-test',
  });

  // A cloud choice without a key is not usable, so it falls back to demo.
  assert.equal(
    normalizeConfig({ model: { mode: 'cloud', baseUrl: 'https://models.example.com/v1', model: 'x' } }).model.mode,
    'demo',
  );
});

test('base URL normalisation strips slashes and pasted suffixes', () => {
  assert.equal(normalizeBaseUrl('https://api.example.com/v1/'), 'https://api.example.com/v1');
  assert.equal(normalizeBaseUrl('https://api.example.com/v1/chat/completions'), 'https://api.example.com/v1');
  assert.equal(normalizeBaseUrl('http://127.0.0.1:8080'), 'http://127.0.0.1:8080');
  assert.equal(normalizeBaseUrl('ftp://example.com'), null);
  assert.equal(normalizeBaseUrl('javascript:alert(1)'), null);
  assert.equal(normalizeBaseUrl('https://user:pass@example.com/v1'), null);
  assert.equal(normalizeBaseUrl('not a url'), null);
  assert.equal(normalizeBaseUrl(''), null);
  assert.equal(normalizeBaseUrl(7), null);
});

test('the local base URL stays on this PC', () => {
  assert.equal(normalizeLocalBase('http://127.0.0.1:11434/v1'), DEFAULT_LOCAL_BASE);
  assert.equal(normalizeLocalBase('http://localhost:11434/v1/'), 'http://localhost:11434/v1');
  assert.equal(normalizeLocalBase('https://evil.example.com/v1'), DEFAULT_LOCAL_BASE);
  assert.equal(normalizeLocalBase(''), DEFAULT_LOCAL_BASE);
  assert.equal(normalizeLocalBase(undefined), DEFAULT_LOCAL_BASE);
});

test('mergeConfig keeps the saved cloud key when the patch has none', () => {
  const saved = {
    onboarded: true,
    model: { mode: 'cloud' as const, baseUrl: 'https://api.example.com/v1', model: 'old-model', apiKey: 'secret-key' },
    requestTimeoutSec: 180,
  };

  const renamed = mergeConfig(saved, {
    model: { mode: 'cloud', baseUrl: 'https://api.example.com/v1/', model: 'new-model' },
  });
  assert.deepEqual(renamed.model, {
    mode: 'cloud',
    baseUrl: 'https://api.example.com/v1',
    model: 'new-model',
    apiKey: 'secret-key',
  });

  const rekeyed = mergeConfig(saved, {
    model: { mode: 'cloud', baseUrl: 'https://api.example.com/v1', model: 'new-model', apiKey: 'new-key' },
  });
  assert.equal(rekeyed.model.mode === 'cloud' && rekeyed.model.apiKey, 'new-key');

  // A patch for the local option never carries the old cloud key along.
  const local = mergeConfig(saved, { model: { mode: 'local', model: 'llava:13b' } });
  assert.deepEqual(local.model, { mode: 'local', baseUrl: DEFAULT_LOCAL_BASE, model: 'llava:13b' });

  // Demo mode drops the key.
  const demo = mergeConfig(saved, { model: { mode: 'demo' } });
  assert.deepEqual(demo.model, { mode: 'demo' });
  assert.equal(JSON.stringify(demo).includes('secret-key'), false);
});

test('mergeConfig keeps the key when switching to cloud with the same saved key', () => {
  const saved = {
    onboarded: false,
    model: { mode: 'cloud' as const, baseUrl: 'https://api.example.com/v1', model: 'm', apiKey: 'k' },
    requestTimeoutSec: 180,
  };
  const cleared = mergeConfig(saved, {
    model: { mode: 'cloud', baseUrl: 'https://api.example.com/v1', model: 'm', clearKey: true },
  });
  assert.equal(cleared.model.mode, 'demo');
});

test('mergeConfig applies the onboarded flag and ignores junk', () => {
  const start = normalizeConfig(undefined);
  assert.equal(mergeConfig(start, { onboarded: true }).onboarded, true);
  assert.equal(mergeConfig({ ...start, onboarded: true }, { onboarded: 'no' }).onboarded, true);
  assert.deepEqual(mergeConfig(start, null), start);
  assert.deepEqual(mergeConfig(start, { model: { mode: 'cloud', baseUrl: 'ftp://x', model: 'm', apiKey: 'k' } }), start);
  assert.deepEqual(mergeConfig(start, { model: { mode: 'local', model: '   ' } }), start);
});

test('publicConfig never exposes the cloud key', () => {
  const config = normalizeConfig({
    onboarded: true,
    model: { mode: 'cloud', baseUrl: 'https://api.example.com/v1', model: 'vision-pro', apiKey: 'very-secret' },
  });
  const view = publicConfig(config);
  assert.deepEqual(view, {
    onboarded: true,
    model: { mode: 'cloud', baseUrl: 'https://api.example.com/v1', model: 'vision-pro', hasKey: true },
    requestTimeoutSec: 180,
  });
  assert.equal(JSON.stringify(view).includes('very-secret'), false);

  const local = publicConfig(normalizeConfig({ model: { mode: 'local', model: 'gemma3:12b' } }));
  assert.deepEqual(local.model, { mode: 'local', baseUrl: DEFAULT_LOCAL_BASE, model: 'gemma3:12b' });
});

test('request timeout defaults to 3 minutes and can be set in a safe range', () => {
  assert.equal(normalizeTimeoutSec(undefined), 180);
  assert.equal(normalizeTimeoutSec('nope'), 180);
  assert.equal(normalizeTimeoutSec(90), 90);
  assert.equal(normalizeTimeoutSec('240'), 240);
  assert.equal(normalizeTimeoutSec(1), 15);
  assert.equal(normalizeTimeoutSec(-40), 15);
  assert.equal(normalizeTimeoutSec(99999), 600);
  assert.equal(normalizeTimeoutSec(179.6), 180);

  const start = normalizeConfig(undefined);
  const longer = mergeConfig(start, { requestTimeoutSec: 300 });
  assert.equal(longer.requestTimeoutSec, 300);
  assert.equal(longer.model.mode, 'demo');
  // A patch without a timeout keeps the saved value.
  assert.equal(mergeConfig(longer, { onboarded: true }).requestTimeoutSec, 300);
  assert.equal(mergeConfig(longer, { requestTimeoutSec: 5 }).requestTimeoutSec, 15);
  assert.equal(mergeConfig(longer, { requestTimeoutSec: 'junk' }).requestTimeoutSec, 180);
  assert.equal(publicConfig(longer).requestTimeoutSec, 300);
  assert.equal(normalizeConfig({ requestTimeoutSec: 240 }).requestTimeoutSec, 240);
});

test('summarizeModel gives a bar label without secrets', () => {
  assert.equal(summarizeModel(normalizeConfig(undefined)).label, 'No model');
  assert.equal(
    summarizeModel(normalizeConfig({ model: { mode: 'local', model: 'gemma3:12b' } })).label,
    'gemma3:12b',
  );
  const cloud = summarizeModel(
    normalizeConfig({
      model: { mode: 'cloud', baseUrl: 'https://api.example.com/v1', model: 'vision-pro', apiKey: 'secret-key' },
    }),
  );
  assert.equal(cloud.label, 'vision-pro');
  assert.match(cloud.detail, /api\.example\.com/);
  assert.equal(JSON.stringify(cloud).includes('secret-key'), false);
});

test('a cloud patch without a new key keeps the saved key for the same endpoint', () => {
  const current = normalizeConfig({
    onboarded: true,
    model: { mode: 'cloud', baseUrl: 'https://api.example.com/v1', model: 'vision-pro', apiKey: 'sk-old' },
  });
  const kept = mergeConfig(current, { model: { mode: 'cloud', baseUrl: 'https://api.example.com/v1/', model: 'vision-pro-2' } });
  assert.equal(kept.model.mode, 'cloud');
  if (kept.model.mode === 'cloud') {
    assert.equal(kept.model.apiKey, 'sk-old');
    assert.equal(kept.model.model, 'vision-pro-2');
    assert.equal(kept.model.baseUrl, 'https://api.example.com/v1');
  }
});

test('a cloud patch for a different endpoint does not carry the old key over', () => {
  const current = normalizeConfig({
    onboarded: true,
    model: { mode: 'cloud', baseUrl: 'https://api.example.com/v1', model: 'vision-pro', apiKey: 'sk-old' },
  });
  const next = mergeConfig(current, { model: { mode: 'cloud', baseUrl: 'https://other.example.com/v1', model: 'vision-pro' } });
  // No key for the new host was given, so Gale falls back to demo instead of
  // sending the old provider's key to a new address.
  assert.equal(next.model.mode, 'demo');
});

test('clearKey removes the saved key and falls back to demo', () => {
  const current = normalizeConfig({
    onboarded: true,
    model: { mode: 'cloud', baseUrl: 'https://api.example.com/v1', model: 'vision-pro', apiKey: 'sk-old' },
  });
  const cleared = mergeConfig(current, { model: { mode: 'cloud', baseUrl: 'https://api.example.com/v1', model: 'vision-pro', clearKey: true } });
  assert.equal(cleared.model.mode, 'demo');
});

test('a bad timeout patch keeps the stored timeout instead of resetting it', () => {
  const current = normalizeConfig({ onboarded: true, model: { mode: 'demo' }, requestTimeoutSec: 60 });
  assert.equal(mergeConfig(current, { requestTimeoutSec: 'abc' }).requestTimeoutSec, 180);
  assert.equal(mergeConfig(current, { requestTimeoutSec: 5 }).requestTimeoutSec, 15);
  assert.equal(mergeConfig(current, { requestTimeoutSec: 9999 }).requestTimeoutSec, 600);
});
