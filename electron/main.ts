import {
  app,
  BrowserWindow,
  desktopCapturer,
  globalShortcut,
  ipcMain,
  screen,
  session,
  systemPreferences,
} from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { startRun, stopRun, respondConfirm } from './agent.ts';
import { getForegroundInfo } from './control.ts';
import {
  DEFAULT_LOCAL_BASE,
  mergeConfig,
  normalizeBaseUrl,
  normalizeConfig,
  normalizeLocalBase,
  publicConfig,
} from './lib/config.ts';
import type { GaleConfig } from './lib/config.ts';
import { listLocalModels, checkCloud } from './lib/provider.ts';
import { createOverlayWindow, placeOverlay } from './overlay.ts';

type PermissionState = 'granted' | 'denied' | 'restricted' | 'not-determined' | 'unknown';

const WINDOW_WIDTH = 960;
const COLLAPSED_HEIGHT = 98;
const INITIAL_HEIGHT = 760;
const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;
const INDEX_FILE = path.join(__dirname, '..', 'dist', 'index.html');
const PRELOAD_FILE = path.join(__dirname, 'preload.js');

let mainWindow: BrowserWindow | null = null;
/** Whether Gale currently holds the global Esc shortcut (only while a run is active). */
let escapeRegistered = false;

function configPath(): string {
  return path.join(app.getPath('userData'), 'gale-config.json');
}

function readConfig(): GaleConfig {
  try {
    const raw = fs.readFileSync(configPath(), 'utf8');
    return normalizeConfig(JSON.parse(raw));
  } catch {
    return normalizeConfig(undefined);
  }
}

function writeConfig(next: GaleConfig): GaleConfig {
  const clean = normalizeConfig(next);
  try {
    fs.mkdirSync(path.dirname(configPath()), { recursive: true });
    fs.writeFileSync(configPath(), JSON.stringify(clean, null, 2), { encoding: 'utf8', mode: 0o600 });
  } catch (error) {
    console.error('[gale] Could not save config:', error);
  }
  return clean;
}

function primaryWorkArea() {
  const display = screen.getPrimaryDisplay();
  return display.workArea;
}

function placeWindow(height: number): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const area = primaryWorkArea();
  const safeHeight = Math.max(COLLAPSED_HEIGHT, Math.min(Math.round(height), area.height - 8));
  const x = Math.round(area.x + (area.width - WINDOW_WIDTH) / 2);
  const y = Math.round(area.y + 2);
  mainWindow.setBounds({ x, y, width: WINDOW_WIDTH, height: safeHeight }, false);
}

function createWindow(): void {
  const config = readConfig();
  const area = primaryWorkArea();

  mainWindow = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: config.onboarded ? COLLAPSED_HEIGHT : INITIAL_HEIGHT,
    x: Math.round(area.x + (area.width - WINDOW_WIDTH) / 2),
    y: Math.round(area.y + 2),
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: true,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: false,
    hasShadow: false,
    roundedCorners: false,
    alwaysOnTop: true,
    title: 'Gale',
    webPreferences: {
      preload: PRELOAD_FILE,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  if (process.platform === 'win32') {
    // Keep Gale's own bar and panel out of screenshots, so the model never sees
    // Gale over the app it is working on.
    mainWindow.setContentProtection(true);
  }

  // The window sizes itself to its content. The user cannot drag-resize it.
  mainWindow.on('will-resize', (event) => event.preventDefault());

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow) return;
    mainWindow.show();
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    stopRun();
  });

  // The renderer only ever loads the local UI. New windows and navigation are blocked.
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = DEV_SERVER_URL ? url.startsWith(DEV_SERVER_URL) : url.startsWith('file://');
    if (!allowed) event.preventDefault();
  });

  if (DEV_SERVER_URL) {
    void mainWindow.loadURL(`${DEV_SERVER_URL}/?electron=1`);
  } else {
    void mainWindow.loadFile(INDEX_FILE, { query: { electron: '1' } });
  }

  if (process.env.GALE_DEVTOOLS === '1') {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  }
}

function getPermissionState(kind: 'screen' | 'microphone'): PermissionState {
  if (process.platform === 'darwin') {
    return systemPreferences.getMediaAccessStatus(kind) as PermissionState;
  }
  if (process.platform === 'win32') {
    // Windows has no separate screen-recording consent for desktop apps.
    if (kind === 'screen') return 'granted';
    return systemPreferences.getMediaAccessStatus('microphone') as PermissionState;
  }
  // Linux handles capture through the desktop portal or the active display server.
  return 'granted';
}

async function requestScreenAccess(): Promise<PermissionState> {
  if (process.platform === 'darwin') {
    // Calling getSources triggers the macOS screen-recording prompt when needed.
    try {
      await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 16, height: 16 } });
    } catch (error) {
      console.error('[gale] Screen access request failed:', error);
    }
    return getPermissionState('screen');
  }
  return getPermissionState('screen');
}

async function requestMicAccess(): Promise<PermissionState> {
  if (process.platform === 'darwin') {
    try {
      const granted = await systemPreferences.askForMediaAccess('microphone');
      return granted ? 'granted' : 'denied';
    } catch (error) {
      console.error('[gale] Microphone access request failed:', error);
      return 'denied';
    }
  }
  return getPermissionState('microphone');
}

type CaptureKind = 'screen' | 'window';

type CaptureSource = {
  id: string;
  kind: CaptureKind;
  name: string;
  thumbnail: string;
  width: number;
  height: number;
  scaleFactor: number;
};

async function getScreenSourceFor(display: Electron.Display): Promise<CaptureSource | null> {
  try {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 640, height: 400 },
      fetchWindowIcons: false,
    });
    if (sources.length === 0) return null;
    const primary = sources.find((source) => source.display_id === String(display.id)) ?? sources[0];
    return {
      id: primary.id,
      kind: 'screen',
      name: primary.name,
      thumbnail: primary.thumbnail.toDataURL(),
      width: Math.round(display.size.width * display.scaleFactor),
      height: Math.round(display.size.height * display.scaleFactor),
      scaleFactor: display.scaleFactor,
    };
  } catch (error) {
    console.error('[gale] Could not list screen sources:', error);
    return null;
  }
}

async function getFocusedWindowSource(display: Electron.Display): Promise<CaptureSource | null> {
  if (process.platform !== 'win32') return null;
  try {
    const foreground = await getForegroundInfo();
    if (!foreground.hwnd) return null;
    const sources = await desktopCapturer.getSources({
      types: ['window'],
      thumbnailSize: { width: 320, height: 200 },
      fetchWindowIcons: false,
    });
    const match = sources.find((source) => {
      const parts = source.id.split(':');
      return parts[0] === 'window' && Number(parts[1]) === foreground.hwnd;
    });
    if (!match) return null;
    const scale = display.scaleFactor || 1;
    return {
      id: match.id,
      kind: 'window',
      name: foreground.title || match.name || 'Focused window',
      thumbnail: match.thumbnail.toDataURL(),
      width: Math.max(1, Math.round(foreground.width * scale)),
      height: Math.max(1, Math.round(foreground.height * scale)),
      scaleFactor: scale,
    };
  } catch (error) {
    console.error('[gale] Could not find the focused window:', error);
    return null;
  }
}

async function getCaptureSource(kind: CaptureKind): Promise<CaptureSource | null> {
  const display = screen.getPrimaryDisplay();
  if (kind === 'window') {
    const focused = await getFocusedWindowSource(display);
    if (focused) return focused;
  }
  return getScreenSourceFor(display);
}

function tagsUrlFor(baseUrl: string): string {
  try {
    return `${new URL(baseUrl).origin}/api/tags`;
  } catch {
    return `${defaultLocalOrigin()}/api/tags`;
  }
}

/**
 * Esc stops a run from anywhere on the desktop. It is registered for the
 * lifetime of a run, not for the lifetime of the window: while Gale is idle
 * Esc belongs to whatever the user is doing. The registration is released by
 * the run's own cleanup, and a refused registration is logged instead of
 * swallowed.
 */
function registerEscape(): void {
  if (escapeRegistered) return;
  try {
    if (globalShortcut.register('Escape', () => stopRun())) {
      escapeRegistered = true;
    } else {
      console.warn('[gale] Esc is already taken by another app; Esc will only stop a run while Gale has focus.');
    }
  } catch (error) {
    console.warn('[gale] Could not register Esc:', error);
  }
}

function unregisterEscape(): void {
  if (!escapeRegistered) return;
  escapeRegistered = false;
  try {
    globalShortcut.unregister('Escape');
  } catch {
    // The shortcut was already released by the system.
  }
}

function defaultLocalOrigin(): string {
  return 'http://127.0.0.1:11434';
}

function registerIpc(): void {
  ipcMain.on('gale:get-config-sync', (event) => {
    event.returnValue = publicConfig(readConfig());
  });

  ipcMain.handle('gale:get-config', () => publicConfig(readConfig()));

  ipcMain.handle('gale:set-config', (_event, patch: unknown) => {
    const current = readConfig();
    const next = writeConfig(mergeConfig(current, patch));
    return publicConfig(next);
  });

  ipcMain.handle('gale:discover-local', async (_event, raw?: unknown) => {
    const requested =
      raw && typeof raw === 'object' && typeof (raw as { baseUrl?: unknown }).baseUrl === 'string'
        ? (raw as { baseUrl: string }).baseUrl
        : undefined;
    const baseUrl = normalizeLocalBase(requested ?? DEFAULT_LOCAL_BASE);
    return listLocalModels({ baseUrl, tagsUrl: tagsUrlFor(baseUrl), timeoutMs: 4000 });
  });

  ipcMain.handle('gale:check-cloud', async (_event, raw?: unknown) => {
    const patch = raw && typeof raw === 'object' ? (raw as { baseUrl?: unknown; apiKey?: unknown }) : {};
    const baseUrl = normalizeBaseUrl(patch.baseUrl);
    if (!baseUrl) return { ok: false, message: 'Enter a valid http or https base URL.' };
    const current = readConfig();
    const incomingKey = typeof patch.apiKey === 'string' ? patch.apiKey.replace(/[\r\n\t]/g, '').trim() : '';
    const savedKey =
      current.model.mode === 'cloud' && current.model.baseUrl === baseUrl ? current.model.apiKey : '';
    const apiKey = incomingKey || savedKey;
    return checkCloud({ baseUrl, apiKey: apiKey || undefined, timeoutMs: 10_000 });
  });

  ipcMain.handle('gale:app-info', () => ({
    version: app.getVersion(),
    platform: process.platform,
    isPackaged: app.isPackaged,
    electron: process.versions.electron,
  }));

  ipcMain.handle('gale:get-permission', (_event, kind: 'screen' | 'microphone') =>
    getPermissionState(kind === 'microphone' ? 'microphone' : 'screen'),
  );

  ipcMain.handle('gale:request-screen-access', () => requestScreenAccess());
  ipcMain.handle('gale:request-mic-access', () => requestMicAccess());
  ipcMain.handle('gale:get-screen-source', () => getCaptureSource('screen'));
  ipcMain.handle('gale:get-capture-source', (_event, kind: CaptureKind) =>
    getCaptureSource(kind === 'window' ? 'window' : 'screen'),
  );

  ipcMain.handle('gale:run-start', (_event, rawPrompt: unknown) => {
    const prompt = typeof rawPrompt === 'string' ? rawPrompt.trim().slice(0, 4000) : '';
    if (!prompt) return { ok: false, error: 'no-model' as const };
    const result = startRun(prompt, readConfig(), {
      emit: (update) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('gale:run-update', update);
        }
      },
      onFinished: () => {
        unregisterEscape();
      },
    });
    if (result.ok) registerEscape();
    return result;
  });

  ipcMain.handle('gale:run-stop', () => {
    stopRun();
    return true;
  });

  ipcMain.handle('gale:run-confirm', (_event, id: unknown, allow: unknown) =>
    respondConfirm(typeof id === 'string' ? id : '', allow === true),
  );

  ipcMain.on('gale:set-window-height', (_event, height: number) => {
    if (typeof height !== 'number' || !Number.isFinite(height) || height < 60) return;
    placeWindow(height);
  });

  ipcMain.on('gale:close-window', () => {
    mainWindow?.close();
  });
}

function configurePermissions(): void {
  const allowed = new Set(['media', 'display-capture', 'audioCapture', 'videoCapture']);
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(allowed.has(permission));
  });
  session.defaultSession.setPermissionCheckHandler((_webContents, permission) => allowed.has(permission));
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    if (process.platform === 'win32') {
      app.setAppUserModelId('com.gale.desktop');
    }
    configurePermissions();
    registerIpc();
    createWindow();
    createOverlayWindow({ preload: PRELOAD_FILE, devServerUrl: DEV_SERVER_URL, indexFile: INDEX_FILE });

    const replaceWindows = () => {
      if (mainWindow) placeWindow(mainWindow.getBounds().height);
      placeOverlay();
    };
    screen.on('display-metrics-changed', replaceWindows);
    screen.on('display-added', replaceWindows);
    screen.on('display-removed', replaceWindows);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('will-quit', () => {
    escapeRegistered = false;
    globalShortcut.unregisterAll();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
