/**
 * Wires the pure action loop to the real desktop: screen capture, the model
 * provider, Windows input, the overlay and the window's update channel.
 */

import { desktopCapturer, screen } from 'electron';
import type { Display } from 'electron';
import type { GaleAction, ImageBounds, WindowContext } from './lib/actions.ts';
import type { GaleConfig } from './lib/config.ts';
import { DEFAULT_LIMITS, runLoop } from './lib/loop.ts';
import type { ConfirmRequest, LoopOverlay, RunUpdate, ScreenShot } from './lib/loop.ts';
import { chatCompletion } from './lib/provider.ts';
import { fitShotSize, MAX_SHOT_WIDTH } from './lib/shot.ts';
import { clickAt, getForegroundInfo, pressKeys, scrollAt, typeText } from './control.ts';
import { sendOverlayEvent } from './overlay.ts';

export type StartRunResult =
  | { ok: true }
  | { ok: false; error: 'no-model' | 'busy' | 'unsupported'; message?: string };

export type AgentOptions = {
  emit: (update: RunUpdate) => void;
  onFinished: () => void;
};

type ActiveRun = {
  controller: AbortController;
  pending: { id: string; resolve: (allow: boolean) => void } | null;
  /** False once Stop is pressed, so a run that is still unwinding is silent. */
  live: boolean;
};

let active: ActiveRun | null = null;

export function isRunActive(): boolean {
  return active !== null;
}

export function stopRun(): void {
  if (!active) return;
  const state = active;
  state.live = false;
  const pending = state.pending;
  state.pending = null;
  pending?.resolve(false);
  state.controller.abort();
  // Release the run slot right away. The loop also clears it in its own
  // finally, but a run that is stuck on a slow provider call must not block
  // the next run until the request times out. `live = false` above keeps the
  // unwinding run from emitting over the run that replaces it.
  if (active === state) active = null;
}

export function respondConfirm(id: string, allow: boolean): boolean {
  if (!active || !active.pending || active.pending.id !== id) return false;
  const pending = active.pending;
  active.pending = null;
  pending.resolve(allow === true);
  return true;
}

/** Screenshot pixel -> DIP inside the overlay window (which covers the primary display). */
function toDip(bounds: ImageBounds, display: Display, x: number, y: number): { x: number; y: number } {
  return {
    x: (x / Math.max(1, bounds.width)) * display.size.width,
    y: (y / Math.max(1, bounds.height)) * display.size.height,
  };
}

/** Screenshot pixel -> physical screen pixel for Win32 input (DPI aware helper). */
function toPhysical(bounds: ImageBounds, display: Display, x: number, y: number): { x: number; y: number } {
  const dip = toDip(bounds, display, x, y);
  const scale = display.scaleFactor || 1;
  return {
    x: Math.round((display.bounds.x + dip.x) * scale),
    y: Math.round((display.bounds.y + dip.y) * scale),
  };
}

async function captureScreen(): Promise<ScreenShot> {
  const display = screen.getPrimaryDisplay();
  const scale = display.scaleFactor || 1;
  // One image, at most 1280 px wide, so the request stays small on 4K screens.
  const target = fitShotSize(display.size.width * scale, display.size.height * scale, MAX_SHOT_WIDTH);
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width: target.width, height: target.height },
    fetchWindowIcons: false,
  });
  const primary = sources.find((source) => source.display_id === String(display.id)) ?? sources[0];
  if (!primary) throw new Error('No screen was found.');
  const size = primary.thumbnail.getSize();
  if (!size.width || !size.height) throw new Error('The screen image was empty.');
  const jpeg = primary.thumbnail.toJPEG(72);
  return {
    dataUrl: `data:image/jpeg;base64,${jpeg.toString('base64')}`,
    width: size.width,
    height: size.height,
  };
}

function plainError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    const message = error.message.replace(/\s+/g, ' ').trim();
    return message.length > 160 ? `${message.slice(0, 157)}…` : message;
  }
  return fallback;
}

async function executeAction(action: GaleAction, bounds: ImageBounds): Promise<string> {
  const display = screen.getPrimaryDisplay();
  switch (action.action) {
    case 'click': {
      await clickAt(toPhysical(bounds, display, action.x, action.y), 1);
      return 'The click was sent.';
    }
    case 'double_click': {
      await clickAt(toPhysical(bounds, display, action.x, action.y), 2);
      return 'The double-click was sent.';
    }
    case 'type': {
      await typeText(action.text);
      return `Typed ${action.text.length} character${action.text.length === 1 ? '' : 's'}.`;
    }
    case 'key': {
      await pressKeys(action.keys.split('+'));
      return `Pressed ${action.keys}.`;
    }
    case 'scroll': {
      const point =
        action.x !== undefined && action.y !== undefined
          ? toPhysical(bounds, display, action.x, action.y)
          : null;
      await scrollAt(point, action.direction, action.amount);
      return 'The scroll was sent.';
    }
    case 'done':
      return '';
  }
}

function makeOverlay(readBounds: () => ImageBounds): LoopOverlay {
  return {
    pointer: (x, y, label) => {
      const display = screen.getPrimaryDisplay();
      const point = toDip(readBounds(), display, x, y);
      sendOverlayEvent({ type: 'pointer', x: point.x, y: point.y, label });
    },
    target: (box) => {
      if (!box) {
        sendOverlayEvent({ type: 'target', box: null });
        return;
      }
      const display = screen.getPrimaryDisplay();
      const bounds = readBounds();
      const topLeft = toDip(bounds, display, box.x, box.y);
      const bottomRight = toDip(bounds, display, box.x + box.width, box.y + box.height);
      sendOverlayEvent({
        type: 'target',
        box: {
          x: topLeft.x,
          y: topLeft.y,
          width: Math.max(4, bottomRight.x - topLeft.x),
          height: Math.max(4, bottomRight.y - topLeft.y),
        },
      });
    },
    click: (x, y) => {
      const display = screen.getPrimaryDisplay();
      const point = toDip(readBounds(), display, x, y);
      sendOverlayEvent({ type: 'click', x: point.x, y: point.y });
    },
    hide: () => sendOverlayEvent({ type: 'hide' }),
  };
}

export function startRun(prompt: string, config: GaleConfig, options: AgentOptions): StartRunResult {
  if (active) return { ok: false, error: 'busy' };
  const model = config.model;
  if (model.mode === 'demo') return { ok: false, error: 'no-model' };
  if (process.platform !== 'win32') {
    return {
      ok: false,
      error: 'unsupported',
      message: 'Real mouse and keyboard actions are only available on Windows in this stage.',
    };
  }

  const controller = new AbortController();
  const state: ActiveRun = { controller, pending: null, live: true };
  active = state;

  // A stopped run can still be unwinding while a new run starts. Only the
  // run that owns the slot may write to the window or hide the overlay.
  const ownsRun = () => state.live && active === state;
  const emit = (update: RunUpdate) => {
    if (!ownsRun()) return;
    options.emit(update);
  };

  let latestBounds: ImageBounds = { width: 1280, height: 720 };

  const confirm = (request: ConfirmRequest) =>
    new Promise<boolean>((resolve) => {
      if (state.controller.signal.aborted || !ownsRun()) {
        resolve(false);
        return;
      }
      state.pending = { id: request.id, resolve };
    });

  const getContext = async (): Promise<WindowContext> => {
    const info = await getForegroundInfo();
    return { title: info.title, processName: info.processName, className: info.className };
  };

  const run = async () => {
    try {
      await runLoop({
        prompt,
        signal: state.controller.signal,
        capture: async () => {
          const shot = await captureScreen();
          latestBounds = { width: shot.width, height: shot.height };
          return shot;
        },
        callModel: ({ messages }) =>
          chatCompletion({
            baseUrl: model.baseUrl,
            model: model.model,
            apiKey: model.mode === 'cloud' ? model.apiKey : undefined,
            messages,
            signal: state.controller.signal,
            timeoutMs: config.requestTimeoutSec * 1000,
          }),
        execute: executeAction,
        overlay: makeOverlay(() => latestBounds),
        getContext,
        confirm,
        emit,
      });
    } catch (error) {
      emit({
        phase: 'error',
        text: 'Gale stopped.',
        count: 0,
        limit: DEFAULT_LIMITS.maxActions,
        steps: [],
        finalMessage: `Gale stopped: ${plainError(error, 'an unexpected error occurred')}`,
        code: 'internal',
      });
    } finally {
      // Always release the run slot, even when the loop failed before it could
      // report anything. A stuck `active` makes every later run answer "busy"
      // until the app is restarted.
      const owned = ownsRun();
      if (active === state) active = null;
      if (owned) {
        try {
          sendOverlayEvent({ type: 'hide' });
        } catch {
          // The overlay may already be gone; the run still has to end cleanly.
        }
      }
      // Only the run that still owns the slot may clean up after it. A run
      // that was stopped and replaced must not release the new run's Esc or
      // report itself finished.
      if (owned) {
        try {
          options.onFinished();
        } catch {
          // Nothing more can be done here.
        }
      }
    }
  };

  // `run` never rejects: its own catch/finally handles everything. Guard the
  // call anyway so a synchronous throw can never leave `active` set.
  try {
    void run();
  } catch (error) {
    state.live = false;
    if (active === state) active = null;
    return { ok: false, error: 'unsupported', message: plainError(error, 'Gale could not start this run.') };
  }
  return { ok: true };
}
