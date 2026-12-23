import test from 'node:test';
import assert from 'node:assert/strict';
import {
  describeAction,
  extractJsonObject,
  needsConfirmation,
  parseAction,
  parseKeys,
} from '../electron/lib/actions.ts';

const img = { width: 1280, height: 720 };

test('parses a plain click reply', () => {
  const result = parseAction('{"action":"click","x":640,"y":360,"label":"send"}', img);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.action, { action: 'click', x: 640, y: 360, label: 'send', box: undefined });
});

test('parses a double click with a target box', () => {
  const result = parseAction(
    '{"action":"double_click","x":100,"y":200,"label":"report","box":{"x":80,"y":180,"width":60,"height":30}}',
    img,
  );
  assert.equal(result.ok, true);
  if (!result.ok || result.action.action !== 'double_click') return;
  assert.equal(result.action.action, 'double_click');
  assert.deepEqual(result.action.box, { x: 80, y: 180, width: 60, height: 30 });
});

test('parses JSON inside a code fence or with prose around it', () => {
  const fenced = parseAction('```json\n{"action":"key","keys":"Enter"}\n```', img);
  assert.equal(fenced.ok, true);
  if (fenced.ok) assert.deepEqual(fenced.action, { action: 'key', keys: 'enter', label: undefined });
  const prose = parseAction('Sure. {"action":"type","text":"Hello"} Hope that helps.', img);
  assert.equal(prose.ok, true);
  if (prose.ok) assert.deepEqual(prose.action, { action: 'type', text: 'Hello', label: undefined });
});

test('parses scroll with signed amount or direction', () => {
  const up = parseAction('{"action":"scroll","x":500,"y":400,"amount":-4}', img);
  assert.equal(up.ok, true);
  if (up.ok && up.action.action === 'scroll') {
    assert.equal(up.action.direction, 'up');
    assert.equal(up.action.amount, 4);
    assert.equal(up.action.x, 500);
  }
  const down = parseAction('{"action":"scroll","direction":"down"}', img);
  assert.equal(down.ok, true);
  if (down.ok && down.action.action === 'scroll') {
    assert.equal(down.action.direction, 'down');
    assert.equal(down.action.amount, 3);
  }
});

test('parses done with or without a summary', () => {
  const withSummary = parseAction('{"action":"done","summary":"Draft saved."}', img);
  assert.equal(withSummary.ok, true);
  if (withSummary.ok) assert.deepEqual(withSummary.action, { action: 'done', summary: 'Draft saved.' });
  const bare = parseAction('{"action":"done"}', img);
  assert.equal(bare.ok, true);
  if (bare.ok) assert.deepEqual(bare.action, { action: 'done', summary: 'Done.' });
});

test('rejects replies that are not valid JSON', () => {
  for (const reply of ['click the send button', '', '{"action":"click"', '[1,2,3]', 'null']) {
    const result = parseAction(reply, img);
    assert.equal(result.ok, false, `expected failure for ${JSON.stringify(reply)}`);
  }
});

test('rejects unknown actions and missing fields', () => {
  assert.equal(parseAction('{"action":"jump","x":1,"y":2}', img).ok, false);
  assert.equal(parseAction('{"x":1,"y":2}', img).ok, false);
  assert.equal(parseAction('{"action":"click","x":10}', img).ok, false);
  assert.equal(parseAction('{"action":"type","text":""}', img).ok, false);
  assert.equal(parseAction('{"action":"type"}', img).ok, false);
  assert.equal(parseAction('{"action":"key","keys":"banana"}', img).ok, false);
  assert.equal(parseAction('{"action":"scroll","direction":"sideways"}', img).ok, false);
  assert.equal(parseAction('{"action":"key","keys":"Ctrl+Nope"}', img).ok, false);
});

test('rejects coordinates outside the screenshot', () => {
  assert.equal(parseAction('{"action":"click","x":1280,"y":10}', img).ok, false);
  assert.equal(parseAction('{"action":"click","x":10,"y":720}', img).ok, false);
  assert.equal(parseAction('{"action":"click","x":-1,"y":10}', img).ok, false);
  assert.equal(parseAction('{"action":"click","x":10,"y":10}', img).ok, true);
});

test('clamps a target box that reaches past the screenshot edge', () => {
  const result = parseAction(
    '{"action":"click","x":10,"y":10,"box":{"x":1250,"y":700,"width":200,"height":100}}',
    img,
  );
  assert.equal(result.ok, true);
  if (result.ok && result.action.action === 'click') {
    assert.deepEqual(result.action.box, { x: 1250, y: 700, width: 30, height: 20 });
  }
});

test('extracts the first balanced object and ignores braces in strings', () => {
  assert.equal(extractJsonObject('{"action":"type","text":"a } b"}'), '{"action":"type","text":"a } b"}');
  assert.equal(extractJsonObject('no json here'), null);
});

test('parseKeys handles combos, case and single keys', () => {
  assert.deepEqual(parseKeys('Ctrl+Shift+Esc'), ['ctrl', 'shift', 'esc']);
  assert.deepEqual(parseKeys('enter'), ['enter']);
  assert.deepEqual(parseKeys('Alt+F4'), ['alt', 'f4']);
  assert.deepEqual(parseKeys('A'), ['a']);
  assert.deepEqual(parseKeys('Ctrl++'), ['ctrl', 'plus']);
  assert.equal(parseKeys(''), null);
  assert.equal(parseKeys('Ctrl+'), null);
  assert.equal(parseKeys(42), null);
});

test('describeAction gives plain words for the bar', () => {
  assert.equal(describeAction({ action: 'click', x: 1, y: 1, label: 'send' }), 'Clicking Send');
  assert.equal(describeAction({ action: 'click', x: 1, y: 1 }), 'Clicking the screen');
  assert.equal(describeAction({ action: 'double_click', x: 1, y: 1, label: 'file' }), 'Double-clicking File');
  assert.equal(describeAction({ action: 'type', text: 'Hello there' }), 'Typing “Hello there”');
  assert.equal(
    describeAction({ action: 'type', text: 'This message is much too long to show in the bar' }),
    'Typing “This message is much too lo…”',
  );
  assert.equal(describeAction({ action: 'key', keys: 'ctrl+s' }), 'Pressing Ctrl + S');
  assert.equal(describeAction({ action: 'key', keys: 'enter' }), 'Pressing Enter');
  assert.equal(describeAction({ action: 'scroll', direction: 'down', amount: 3 }), 'Scrolling down');
  assert.equal(describeAction({ action: 'done', summary: 'x' }), 'Done');
});

test('needsConfirmation stays quiet on ordinary windows', () => {
  const click = { action: 'click', x: 10, y: 10, label: 'send' } as const;
  assert.deepEqual(needsConfirmation(click, { title: 'Inbox - Mail', processName: 'Mail', className: 'Chrome_WidgetWin_1' }), {
    required: false,
  });
  assert.deepEqual(needsConfirmation({ action: 'done', summary: '' }, { title: 'User Account Control' }), {
    required: false,
  });
  // Words that merely contain a risky substring are not matches.
  assert.deepEqual(needsConfirmation(click, { title: 'Display settings', processName: 'SystemSettings' }), {
    required: false,
  });
  assert.deepEqual(needsConfirmation(click, { title: 'Repayment schedule - Notes', processName: 'Notepad' }), {
    required: false,
  });
});

test('needsConfirmation asks on password, sign-in and payment screens', () => {
  const click = { action: 'click', x: 10, y: 10, label: 'button' } as const;
  const type = { action: 'type', text: 'hunter2', label: 'password' } as const;

  for (const title of [
    'Sign in - Account',
    'Login | Example',
    'Change your password',
    'Checkout',
    'Payment details',
    'Billing information',
    'Pay now',
  ]) {
    const check = needsConfirmation(click, { title, processName: 'msedge' });
    assert.equal(check.required, true, `expected a prompt for ${title}`);
  }
  const typed = needsConfirmation(type, { title: 'Sign in - Account', processName: 'chrome' });
  assert.equal(typed.required, true);
  if (typed.required) assert.equal(typed.reason, 'password or sign-in screen');
  if (typed.required) assert.match(typed.detail, /Sign in - Account/);

  const paid = needsConfirmation(click, { title: 'Checkout', processName: 'chrome' });
  if (paid.required) assert.equal(paid.reason, 'payment screen');
});

test('needsConfirmation asks on Windows system dialogs', () => {
  const click = { action: 'click', x: 10, y: 10 } as const;
  assert.equal(needsConfirmation(click, { title: 'User Account Control', processName: 'consent' }).required, true);
  assert.equal(needsConfirmation(click, { title: 'Windows Security', processName: 'CredentialUIBroker.exe' }).required, true);
  assert.equal(needsConfirmation(click, { title: 'Open', processName: 'explorer', className: '#32770' }).required, true);
  assert.equal(needsConfirmation(click, { title: 'Run', processName: 'explorer', className: '#32770' }).required, true);
  const check = needsConfirmation(click, { title: 'Open', processName: 'explorer', className: '#32770' });
  if (check.required) {
    assert.equal(check.reason, 'system dialog');
    assert.match(check.detail, /system dialog/);
  }
});

test('needsConfirmation asks on a Windows common dialog and on a payment page', () => {
  const click = { action: 'click', x: 10, y: 10 } as const;
  const common = needsConfirmation(click, { title: 'Open', processName: 'explorer', className: '#32770' });
  assert.equal(common.required, true);
  if (common.required) assert.equal(common.reason, 'system dialog');
  const pay = needsConfirmation(click, { title: 'Pay now - Example', processName: 'chrome' });
  assert.equal(pay.required, true);
  if (pay.required) assert.equal(pay.reason, 'payment screen');
});

test('needsConfirmation asks on a password window even when the title is neutral', () => {
  const type = { action: 'type', text: 'x', label: 'password' } as const;
  const check = needsConfirmation(type, { title: 'Account', processName: 'msedge', className: 'Chrome_WidgetWin_1' });
  assert.equal(check.required, false);
  const signin = needsConfirmation(type, { title: 'Account - Sign in', processName: 'msedge' });
  assert.equal(signin.required, true);
});
