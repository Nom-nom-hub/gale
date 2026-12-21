import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_QUEUED_EVENTS, OverlayController, overlayWindowOptions } from '../electron/lib/overlay.ts';
import type { OverlayBounds, OverlayEvent, OverlayWindowLike } from '../electron/lib/overlay.ts';

function fakeWindow() {
  const calls: string[] = [];
  let visible = false;
  const win: OverlayWindowLike = {
    isDestroyed: () => false,
    isVisible: () => visible,
    showInactive: () => {
      visible = true;
      calls.push('showInactive');
    },
    hide: () => {
      visible = false;
      calls.push('hide');
    },
    setAlwaysOnTop: (flag, level) => calls.push(`alwaysOnTop:${flag}:${level ?? ''}`),
    setIgnoreMouseEvents: (ignore) => calls.push(`ignoreMouse:${ignore}`),
    setBounds: (bounds, animate) => calls.push(`bounds:${bounds.x},${bounds.y},${bounds.width},${bounds.height}:${animate}`),
    setContentProtection: (enable) => calls.push(`protect:${enable}`),
    moveTop: () => calls.push('moveTop'),
    send: (channel, event) => calls.push(`send:${channel}:${event.type}`),
  };
  return { win, calls };
}

const pointer: OverlayEvent = { type: 'pointer', x: 120, y: 240, label: 'send' };
const target: OverlayEvent = { type: 'target', box: { x: 10, y: 20, width: 30, height: 40 } };
const click: OverlayEvent = { type: 'click', x: 120, y: 240 };
const hide: OverlayEvent = { type: 'hide' };

test('the ring shows even when the window never reports ready-to-show', () => {
  // The old code waited for ready-to-show before calling showInactive. A
  // Windows hidden transparent window can miss that event, so the overlay
  // stayed hidden through the whole run. No window event is needed now.
  const { win, calls } = fakeWindow();
  const controller = new OverlayController({ platform: 'win32' });
  controller.attach(win);

  controller.send(pointer);

  assert.equal(win.isVisible(), true);
  assert.ok(calls.includes('showInactive'));
  assert.ok(calls.includes('alwaysOnTop:true:screen-saver'));
  assert.ok(calls.includes('ignoreMouse:true'));
  assert.ok(calls.includes('protect:true'));
  assert.ok(calls.includes('moveTop'));
  assert.equal(controller.isWanted(), true);
});

test('every show sets click-through and topmost again, and Windows keeps capture protection', () => {
  const { win, calls } = fakeWindow();
  const controller = new OverlayController({ platform: 'win32' });
  controller.attach(win);
  controller.onViewReady();
  calls.length = 0;

  controller.send(pointer);
  controller.send(click);

  assert.equal(calls.filter((call) => call === 'showInactive').length, 2);
  assert.equal(calls.filter((call) => call === 'alwaysOnTop:true:screen-saver').length, 2);
  assert.equal(calls.filter((call) => call === 'ignoreMouse:true').length, 2);
  // Content protection is set once on attach and never turned off.
  assert.equal(calls.includes('protect:false'), false);
});

test('events sent before the overlay page loads are queued and sent in order', () => {
  const { win, calls } = fakeWindow();
  const controller = new OverlayController({ platform: 'win32' });
  controller.attach(win);
  calls.length = 0;

  controller.send(pointer);
  controller.send(target);
  controller.send(click);

  // The window is already on screen, but nothing is sent to a page that has no listener yet.
  assert.equal(win.isVisible(), true);
  assert.deepEqual(calls.filter((call) => call.startsWith('send:')), []);

  controller.onViewReady();
  assert.deepEqual(calls.filter((call) => call.startsWith('send:')), [
    'send:gale:overlay:pointer',
    'send:gale:overlay:target',
    'send:gale:overlay:click',
  ]);
});

test('the queue is bounded, so a long wait does not store unlimited events', () => {
  const { win, calls } = fakeWindow();
  const controller = new OverlayController({ platform: 'win32' });
  controller.attach(win);
  calls.length = 0;

  for (let index = 0; index < MAX_QUEUED_EVENTS + 5; index += 1) controller.send(pointer);
  controller.onViewReady();

  assert.equal(calls.filter((call) => call.startsWith('send:')).length, MAX_QUEUED_EVENTS);
});

test('hide clears the ring, hides the window and drops queued events', () => {
  const { win, calls } = fakeWindow();
  const controller = new OverlayController({ platform: 'win32' });
  controller.attach(win);
  controller.onViewReady();
  controller.send(pointer);
  calls.length = 0;

  controller.send(hide);

  assert.equal(win.isVisible(), false);
  assert.deepEqual(calls, ['send:gale:overlay:hide', 'hide']);
  assert.equal(controller.isWanted(), false);

  // A later ready signal must not bring the overlay back on its own.
  controller.onViewReady();
  assert.equal(win.isVisible(), false);
});

test('a hide sent before the page loads hides the window and drops queued events', () => {
  const { win, calls } = fakeWindow();
  const controller = new OverlayController({ platform: 'win32' });
  controller.attach(win);
  calls.length = 0;

  controller.send(pointer);
  controller.send(hide);
  controller.onViewReady();

  assert.equal(win.isVisible(), false);
  assert.equal(calls.some((call) => call.startsWith('send:')), false);
});

test('only Windows turns on capture protection', () => {
  const linux = fakeWindow();
  new OverlayController({ platform: 'linux' }).attach(linux.win);
  assert.equal(linux.calls.some((call) => call.startsWith('protect:')), false);

  const mac = fakeWindow();
  new OverlayController({ platform: 'darwin' }).attach(mac.win);
  assert.equal(mac.calls.some((call) => call.startsWith('protect:')), false);
});

test('the overlay window options are transparent, click-through, topmost and out of the taskbar', () => {
  const options = overlayWindowOptions('/tmp/preload.js');
  assert.equal(options.transparent, true);
  assert.equal(options.frame, false);
  assert.equal(options.backgroundColor, '#00000000');
  assert.equal(options.focusable, false);
  assert.equal(options.skipTaskbar, true);
  assert.equal(options.alwaysOnTop, true);
  assert.equal(options.hasShadow, false);
  assert.equal(options.show, false);
  assert.equal(options.webPreferences.preload, '/tmp/preload.js');
  assert.equal(options.webPreferences.contextIsolation, true);
  assert.equal(options.webPreferences.sandbox, true);
});

test('place moves the overlay to the display bounds', () => {
  const { win, calls } = fakeWindow();
  const controller = new OverlayController({ platform: 'win32' });
  controller.attach(win);
  calls.length = 0;

  const bounds: OverlayBounds = { x: 0, y: 0, width: 2560, height: 1440 };
  controller.place(bounds);

  assert.deepEqual(calls, ['bounds:0,0,2560,1440:false']);
});
