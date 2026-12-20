import { app, BrowserWindow, desktopCapturer, ipcMain, screen, session, systemPreferences } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';

type GaleConfig = {
  onboarded: boolean;
};

type PermissionState = 'granted' | 'denied' | 'restricted' | 'not-determined' | 'unknown';

const WINDOW_WIDTH = 960;
const COLLAPSED_HEIGHT = 112;
const INITIAL_HEIGHT = 760;
const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;

let mainWindow: BrowserWindow | null = null;

function configPath(): string {
  return path.join(app.getPath('userData'), 'gale-config.json');
}

function readConfig(): GaleConfig {
  try {
    const raw = fs.readFileSync(configPath(), 'utf8');
    const parsed = JSON.parse(raw) as Partial<GaleConfig>;
    return { onboarded: parsed.onboarded === true };
  } catch {
    return { onboarded: false };
  }
}

function writeConfig(next: GaleConfig): GaleConfig {
  try {
    fs.mkdirSync(path.dirname(configPath()), { recursive: true });
    fs.writeFileSync(configPath(), JSON.stringify(next, null, 2), 'utf8');
  } catch (error) {
    console.error('[gale] Could not save config:', error);
  }
  return next;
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
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  // The window sizes itself to its content. The user cannot drag-resize it.
  mainWindow.on('will-resize', (event) => event.preventDefault());

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow) return;
    mainWindow.show();
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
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
    void mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), {
      query: { electron: '1' },
    });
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

async function getScreenSource() {
  try {
    const display = screen.getPrimaryDisplay();
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 640, height: 400 },
      fetchWindowIcons: false,
    });
    if (sources.length === 0) return null;
    const primary = sources.find((source) => source.display_id === String(display.id)) ?? sources[0];
    return {
      id: primary.id,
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

function registerIpc(): void {
  ipcMain.on('gale:get-config-sync', (event) => {
    event.returnValue = readConfig();
  });

  ipcMain.handle('gale:get-config', () => readConfig());

  ipcMain.handle('gale:set-config', (_event, patch: Partial<GaleConfig>) => {
    const current = readConfig();
    return writeConfig({
      onboarded: typeof patch?.onboarded === 'boolean' ? patch.onboarded : current.onboarded,
    });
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
  ipcMain.handle('gale:get-screen-source', () => getScreenSource());

  ipcMain.on('gale:set-window-height', (_event, height: number) => {
    if (typeof height !== 'number' || !Number.isFinite(height)) return;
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

    screen.on('display-metrics-changed', () => {
      if (mainWindow) placeWindow(mainWindow.getBounds().height);
    });
    screen.on('display-added', () => {
      if (mainWindow) placeWindow(mainWindow.getBounds().height);
    });
    screen.on('display-removed', () => {
      if (mainWindow) placeWindow(mainWindow.getBounds().height);
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
