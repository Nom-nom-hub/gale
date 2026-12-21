import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  chatCompletion,
  checkCloud,
  DEFAULT_CHAT_TIMEOUT_MS,
  listLocalModels,
  modelSeesImages,
  ProviderError,
} from '../electron/lib/provider.ts';

type Handler = (req: http.IncomingMessage, body: string, res: http.ServerResponse) => void;

async function withServer(handler: Handler, run: (baseUrl: string) => Promise<void>): Promise<void> {
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => handler(req, body, res));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function json(res: http.ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

test('listLocalModels reads the pulled models from /api/tags and marks which can see images', async () => {
  let seenPath = '';
  await withServer(
    (req, _body, res) => {
      seenPath = req.url ?? '';
      json(res, 200, {
        models: [
          { name: 'qwen2.5vl:7b' },
          { name: 'gemma3:12b' },
          { model: 'llava:13b' },
          { name: 'llama3.2:3b' },
          { name: 'qwen2.5:7b' },
          { name: '' },
        ],
      });
    },
    async (base) => {
      const result = await listLocalModels({ baseUrl: `${base}/v1`, tagsUrl: `${base}/api/tags` });
      assert.equal(seenPath, '/api/tags');
      assert.deepEqual(result, {
        found: true,
        models: [
          { name: 'gemma3:12b', vision: true },
          { name: 'llama3.2:3b', vision: false },
          { name: 'llava:13b', vision: true },
          { name: 'qwen2.5:7b', vision: false },
          { name: 'qwen2.5vl:7b', vision: true },
        ],
        baseUrl: `${base}/v1`,
      });
    },
  );
});

test('the local service capability list decides whether a model can see images', async () => {
  await withServer(
    (_req, _body, res) =>
      json(res, 200, {
        models: [
          { name: 'my-text-model:latest', capabilities: ['completion', 'tools'] },
          { name: 'my-screen-model:latest', capabilities: ['completion', 'vision'] },
          // Capabilities win over the name: a vision-sounding name without the capability is not usable.
          { name: 'gemma3:12b', capabilities: ['completion'] },
          { name: 'custom-vl:7b', capabilities: ['vision'] },
        ],
      }),
    async (base) => {
      const result = await listLocalModels({ baseUrl: `${base}/v1`, tagsUrl: `${base}/api/tags` });
      assert.deepEqual(result.models, [
        { name: 'custom-vl:7b', vision: true },
        { name: 'gemma3:12b', vision: false },
        { name: 'my-screen-model:latest', vision: true },
        { name: 'my-text-model:latest', vision: false },
      ]);
    },
  );
});

test('modelSeesImages uses known image-capable names when no list is given', () => {
  for (const name of ['qwen2.5vl:7b', 'gemma3:12b', 'llava:13b', 'llama3.2-vision:11b', 'moondream:latest', 'minicpm-v:8b', 'pixtral:12b']) {
    assert.equal(modelSeesImages(name), true, `expected ${name} to see images`);
  }
  for (const name of ['llama3.2:3b', 'qwen2.5:7b', 'mistral:7b', 'phi4:14b', 'deepseek-r1:8b', 'gemma2:9b', 'nomic-embed-text:latest']) {
    assert.equal(modelSeesImages(name), false, `expected ${name} to be unusable for screen work`);
  }
  assert.equal(modelSeesImages('anything', ['completion', 'vision']), true);
  assert.equal(modelSeesImages('gemma3:12b', []), false);
  assert.equal(modelSeesImages('anything', 'vision'), false); // not a list: fall back to the name
});

test('the default chat timeout is 3 minutes for cold local model loads', () => {
  assert.equal(DEFAULT_CHAT_TIMEOUT_MS, 180_000);
});

test('listLocalModels reports a missing local service in plain words', async () => {
  const closed = await listLocalModels({ baseUrl: 'http://127.0.0.1:1/v1', tagsUrl: 'http://127.0.0.1:1/api/tags' });
  assert.equal(closed.found, false);
  assert.deepEqual(closed.models, []);
  assert.match(closed.error ?? '', /No local model service was found/);

  await withServer(
    (_req, _body, res) => json(res, 500, { error: 'boom' }),
    async (base) => {
      const failed = await listLocalModels({ baseUrl: `${base}/v1`, tagsUrl: `${base}/api/tags` });
      assert.equal(failed.found, false);
      assert.match(failed.error ?? '', /server error/);
    },
  );

  // An empty list is still a found service.
  await withServer(
    (_req, _body, res) => json(res, 200, { models: [] }),
    async (base) => {
      const empty = await listLocalModels({ baseUrl: `${base}/v1`, tagsUrl: `${base}/api/tags` });
      assert.deepEqual(empty, { found: true, models: [], baseUrl: `${base}/v1` });
    },
  );
});

test('chatCompletion posts the messages and reads the reply text', async () => {
  let captured: { path: string; method: string; auth: string | undefined; body: Record<string, unknown> } | null = null;
  await withServer(
    (req, body, res) => {
      captured = {
        path: req.url ?? '',
        method: req.method ?? '',
        auth: req.headers.authorization,
        body: JSON.parse(body) as Record<string, unknown>,
      };
      json(res, 200, { choices: [{ message: { role: 'assistant', content: '{"action":"done","summary":"All set."}' } }] });
    },
    async (base) => {
      const messages = [
        { role: 'system' as const, content: 'You are Gale.' },
        {
          role: 'user' as const,
          content: [
            { type: 'text' as const, text: 'Here is the screen.' },
            { type: 'image_url' as const, image_url: { url: 'data:image/jpeg;base64,AAAA' } },
          ],
        },
      ];
      const reply = await chatCompletion({
        baseUrl: `${base}/v1/`,
        model: 'vision-pro',
        apiKey: 'secret-key',
        messages,
      });
      assert.equal(reply, '{"action":"done","summary":"All set."}');
      assert.ok(captured);
      const seen = captured as { path: string; method: string; auth: string | undefined; body: Record<string, unknown> };
      assert.equal(seen.path, '/v1/chat/completions');
      assert.equal(seen.method, 'POST');
      assert.equal(seen.auth, 'Bearer secret-key');
      assert.equal(seen.body.model, 'vision-pro');
      assert.equal(seen.body.stream, false);
      assert.deepEqual(seen.body.messages, messages);
    },
  );
});

test('chatCompletion sends no auth header for a local model', async () => {
  let auth: string | undefined = 'unset';
  let path = '';
  await withServer(
    (req, body, res) => {
      auth = req.headers.authorization;
      path = req.url ?? '';
      const parsed = JSON.parse(body) as { model: string };
      json(res, 200, { choices: [{ message: { content: `echo:${parsed.model}` } }] });
    },
    async (base) => {
      const reply = await chatCompletion({
        baseUrl: `${base}/v1`,
        model: 'gemma3:12b',
        messages: [{ role: 'user', content: 'hi' }],
      });
      assert.equal(reply, 'echo:gemma3:12b');
      assert.equal(auth, undefined);
      assert.equal(path, '/v1/chat/completions');
    },
  );
});

test('chatCompletion reads array content parts', async () => {
  await withServer(
    (_req, _body, res) =>
      json(res, 200, { choices: [{ message: { content: [{ type: 'text', text: '{"action":' }, { type: 'text', text: '"done"}' }] } }] }),
    async (base) => {
      const reply = await chatCompletion({ baseUrl: `${base}/v1`, model: 'm', messages: [{ role: 'user', content: 'hi' }] });
      assert.equal(reply, '{"action":"done"}');
    },
  );
});

test('chatCompletion maps HTTP errors to plain messages', async () => {
  const cases: Array<[number, string, RegExp]> = [
    [401, 'auth', /refused the key/],
    [403, 'auth', /refused the key/],
    [404, 'not-found', /not found/],
    [429, 'rate-limit', /busy/],
    [503, 'server', /server error/],
    [400, 'http', /answered with an error/],
  ];
  for (const [status, code, pattern] of cases) {
    await withServer(
      (_req, _body, res) => json(res, status, { error: 'x' }),
      async (base) => {
        await assert.rejects(
          () => chatCompletion({ baseUrl: `${base}/v1`, model: 'm', messages: [{ role: 'user', content: 'hi' }] }),
          (error: unknown) => {
            assert.ok(error instanceof ProviderError);
            assert.equal(error.code, code);
            assert.equal(error.status, status);
            assert.match(error.message, pattern);
            return true;
          },
        );
      },
    );
  }
});

test('chatCompletion reports bad responses, network errors and timeouts', async () => {
  await withServer(
    (_req, _body, res) => {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('not json');
    },
    async (base) => {
      await assert.rejects(
        () => chatCompletion({ baseUrl: `${base}/v1`, model: 'm', messages: [{ role: 'user', content: 'hi' }] }),
        (error: unknown) => error instanceof ProviderError && error.code === 'bad-response',
      );
    },
  );

  await withServer(
    (_req, _body, res) => json(res, 200, { choices: [] }),
    async (base) => {
      await assert.rejects(
        () => chatCompletion({ baseUrl: `${base}/v1`, model: 'm', messages: [{ role: 'user', content: 'hi' }] }),
        (error: unknown) => error instanceof ProviderError && error.code === 'bad-response',
      );
    },
  );

  await assert.rejects(
    () => chatCompletion({ baseUrl: 'http://127.0.0.1:1/v1', model: 'm', messages: [{ role: 'user', content: 'hi' }] }),
    (error: unknown) => error instanceof ProviderError && error.code === 'network',
  );

  await withServer(
    (_req, _body, _res) => {
      // Never answers.
    },
    async (base) => {
      await assert.rejects(
        () =>
          chatCompletion({
            baseUrl: `${base}/v1`,
            model: 'm',
            messages: [{ role: 'user', content: 'hi' }],
            timeoutMs: 80,
          }),
        (error: unknown) => error instanceof ProviderError && error.code === 'timeout',
      );
    },
  );
});

test('chatCompletion stops at once when the run is aborted', async () => {
  let gotAbort = false;
  const fetchImpl = ((_url: string, init?: RequestInit) => {
    return new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        gotAbort = true;
        reject(new DOMException('Aborted', 'AbortError'));
      });
    });
  }) as typeof fetch;
  const controller = new AbortController();
  const pending = chatCompletion({
    baseUrl: 'http://127.0.0.1:9/v1',
    model: 'm',
    messages: [{ role: 'user', content: 'hi' }],
    signal: controller.signal,
    fetchImpl,
  });
  setTimeout(() => controller.abort(), 20);
  await assert.rejects(
    () => pending,
    (error: unknown) => error instanceof ProviderError && error.code === 'aborted',
  );
  assert.equal(gotAbort, true);
});

test('checkCloud lists models with the key and explains failures', async () => {
  let auth: string | undefined;
  let path = '';
  await withServer(
    (req, _body, res) => {
      auth = req.headers.authorization;
      path = req.url ?? '';
      json(res, 200, { data: [{ id: 'a' }, { id: 'b' }] });
    },
    async (base) => {
      const result = await checkCloud({ baseUrl: `${base}/v1/`, apiKey: 'secret-key' });
      assert.equal(path, '/v1/models');
      assert.equal(auth, 'Bearer secret-key');
      assert.equal(result.ok, true);
      assert.match(result.message, /2 models/);
    },
  );

  await withServer(
    (_req, _body, res) => json(res, 401, { error: 'no' }),
    async (base) => {
      const result = await checkCloud({ baseUrl: `${base}/v1`, apiKey: 'wrong' });
      assert.equal(result.ok, false);
      assert.match(result.message, /refused the key/);
    },
  );

  const bad = await checkCloud({ baseUrl: 'ftp://example.com', apiKey: 'k' });
  assert.equal(bad.ok, false);
  assert.match(bad.message, /valid http or https/);
});
