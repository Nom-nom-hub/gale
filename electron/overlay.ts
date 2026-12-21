/**
 * Gale's own cursor overlay: the Electron window that carries the amber ring.
 *
 * A separate transparent window that covers the primary display. It is
 * click-through (mouse events ignore it), never takes focus, stays out of the
 * taskbar, sits above other apps at the screen-saver level, and on Windows is
 * excluded from screen capture so its ring never shows up in the screenshots
 * the model sees.
 *
 * Why it stayed invisible before: the window was created hidden and was shown
 * only after the window's `ready-to-show` event. On Windows that event is not
 * guaranteed for a hidden transparent window. All show logic now lives in the
 * pure OverlayController, which shows the window on the first event without
 * waiting for any window event, and queues events until the page has loaded.
 */

import { BrowserWindow, screen } from 'electron';
import {
  OverlayController,
  OVERLAY_CHANNEL,
  overlayWindowOptions,
} from './lib/overlay.ts';
import type { OverlayBounds, OverlayEvent, OverlayWindowLike } from './lib/overlay.ts';

export type { OverlayBox, OverlayEvent } from './lib/overlay.ts';

let overlayWindow: BrowserWindow | null = null;
let controller: OverlayController | null = null;

function adapterFor(win: BrowserWindow): OverlayWindowLike {
  return {
    isDestroyed: () => win.isDestroyed(),
    isVisible: () => win.isVisible(),
    showInactive: () => win.showInactive(),
    hide: () => win.hide(),
    setAlwaysOnTop: (flag, level) => win.setAlwaysOnTop(flag, level as Parameters<BrowserWindow['setAlwaysOnTop']>[1]),
    setIgnoreMouseEvents: (ignore) => win.setIgnoreMouseEvents(ignore),
    setBounds: (bounds: OverlayBounds) => win.setBounds(bounds, false),
    setContentProtection: (enable: boolean) => win.setContentProtection(enable),
    moveTop: () => win.moveTop(),
    send: (channel: string, event: OverlayEvent) => {
      if (!win.webContents.isDestroyed()) win.webContents.send(channel, event);
    },
  };
}

export function createOverlayWindow(options: { preload: string; devServerUrl?: string; indexFile: string }): BrowserWindow {
  const bounds = screen.getPrimaryDisplay().bounds;

  const win = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    ...overlayWindowOptions(options.preload),
  });

  const local = new OverlayController({ platform: process.platform, channel: OVERLAY_CHANNEL });
  controller = local;
  local.attach(adapterFor(win));
  overlayWindow = win;

  const markReady = () => {
    if (win.isDestroyed()) return;
    local.onViewReady();
  };
  win.once('ready-to-show', markReady);
  win.webContents.on('did-finish-load', markReady);
  win.webContents.on('did-fail-load', (_event, code, description) => {
    console.error(`[gale] The overlay page did not load (${code} ${description}).`);
  });
  win.on('closed', () => {
    overlayWindow = null;
    controller = null;
  });

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    const allowed = options.devServerUrl ? url.startsWith(options.devServerUrl) : url.startsWith('file://');
    if (!allowed) event.preventDefault();
  });

  // Safety net: if neither event arrives, still let the controller show the overlay and flush queued events once loading has stopped.
  const fallback = setTimeout(() => {
    if (win.isDestroyed()) return;
    if (!win.webContents.isLoading()) markReady();
  }, 2500);

  if (options.devServerUrl) {
    void win.loadURL(`${options.devServerUrl}/?overlay=1`);
  } else {
    void win.loadFile(options.indexFile, { query: { overlay: '1' } });
  }

  win.on('closed', () => clearTimeout(fallback));
  return win;
}

export function hasOverlay(): boolean {
  return Boolean(overlayWindow && !overlayWindow.isDestroyed());
}

export function placeOverlay(): void {
  if (!controller || !overlayWindow || overlayWindow.isDestroyed()) return;
  controller.place(screen.getPrimaryDisplay().bounds);
}

export function setOverlayVisible(visible: boolean): void {
  controller?.setVisible(visible);
}

export function sendOverlayEvent(event: OverlayEvent): void {
  if (!controller || !overlayWindow || overlayWindow.isDestroyed()) return;
  controller.send(event);
}
