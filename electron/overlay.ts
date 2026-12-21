/**
 * Gale's own cursor overlay.
 *
 * A separate transparent window that covers the primary display. It is
 * click-through (mouse events ignore it), never takes focus, stays out of the
 * taskbar, and on Windows is excluded from screen capture so its ring never
 * shows up in the screenshots the model sees.
 */

import { BrowserWindow, screen } from 'electron';

export type OverlayBox = { x: number; y: number; width: number; height: number };

export type OverlayEvent =
  | { type: 'pointer'; x: number; y: number; label?: string }
  | { type: 'click'; x: number; y: number }
  | { type: 'target'; box: OverlayBox | null; label?: string }
  | { type: 'hide' };

let overlayWindow: BrowserWindow | null = null;
let overlayReady = false;
let overlayWanted = false;

export function createOverlayWindow(options: { preload: string; devServerUrl?: string; indexFile: string }): BrowserWindow {
  const display = screen.getPrimaryDisplay();
  const bounds = display.bounds;

  const win = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false,
    roundedCorners: false,
    alwaysOnTop: true,
    title: 'Gale overlay',
    webPreferences: {
      preload: options.preload,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });

  win.setAlwaysOnTop(true, 'screen-saver');
  win.setIgnoreMouseEvents(true);
  if (process.platform === 'win32') {
    // Keeps the amber ring out of desktopCapturer frames and the live preview.
    win.setContentProtection(true);
  }

  win.once('ready-to-show', () => {
    overlayReady = true;
    if (overlayWanted) {
      win.showInactive();
      win.setAlwaysOnTop(true, 'screen-saver');
      win.setIgnoreMouseEvents(true);
    }
  });

  win.on('closed', () => {
    overlayWindow = null;
    overlayReady = false;
  });

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    const allowed = options.devServerUrl ? url.startsWith(options.devServerUrl) : url.startsWith('file://');
    if (!allowed) event.preventDefault();
  });

  if (options.devServerUrl) {
    void win.loadURL(`${options.devServerUrl}/?overlay=1`);
  } else {
    void win.loadFile(options.indexFile, { query: { overlay: '1' } });
  }

  overlayWindow = win;
  return win;
}

export function hasOverlay(): boolean {
  return Boolean(overlayWindow && !overlayWindow.isDestroyed());
}

export function placeOverlay(): void {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  const bounds = screen.getPrimaryDisplay().bounds;
  overlayWindow.setBounds(bounds, false);
}

export function setOverlayVisible(visible: boolean): void {
  overlayWanted = visible;
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  if (visible) {
    if (overlayReady) {
      overlayWindow.showInactive();
      overlayWindow.setAlwaysOnTop(true, 'screen-saver');
      overlayWindow.setIgnoreMouseEvents(true);
    }
  } else if (overlayWindow.isVisible()) {
    overlayWindow.hide();
  }
}

export function sendOverlayEvent(event: OverlayEvent): void {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  if (event.type !== 'hide') setOverlayVisible(true);
  overlayWindow.webContents.send('gale:overlay', event);
  if (event.type === 'hide') setOverlayVisible(false);
}
