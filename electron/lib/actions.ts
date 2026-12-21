/**
 * Pure action parsing, plain-word descriptions and safety checks.
 *
 * The model replies with one JSON object. Gale validates it here before any
 * mouse, keyboard or overlay code sees it. Nothing in this file touches
 * Electron, so it runs in the desktop process and in unit tests.
 */

export type ActionBox = { x: number; y: number; width: number; height: number };

export type ClickAction = {
  action: 'click' | 'double_click';
  x: number;
  y: number;
  label?: string;
  box?: ActionBox;
};

export type TypeAction = { action: 'type'; text: string; label?: string };
export type KeyAction = { action: 'key'; keys: string; label?: string };
export type ScrollAction = {
  action: 'scroll';
  x?: number;
  y?: number;
  direction: 'up' | 'down' | 'left' | 'right';
  amount: number;
  label?: string;
};
export type DoneAction = { action: 'done'; summary: string };

export type GaleAction = ClickAction | TypeAction | KeyAction | ScrollAction | DoneAction;

export type ImageBounds = { width: number; height: number };

export type ParseResult =
  | { ok: true; action: GaleAction }
  | { ok: false; error: string };

/** Virtual-key codes used by the Windows input layer. Shared so tests and input agree. */
export const KEY_VK: Record<string, number> = {
  enter: 0x0d,
  return: 0x0d,
  tab: 0x09,
  esc: 0x1b,
  escape: 0x1b,
  space: 0x20,
  backspace: 0x08,
  del: 0x2e,
  delete: 0x2e,
  insert: 0x2d,
  ins: 0x2d,
  home: 0x24,
  end: 0x23,
  pageup: 0x21,
  pgup: 0x21,
  pagedown: 0x22,
  pgdn: 0x22,
  up: 0x26,
  arrowup: 0x26,
  down: 0x28,
  arrowdown: 0x28,
  left: 0x25,
  arrowleft: 0x25,
  right: 0x27,
  arrowright: 0x27,
  ctrl: 0x11,
  control: 0x11,
  shift: 0x10,
  alt: 0x12,
  win: 0x5b,
  meta: 0x5b,
  capslock: 0x14,
  printscreen: 0x2c,
  prtsc: 0x2c,
  plus: 0xbb,
  minus: 0xbd,
  comma: 0xbc,
  period: 0xbe,
  dot: 0xbe,
  slash: 0xbf,
  semicolon: 0xba,
  quote: 0xde,
  backtick: 0xc0,
  bracketleft: 0xdb,
  bracketright: 0xdd,
  backslash: 0xdc,
  f1: 0x70,
  f2: 0x71,
  f3: 0x72,
  f4: 0x73,
  f5: 0x74,
  f6: 0x75,
  f7: 0x76,
  f8: 0x77,
  f9: 0x78,
  f10: 0x79,
  f11: 0x7a,
  f12: 0x7b,
};

/** Human labels for the keys shown in the bar, for example "Pressing Ctrl + S". */
const KEY_LABEL: Record<string, string> = {
  enter: 'Enter',
  return: 'Enter',
  tab: 'Tab',
  esc: 'Esc',
  escape: 'Esc',
  space: 'Space',
  backspace: 'Backspace',
  del: 'Delete',
  delete: 'Delete',
  insert: 'Insert',
  ins: 'Insert',
  home: 'Home',
  end: 'End',
  pageup: 'Page Up',
  pgup: 'Page Up',
  pagedown: 'Page Down',
  pgdn: 'Page Down',
  up: 'Up',
  arrowup: 'Up',
  down: 'Down',
  arrowdown: 'Down',
  left: 'Left',
  arrowleft: 'Left',
  right: 'Right',
  arrowright: 'Right',
  ctrl: 'Ctrl',
  control: 'Ctrl',
  shift: 'Shift',
  alt: 'Alt',
  win: 'Win',
  meta: 'Win',
  capslock: 'Caps Lock',
  printscreen: 'Print Screen',
  prtsc: 'Print Screen',
  plus: '+',
  minus: '-',
  comma: ',',
  period: '.',
  dot: '.',
  slash: '/',
  semicolon: ';',
  quote: "'",
  backtick: '`',
  bracketleft: '[',
  bracketright: ']',
  backslash: '\\',
};

export function keyTokenToVk(token: string): number | null {
  const lower = token.trim().toLowerCase();
  if (!lower) return null;
  if (KEY_VK[lower] !== undefined) return KEY_VK[lower];
  if (/^[a-z]$/.test(lower)) return lower.toUpperCase().charCodeAt(0);
  if (/^[0-9]$/.test(lower)) return lower.charCodeAt(0);
  return null;
}

/** Splits "Ctrl+Shift+Esc" into tokens and rejects unknown key names. */
export function parseKeys(raw: unknown): string[] | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (!text || text.length > 80) return null;
  const tokens = text.split('+').map((token) => token.trim()).filter(Boolean);
  // "Ctrl++" means Ctrl and the plus key. A single trailing "+" is a typo.
  if (text.endsWith('++')) tokens.push('plus');
  else if (text.endsWith('+')) return null;
  if (tokens.length === 0 || tokens.length > 5) return null;
  for (const token of tokens) {
    if (keyTokenToVk(token) === null) return null;
  }
  return tokens.map((token) => token.toLowerCase());
}

function keyTokenLabel(token: string): string {
  if (KEY_LABEL[token]) return KEY_LABEL[token];
  return token.length === 1 ? token.toUpperCase() : token;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function cleanLabel(value: unknown, max = 40): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.replace(/\s+/g, ' ').trim();
  if (!text) return undefined;
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

function cleanBox(raw: unknown, bounds?: ImageBounds): ActionBox | undefined {
  if (!isRecord(raw)) return undefined;
  const x = toFiniteNumber(raw.x);
  const y = toFiniteNumber(raw.y);
  const width = toFiniteNumber(raw.width);
  const height = toFiniteNumber(raw.height);
  if (x === null || y === null || width === null || height === null) return undefined;
  if (width <= 0 || height <= 0) return undefined;
  let left = Math.max(0, x);
  let top = Math.max(0, y);
  let right = x + width;
  let bottom = y + height;
  if (bounds) {
    right = Math.min(bounds.width, right);
    bottom = Math.min(bounds.height, bottom);
    left = Math.min(left, right);
    top = Math.min(top, bottom);
  }
  const safeWidth = Math.round(right - left);
  const safeHeight = Math.round(bottom - top);
  if (safeWidth < 2 || safeHeight < 2) return undefined;
  return { x: Math.round(left), y: Math.round(top), width: safeWidth, height: safeHeight };
}

const ACTION_ALIASES: Record<string, string> = {
  click: 'click',
  left_click: 'click',
  double_click: 'double_click',
  doubleclick: 'double_click',
  'double-click': 'double_click',
  dblclick: 'double_click',
  type: 'type',
  type_text: 'type',
  write: 'type',
  input: 'type',
  key: 'key',
  press_key: 'key',
  keypress: 'key',
  hotkey: 'key',
  shortcut: 'key',
  scroll: 'scroll',
  done: 'done',
  finish: 'done',
  complete: 'done',
};

/** Pulls the first JSON object out of a reply (plain JSON, a code fence, or prose around one object). */
export function extractJsonObject(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  const candidates: string[] = [text];

  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  if (fence) candidates.push(fence[1].trim());

  const first = text.indexOf('{');
  if (first !== -1) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let index = first; index < text.length; index += 1) {
      const char = text[index];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === '"') inString = false;
        continue;
      }
      if (char === '"') inString = true;
      else if (char === '{') depth += 1;
      else if (char === '}') {
        depth -= 1;
        if (depth === 0) {
          candidates.push(text.slice(first, index + 1));
          break;
        }
      }
    }
  }

  for (const candidate of candidates) {
    try {
      const value = JSON.parse(candidate) as unknown;
      if (isRecord(value)) return JSON.stringify(value);
    } catch {
      // Try the next shape.
    }
  }
  return null;
}

/**
 * Validates a raw model reply. Coordinates are pixels in the screenshot that
 * was sent with the request. Replies that are not usable return a short,
 * plain error that can be fed back to the model for its one retry.
 */
export function parseAction(raw: unknown, bounds?: ImageBounds): ParseResult {
  if (typeof raw !== 'string') return { ok: false, error: 'The reply was not text.' };
  const json = extractJsonObject(raw);
  if (!json) return { ok: false, error: 'The reply did not contain a JSON object.' };

  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { ok: false, error: 'The reply was not valid JSON.' };
  }
  if (!isRecord(data)) return { ok: false, error: 'The reply was not a JSON object.' };

  const rawAction = typeof data.action === 'string' ? data.action.trim().toLowerCase() : '';
  const kind = ACTION_ALIASES[rawAction];
  if (!kind) {
    return { ok: false, error: `Unknown action "${rawAction || 'missing'}". Use click, double_click, type, key, scroll or done.` };
  }

  const label = cleanLabel(data.label);
  const maxX = bounds ? bounds.width - 1 : Number.POSITIVE_INFINITY;
  const maxY = bounds ? bounds.height - 1 : Number.POSITIVE_INFINITY;

  if (kind === 'done') {
    const summary =
      typeof data.summary === 'string' && data.summary.trim()
        ? cleanLabel(data.summary, 240) ?? 'Done.'
        : typeof data.message === 'string' && data.message.trim()
          ? cleanLabel(data.message, 240) ?? 'Done.'
          : 'Done.';
    return { ok: true, action: { action: 'done', summary } };
  }

  if (kind === 'click' || kind === 'double_click') {
    const x = toFiniteNumber(data.x);
    const y = toFiniteNumber(data.y);
    if (x === null || y === null) {
      return { ok: false, error: `A ${kind} action needs numeric x and y in screenshot pixels.` };
    }
    if (x < 0 || y < 0 || x > maxX || y > maxY) {
      return {
        ok: false,
        error: bounds
          ? `x and y are outside the screenshot (${bounds.width} × ${bounds.height}).`
          : 'x and y must be positive.',
      };
    }
    const box = cleanBox(data.box, bounds);
    if (kind === 'click') return { ok: true, action: { action: 'click', x: Math.round(x), y: Math.round(y), label, box } };
    return { ok: true, action: { action: 'double_click', x: Math.round(x), y: Math.round(y), label, box } };
  }

  if (kind === 'type') {
    const text = typeof data.text === 'string' ? data.text : null;
    if (text === null || text.length === 0) {
      return { ok: false, error: 'A type action needs non-empty text.' };
    }
    if (text.length > 4000) {
      return { ok: false, error: 'The text to type is too long (4000 characters at most).' };
    }
    return { ok: true, action: { action: 'type', text, label } };
  }

  if (kind === 'key') {
    const keys = parseKeys(data.keys ?? data.key ?? data.combo);
    if (!keys) {
      return { ok: false, error: 'A key action needs keys such as "Enter", "Ctrl+S" or "Alt+Tab".' };
    }
    return { ok: true, action: { action: 'key', keys: keys.join('+'), label } };
  }

  // scroll
  let direction = typeof data.direction === 'string' ? data.direction.trim().toLowerCase() : '';
  if (direction === 'down' || direction === 'up' || direction === 'left' || direction === 'right') {
    // ok
  } else {
    const signed = toFiniteNumber(data.amount ?? data.delta);
    if (signed !== null && signed !== 0) direction = signed > 0 ? 'down' : 'up';
    else if (direction === '') direction = 'down';
    else return { ok: false, error: 'Scroll direction must be up, down, left or right.' };
  }
  let amount = toFiniteNumber(data.amount ?? data.steps ?? data.clicks);
  if (amount === null) amount = 3;
  amount = Math.abs(Math.round(amount));
  if (amount < 1) amount = 1;
  if (amount > 15) amount = 15;

  const action: ScrollAction = {
    action: 'scroll',
    direction: direction as ScrollAction['direction'],
    amount,
    label,
  };
  const x = toFiniteNumber(data.x);
  const y = toFiniteNumber(data.y);
  if (x !== null && y !== null && x >= 0 && y >= 0 && x <= maxX && y <= maxY) {
    action.x = Math.round(x);
    action.y = Math.round(y);
  }
  return { ok: true, action };
}

function sentenceCase(text: string): string {
  if (!text) return text;
  return text[0].toUpperCase() + text.slice(1);
}

function shortText(text: string, max = 28): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

/** Plain words for the bar and the activity list, for example "Clicking Send". */
export function describeAction(action: GaleAction): string {
  switch (action.action) {
    case 'click':
      return `Clicking ${action.label ? sentenceCase(action.label) : 'the screen'}`;
    case 'double_click':
      return `Double-clicking ${action.label ? sentenceCase(action.label) : 'the screen'}`;
    case 'type':
      return `Typing “${shortText(action.text)}”`;
    case 'key':
      return `Pressing ${action.keys
        .split('+')
        .map((token) => keyTokenLabel(token))
        .join(' + ')}`;
    case 'scroll':
      return `Scrolling ${action.direction}`;
    case 'done':
      return 'Done';
  }
}

export type WindowContext = {
  title?: string;
  processName?: string;
  className?: string;
};

export type ConfirmReason = 'system dialog' | 'password or sign-in screen' | 'payment screen';

export type ConfirmCheck =
  | { required: false }
  | { required: true; reason: ConfirmReason; detail: string };

const SYSTEM_PROCESSES = new Set([
  'consent',
  'credentialuibroker',
  'logonui',
  'lockapp',
  'securityhealthsystray',
  'useraccountcontrol',
]);

const PASSWORD_PATTERN =
  /\b(password|passcode|passphrase|sign[ -]?in|signin|log[ -]?in|login|log[ -]?on|logon|2fa|two[ -]?factor|verification code|security code|authenticat\w*|unlock|enter (your )?pin|confirm (your )?identity|account recovery|recovery key)\b/i;

const PAYMENT_PATTERN =
  /\b(pay|pays|paid|payment|payments|checkout|check out|billing|credit card|debit card|card number|card details|cvv|cvc|purchase|place (your )?order|order (summary|total|review)|bank(ing)?|wire transfer|transfer (money|funds)|wallet|subscri(be|ption)|donate|donation|invoice|buy now|pay now)\b/i;

const SYSTEM_TITLE_PATTERN =
  /\b(user account control|windows security|security alert|confirm (file|save|delete|operation)|are you sure you want to|run as administrator|open file - security warning)\b/i;

function shortTitle(title: string, max = 54): string {
  const flat = title.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

/**
 * Decides whether an action needs the user's OK first. Gale asks before any
 * click, double-click or typing in a system dialog, a password or sign-in
 * screen, or a payment screen. While the model is limited to those inputs,
 * any action is checked here in one place.
 */
export function needsConfirmation(action: GaleAction, context: WindowContext): ConfirmCheck {
  if (action.action === 'done') return { required: false };

  const title = (context.title ?? '').trim();
  const processName = (context.processName ?? '').trim().toLowerCase().replace(/\.exe$/, '');
  const className = (context.className ?? '').trim();

  let reason: ConfirmReason = 'system dialog';
  let matched = false;

  if (SYSTEM_PROCESSES.has(processName) || SYSTEM_TITLE_PATTERN.test(title)) {
    matched = true;
    reason = 'system dialog';
  } else if (className === '#32770') {
    // Windows common dialog: Open, Save, Run, and many system prompts.
    matched = true;
    reason = 'system dialog';
  } else if (PASSWORD_PATTERN.test(title)) {
    matched = true;
    reason = 'password or sign-in screen';
  } else if (PAYMENT_PATTERN.test(title)) {
    matched = true;
    reason = 'payment screen';
  }

  if (!matched) return { required: false };

  const shown = title ? `“${shortTitle(title)}”` : 'The active window';
  const what =
    reason === 'system dialog'
      ? 'a system dialog'
      : reason === 'password or sign-in screen'
        ? 'a password or sign-in screen'
        : 'a payment screen';
  return {
    required: true,
    reason,
    detail: `${shown} looks like ${what}. Gale will ask before it clicks or types there.`,
  };
}
