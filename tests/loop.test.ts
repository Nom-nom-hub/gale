import test from 'node:test';
import assert from 'node:assert/strict';
import { runLoop } from '../electron/lib/loop.ts';
import type { LoopDeps, LoopOverlay, RunUpdate, ScreenShot } from '../electron/lib/loop.ts';
import type { GaleAction, WindowContext } from '../electron/lib/actions.ts';
import { ProviderError } from '../electron/lib/provider.ts';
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
  /** How many leading model calls throw a timeout error. */
  timeoutTimes?: number;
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
  let timeoutsLeft = options.timeoutTimes ?? 0;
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
        if (timeoutsLeft > 0) {
          timeoutsLeft -= 1;
          throw new ProviderError('timeout', 'The model endpoint took too long to answer.');
        }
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

test('a timeout is retried once and the run continues', async () => {
  const h = harness({ replies: [clickSend, done, done], timeoutTimes: 1 });
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'done');
  // The first call timed out, the retry returned the click, then one call returned done.
  assert.equal(h.modelCalls.length, 3);
  assert.equal(h.executed.length, 1);
  assert.equal(h.executed[0].action, 'click');
  assert.equal(h.updates[h.updates.length - 1].finalMessage, 'Message sent.');
});

test('a second timeout stops the run with one plain line', async () => {
  const h = harness({ replies: [done], timeoutTimes: 2 });
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'error');
  assert.equal(final.code, 'model-error');
  assert.equal(final.finalMessage, 'Gale stopped: The model endpoint took too long to answer.');
  // One first try and exactly one retry, then stop.
  assert.equal(h.modelCalls.length, 2);
  assert.equal(h.executed.length, 0);
});

test('a timeout retries once for every step, not only the first', async () => {
  // Step 1 times out once, step 2 times out once.
  const h = harness({ replies: [clickSend, clickSend, done, done], timeoutTimes: 0 });
  const deps = h.deps;
  let calls = 0;
  deps.callModel = async ({ messages }) => {
    h.modelCalls.push(messages);
    calls += 1;
    if (calls === 1 || calls === 3) throw new ProviderError('timeout', 'The model endpoint took too long to answer.');
    if (calls === 2) return clickSend;
    return done;
  };
  const final = await runLoop(deps);
  assert.equal(final.phase, 'done');
  assert.equal(calls, 4);
  assert.equal(h.executed.length, 1);
});

test('the bar counts the seconds while the model loads', async () => {
  const h = harness({ replies: [done] });
  const timers: Array<() => void> = [];
  let cleared = 0;
  let entered = false;
  const holder: { release?: (reply: string) => void } = {};
  h.deps.setInterval = (fn) => {
    timers.push(fn);
    return timers.length;
  };
  h.deps.clearInterval = () => {
    cleared += 1;
  };
  h.deps.callModel = () => {
    entered = true;
    return new Promise<string>((resolve) => {
      holder.release = resolve;
    });
  };

  const running = runLoop(h.deps);
  for (let index = 0; index < 50 && !entered; index += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(entered, true);
  assert.equal(timers.length, 1);

  // Each timer tick is one second on the bar.
  timers[0]();
  timers[0]();
  timers[0]();
  assert.ok(h.updates.some((update) => update.phase === 'loading' && update.text === 'Loading model · 1s'));
  assert.ok(h.updates.some((update) => update.phase === 'loading' && update.text === 'Loading model · 2s'));
  assert.ok(h.updates.some((update) => update.phase === 'loading' && update.text === 'Loading model · 3s'));
  // Every update also carries the image size for the run panel.
  assert.deepEqual(h.updates[h.updates.length - 1].image, { width: 1280, height: 720, kb: 1 });

  holder.release?.(done);
  const final = await running;
  assert.equal(final.phase, 'done');
  assert.equal(cleared, 1);
});

test('a retry while loading says so in the bar', async () => {
  const h = harness({ replies: [done] });
  const timers: Array<() => void> = [];
  let entered = false;
  let attempt = 0;
  h.deps.setInterval = (fn) => {
    timers.push(fn);
    return timers.length;
  };
  h.deps.clearInterval = () => undefined;
  h.deps.callModel = () => {
    entered = true;
    attempt += 1;
    if (attempt === 1) return Promise.reject(new ProviderError('timeout', 'The model endpoint took too long to answer.'));
    timers[timers.length - 1]();
    return Promise.resolve(done);
  };

  const final = await runLoop(h.deps);
  assert.equal(entered, true);
  assert.equal(final.phase, 'done');
  assert.ok(h.updates.some((update) => update.phase === 'loading' && update.text === 'Loading model · retry · 1s'));
});

test('an aborted call does not retry, even after a timeout', async () => {
  const controller = new AbortController();
  const h = harness({ replies: [done], timeoutTimes: 1, controller });
  h.deps.callModel = async ({ messages }) => {
    h.modelCalls.push(messages);
    controller.abort();
    throw new ProviderError('timeout', 'The model endpoint took too long to answer.');
  };
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(final.finalMessage, 'Stopped.');
  assert.equal(h.modelCalls.length, 1);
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

test('a stop during the model call ends the run as stopped, not as an error', async () => {
  const controller = new AbortController();
  const updates: RunUpdate[] = [];
  const executed: GaleAction[] = [];
  const deps: LoopDeps = {
    prompt: 'Do the thing',
    signal: controller.signal,
    capture: async () => shot,
    callModel: async () => {
      controller.abort();
      throw new ProviderError('aborted', 'Stopped.');
    },
    execute: async (action) => {
      executed.push(action);
      return 'ok';
    },
    getContext: async () => ({ title: 'Inbox - Mail' }),
    confirm: async () => true,
    emit: (update) => updates.push(update),
    sleep: async () => undefined,
    now: () => 0,
  };
  const final = await runLoop(deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(final.code, 'stopped');
  assert.equal(executed.length, 0);
  assert.ok(updates.some((u) => u.phase === 'thinking'));
});

test('stopping while a confirm is pending stops the run without acting', async () => {
  const pay = '{"action":"click","x":500,"y":600,"label":"pay now"}';
  const controller = new AbortController();
  const h = harness({
    replies: [pay],
    context: { title: 'Checkout', processName: 'chrome' },
    allowConfirm: false,
    hangConfirm: true,
    controller,
  });
  setTimeout(() => controller.abort(), 20);
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(h.executed.length, 0);
  assert.equal(h.confirms.length, 1);
});

test('stops once the time limit is reached even if the action cap is not', async () => {
  const h = harness({
    replies: [clickSend, clickSend, done],
    limits: { maxActions: 20, maxMs: 500 },
  });
  // Each action takes 360 + 420 = 780 ms of simulated time, so the first loop
  // pass after one action is already past the 500 ms limit.
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(final.code, 'max-time');
  assert.equal(h.executed.length, 1);
});

test('a window that turns into a payment screen before the action asks again', async () => {
  const pay = '{"action":"click","x":500,"y":600,"label":"pay now"}';
  const inbox = { title: 'Inbox - Mail', processName: 'Mail' };
  const checkout = { title: 'Checkout', processName: 'chrome' };
  // One run: the first check reads the inbox, then the live check before the
  // action reads the payment screen.
  const h = harness({ replies: [pay, done], allowConfirm: false });
  const contexts = [inbox, checkout];
  let index = 0;
  h.deps.getContext = async () => contexts[Math.min(index++, contexts.length - 1)];
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(h.executed.length, 0);
  assert.equal(h.confirms.length, 1);
  assert.match(h.confirms[0].detail, /payment screen/);
});

test('the same window that was already allowed is not asked about twice', async () => {
  const pay = '{"action":"click","x":500,"y":600,"label":"pay now"}';
  const h = harness({
    replies: [pay, done],
    context: { title: 'Checkout', processName: 'chrome' },
    allowConfirm: true,
  });
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'done');
  assert.equal(h.confirms.length, 1);
  assert.equal(h.executed.length, 1);
});

test('the safety prompt says which window it checked', async () => {
  const pay = '{"action":"click","x":500,"y":600,"label":"pay now"}';
  const h = harness({ replies: [pay, done], context: { title: 'Checkout', processName: 'chrome' }, allowConfirm: false });
  await runLoop(h.deps);
  assert.equal(h.confirms.length, 1);
  assert.match(h.confirms[0].detail, /“Checkout” looks like a payment screen/);
  assert.match(h.confirms[0].detail, /Gale will ask before it clicks or types there/);
});

test('a click that lands on a system dialog asks before it runs', async () => {
  const click = '{"action":"click","x":300,"y":200,"label":"open"}';
  const inbox = { title: 'Inbox - Mail', processName: 'Mail' };
  const dialog = { title: 'Open', processName: 'explorer', className: '#32770' };
  const h = harness({ replies: [click, done], allowConfirm: false });
  const contexts = [inbox, dialog];
  let index = 0;
  h.deps.getContext = async () => contexts[Math.min(index++, contexts.length - 1)];
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(h.executed.length, 0);
  assert.equal(h.confirms.length, 1);
  assert.match(h.confirms[0].detail, /system dialog/);
});

test('the time limit is checked again right before the action runs', async () => {
  // The model answers in time, then the pointer lead-in pushes the run past
  // the cap. The click must not happen after the limit has passed.
  const h = harness({
    replies: [clickSend, clickSend, done],
    limits: { maxActions: 20, maxMs: 200 },
  });
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(final.code, 'max-time');
  assert.equal(h.executed.length, 0);
  // The action never ran, so it is not counted and not shown as done.
  assert.equal(final.count, 0);
  assert.deepEqual(final.steps, []);
});

test('a run that ends on time reports a whole number of seconds', async () => {
  const h = harness({ replies: [clickSend, done], limits: { maxActions: 20, maxMs: 500 } });
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(final.code, 'max-time');
  assert.equal(final.finalMessage, 'Gale stopped after 1 second.');
});

test('an abort right before the action stops the run without clicking', async () => {
  const controller = new AbortController();
  const h = harness({ replies: [clickSend, done], controller });
  // The run is stopped while the pointer lead-in is sleeping.
  h.deps.sleep = async () => {
    controller.abort();
  };
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(final.code, 'stopped');
  assert.equal(h.executed.length, 0);
  assert.equal(h.overlayCalls.includes('click:640,360'), false);
  assert.equal(final.steps[0].state, 'active');
});

test('an abort after the action settles does not run the next step', async () => {
  const controller = new AbortController();
  const h = harness({ replies: [clickSend, done], controller });
  let sleeps = 0;
  h.deps.sleep = async () => {
    sleeps += 1;
    // The pointer lead-in is the first sleep; the settle delay is the second.
    if (sleeps === 2) controller.abort();
  };
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(final.code, 'stopped');
  assert.equal(h.executed.length, 1);
  assert.equal(h.modelCalls.length, 1);
});

test('an abort while the screen is being captured ends the run', async () => {
  const controller = new AbortController();
  const h = harness({ replies: [clickSend, done], controller });
  h.deps.capture = async () => {
    controller.abort();
    return shot;
  };
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(final.code, 'stopped');
  assert.equal(h.executed.length, 0);
  assert.equal(h.modelCalls.length, 0);
});

test('a failed capture after an abort reads as stopped, not as an error', async () => {
  const controller = new AbortController();
  const h = harness({ replies: [clickSend, done], controller });
  h.deps.capture = async () => {
    controller.abort();
    throw new Error('screen capture failed');
  };
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(final.code, 'stopped');
  assert.equal(final.finalMessage, 'Stopped.');
});

test('an abort while the action runs reads as stopped, not as an input error', async () => {
  const controller = new AbortController();
  const h = harness({ replies: [clickSend, done], controller });
  h.deps.execute = async () => {
    controller.abort();
    throw new Error('input helper aborted');
  };
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(final.code, 'stopped');
  assert.equal(final.finalMessage, 'Stopped.');
});

test('an approval that arrives after the deadline does not run the action', async () => {
  const pay = '{"action":"click","x":500,"y":600,"label":"pay now"}';
  const inbox = { title: 'Inbox - Mail', processName: 'Mail' };
  const checkout = { title: 'Checkout', processName: 'chrome' };
  // The window turns into a payment screen during the lead-in, so the late
  // confirm asks. The user approves, but by then the cap has passed.
  const h = harness({ replies: [pay, done], allowConfirm: true, limits: { maxActions: 20, maxMs: 1000 } });
  const contexts = [inbox, checkout];
  let index = 0;
  h.deps.getContext = async () => contexts[Math.min(index++, contexts.length - 1)];
  // The lead-in takes the run to 360 ms, under the 1000 ms cap. The user
  // thinks it over and approves at 1500 ms.
  h.deps.now = () => {
    const seen = h.updates.length;
    return seen >= 4 ? 1500 : 0;
  };
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'stopped');
  assert.equal(final.code, 'max-time');
  assert.equal(h.confirms.length, 1);
  assert.equal(h.executed.length, 0);
  assert.equal(final.count, 0);
  assert.deepEqual(final.steps, []);
});

test('the bar goes back to acting after a late approval', async () => {
  const pay = '{"action":"click","x":500,"y":600,"label":"pay now"}';
  const inbox = { title: 'Inbox - Mail', processName: 'Mail' };
  const checkout = { title: 'Checkout', processName: 'chrome' };
  const h = harness({ replies: [pay, done], allowConfirm: true });
  const contexts = [inbox, checkout];
  let index = 0;
  h.deps.getContext = async () => contexts[Math.min(index++, contexts.length - 1)];
  const final = await runLoop(h.deps);
  assert.equal(final.phase, 'done');
  assert.equal(h.executed.length, 1);
  const lateConfirm = h.updates.findIndex((u) => u.phase === 'confirm');
  assert.ok(lateConfirm >= 0);
  assert.equal(h.updates[lateConfirm + 1].phase, 'acting');
  assert.equal(h.updates[lateConfirm + 1].text, 'Clicking Pay now');
});
