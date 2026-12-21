import test from 'node:test';
import assert from 'node:assert/strict';
import { runLoop } from '../electron/lib/loop.ts';
import type { LoopDeps, LoopOverlay, RunUpdate, ScreenShot } from '../electron/lib/loop.ts';
import type { GaleAction, WindowContext } from '../electron/lib/actions.ts';
import type { ChatMessage } from '../electron/lib/provider.ts';

const shot: ScreenShot = { dataUrl: 'data:image/jpeg;base64,AAAA', width: 1280, height: 720 };

type Harness = {
  deps: LoopDeps;
  updates: RunUpdate[];
  executed: GaleAction[];
  modelCalls: ChatMessage[][];
  confirms: Array<{ id: string; actionText: string; detail: string }>;
  overlayCalls: string[];
  controller: AbortController;
  abortDuringExecute: boolean;
};

function harness(options: {
  replies: string[];
  context?: WindowContext;
  allowConfirm?: boolean;
  limits?: { maxActions?: number; maxMs?: number };
  abortDuringExecute?: boolean;
  failModel?: boolean;
  failExecute?: boolean;
  hangConfirm?: boolean;
  controller?: AbortController;
}): Harness {
  const updates: RunUpdate[] = [];
  const executed: GaleAction[] = [];
  const modelCalls: ChatMessage[][] = [];
  const confirms: Array<{ id: string; actionText: string; detail: string }> = [];
  const overlayCalls: string[] = [];
  const controller = options.controller ?? new AbortController();
  const replies = [...options.replies];
  let clock = 0;

  const overlay: LoopOverlay = {
    pointer: (x, y, label) => overlayCalls.push(`pointer:${x},${y}:${label ?? ''}`),
    target: (box, label) => overlayCalls.push(box ? `target:${box.x},${box.y},${box.width},${box.height}:${label ?? ''}` : 'target:none'),
    click: (x, y) => overlayCalls.push(`click:${x},${y}`),
    hide: () => overlayCalls.push('hide'),
  };

  const state: Harness = {
    updates,
    executed,
    modelCalls,
    confirms,
    overlayCalls,
    controller,
    abortDuringExecute: options.abortDuringExecute === true,
    deps: {
      prompt: 'Do the thing',
      signal: controller.signal,
      limits: options.limits,
      now: () => clock,
      sleep: async (ms: number) => {
        clock += ms;
      },
      capture: async () => shot,
      callModel: async ({ messages }) => {
        modelCalls.push(messages);
        if (options.failModel) throw new Error('The model endpoint refused the key.');
        const next = replies.shift();
        if (next === undefined) throw new Error('Test ran out of scripted replies.');
        return next;
      },
      execute: async (action) => {
        executed.push(action);
        if (options.failExecute) throw new Error('The input helper did not answer.');
        if (state.abortDuringExecute) controller.abort();
        return 'ok';
      },
      overlay,
      getContext: async () => options.context ?? { title: 'Inbox - Mail', processName: 'Mail' },
      confirm: async (request) => {
        confirms.push({ id: request.id, actionText: request.actionText, detail: request.detail });
        if (options.hangConfirm) return new Promise<boolean>(() => undefined);
        return options.allowConfirm === true;
      },
      emit: (update) => updates.push(update),
    },
  };
  return state;
}

const clickSend = '{"action":"click","x":640,"y":360,"label":"send","box":{"x":600,"y":340,"width":80,"height":40}}';
const typeHello = '{"action":"type","text":"Hello there"}';
const done = '{"action":"done","summary":"Message sent."}';

test('runs actions in order and ends when the model says done', async () => {
  const h = harness({ replies: [clickSend, typeHello, done] });
  const final = await runLoop(h.deps);

  assert.equal(final.phase, 'done');
  assert.equal(final.finalMessage, 'Message sent.');
  assert.equal(final.count, 2);
  assert.equal(final.limit, 20);
  assert.deepEqual(final.steps, [
    { index: 1, text: 'Clicking Send', state: 'done' },
    { index: 2, text: 'Typing “Hello there”', state: 'done' },
  ]);

  assert.equal(h.executed.length, 2);
  assert.equal(h.executed[0].action, 'click');
  assert.equal(h.executed[1].action, 'type');

  // The bar sees thinking, then the real action in plain words, then done.
  const phases = h.updates.map((u) => `${u.phase}:${u.text}`);
  assert.ok(phases.includes('thinking:Thinking'));
  assert.ok(phases.includes('acting:Clicking Send'));
  assert.ok(phases.includes('acting:Typing “Hello there”'));
  assert.equal(h.updates[h.updates.length - 1].phase, 'done');

  assert.deepEqual(h.overlayCalls, [
    'pointer:640,360:send',
    'target:600,340,80,40:send',
    'click:640,360',
    'target:none',
    'hide',
  ]);

  // Each request carries the system prompt, the task, the screen size and the image.
  const first = h.modelCalls[0];
  assert.equal(first[0].role, 'system');
  assert.match(String(first[0].content), /ONE JSON object/);
  assert.deepEqual(first[1], { role: 'user', content: 'Task: Do the thing' });
  const last = first[first.length - 1];
  assert.ok(Array.isArray(last.content));
  if (Array.isArray(last.content)) {
    assert.match(last.content[0].type === 'text' ? last.content[0].text : '', /1280 × 720 px/);
    assert.deepEqual(last.content[1], { type: 'image_url', image_url: { url: shot.dataUrl } });
  }
});

test('retries one invalid reply, then continues with the same task', async () => {
  const h = harness({ replies: ['I think I should click send.', done] });
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'done');
  assert.equal(h.modelCalls.length, 2);
  const retry = h.modelCalls[1];
  const retryNote = retry[retry.length - 2];
  assert.equal(retryNote.role, 'user');
  assert.match(String(retryNote.content), /not usable/);
  assert.equal(h.executed.length, 0);
});

test('stops with a plain line after a second invalid reply', async () => {
  const h = harness({ replies: ['nope', '{"action":"click","x":99999,"y":10}', done] });
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'error');
  assert.equal(final.code, 'bad-reply');
  assert.equal(final.finalMessage, 'Gale stopped: the model did not reply with a usable action.');
  assert.equal(h.modelCalls.length, 2);
  assert.equal(h.executed.length, 0);
  assert.equal(h.updates[h.updates.length - 1].finalMessage, final.finalMessage);
  assert.equal(h.overlayCalls.includes('hide'), true);
});

test('caps the run at 20 actions', async () => {
  const replies = Array.from({ length: 25 }, () => '{"action":"click","x":10,"y":20,"label":"next"}');
  const h = harness({ replies });
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(final.code, 'max-actions');
  assert.equal(final.count, 20);
  assert.equal(final.finalMessage, 'Gale stopped after 20 actions.');
  assert.equal(h.executed.length, 20);
  assert.equal(h.modelCalls.length, 20);
});

test('caps the run at 90 seconds and shows the count', async () => {
  const replies = Array.from({ length: 200 }, () => '{"action":"click","x":10,"y":20}');
  const h = harness({ replies, limits: { maxActions: 200, maxMs: 3000 } });
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(final.code, 'max-time');
  // Each action costs 360 ms pointer lead + 420 ms settle. The cap is checked
  // before the next action starts: 4 × 780 ms passes 3000 ms.
  assert.equal(final.count, 4);
  assert.equal(final.limit, 200);
  assert.equal(final.finalMessage, 'Gale stopped after 3 seconds.');
  assert.equal(h.executed.length, 4);
});

test('stops at once when the run is aborted during an action', async () => {
  const h = harness({ replies: [clickSend, typeHello, done], abortDuringExecute: true });
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(final.finalMessage, 'Stopped.');
  assert.equal(h.executed.length, 1);
  assert.equal(h.modelCalls.length, 1);
  assert.equal(h.overlayCalls[h.overlayCalls.length - 1], 'hide');
});

test('does not call the model at all when already aborted', async () => {
  const controller = new AbortController();
  controller.abort();
  const h = harness({ replies: [done], controller });
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(h.modelCalls.length, 0);
});

test('asks first on a payment screen and stops when the user says no', async () => {
  const pay = '{"action":"click","x":500,"y":600,"label":"pay now"}';
  const h = harness({ replies: [pay, done], context: { title: 'Checkout', processName: 'chrome' }, allowConfirm: false });
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(final.count, 0);
  assert.equal(h.executed.length, 0);
  assert.equal(h.confirms.length, 1);
  assert.equal(h.confirms[0].actionText, 'Clicking Pay now');
  assert.match(h.confirms[0].detail, /payment screen/);
  assert.ok(h.updates.some((u) => u.phase === 'confirm' && u.confirm?.actionText === 'Clicking Pay now'));
  // Nothing moved on screen before the user answered.
  assert.equal(h.overlayCalls.some((call) => call.startsWith('pointer:')), false);
});

test('runs the action when the user allows it', async () => {
  const pay = '{"action":"click","x":500,"y":600,"label":"pay now"}';
  const h = harness({ replies: [pay, done], context: { title: 'Checkout', processName: 'chrome' }, allowConfirm: true });
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'done');
  assert.equal(h.confirms.length, 1);
  assert.equal(h.executed.length, 1);
  assert.equal(final.steps[0].text, 'Clicking Pay now');
  // After the confirm, the bar goes back to acting.
  const confirmIndex = h.updates.findIndex((u) => u.phase === 'confirm');
  assert.equal(h.updates[confirmIndex + 1].phase, 'acting');
});

test('typing in a password window asks first', async () => {
  const type = '{"action":"type","text":"secret","label":"password"}';
  const h = harness({ replies: [type, done], context: { title: 'Sign in - Account', processName: 'msedge' }, allowConfirm: false });
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(h.confirms.length, 1);
  assert.match(h.confirms[0].detail, /password or sign-in screen/);
  assert.equal(h.executed.length, 0);
});

test('an abort while waiting for the OK stops the run', async () => {
  const pay = '{"action":"click","x":500,"y":600,"label":"pay now"}';
  const controller = new AbortController();
  const h = harness({
    replies: [pay],
    context: { title: 'Checkout' },
    hangConfirm: true,
    controller,
  });
  setTimeout(() => controller.abort(), 30);
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(final.count, 0);
  assert.equal(h.executed.length, 0);
});

test('model errors become one plain line', async () => {
  const h = harness({ replies: [], failModel: true });
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'error');
  assert.equal(final.code, 'model-error');
  assert.equal(final.finalMessage, 'Gale stopped: The model endpoint refused the key.');
  assert.equal(h.updates[h.updates.length - 1].finalMessage, final.finalMessage);
});

test('an input failure stops the run with a plain line', async () => {
  const h = harness({ replies: [clickSend, done], failExecute: true });
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'error');
  assert.equal(final.code, 'action-error');
  assert.equal(final.finalMessage, 'Gale stopped: The input helper did not answer.');
  assert.equal(final.steps[0].state, 'done');
});

test('space and scroll show the pointer and keep the count right', async () => {
  const scroll = '{"action":"scroll","x":300,"y":400,"direction":"down","amount":2}';
  const key = '{"action":"key","keys":"ctrl+s","label":"save"}';
  const h = harness({ replies: [scroll, key, done] });
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'done');
  assert.deepEqual(
    final.steps.map((s) => s.text),
    ['Scrolling down', 'Pressing Ctrl + S'],
  );
  assert.equal(h.overlayCalls[0], 'pointer:300,400:');
  assert.equal(h.overlayCalls[1], 'target:none');
  assert.equal(h.overlayCalls.some((call) => call.startsWith('click:')), false);
});

test('history sent back to the model stays short', async () => {
  const replies = Array.from({ length: 12 }, () => '{"action":"click","x":10,"y":20,"label":"next"}');
  replies.push(done);
  const h = harness({ replies, limits: { maxActions: 20, maxMs: 600_000 } });
  await runLoop(h.deps);
  const lastCall = h.modelCalls[h.modelCalls.length - 1];
  // system + trimmed history (task + 10) + the new user request.
  assert.ok(lastCall.length <= 13, `expected a short history, got ${lastCall.length} messages`);
  assert.deepEqual(lastCall[1], { role: 'user', content: 'Task: Do the thing' });
});
