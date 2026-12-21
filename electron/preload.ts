import { contextBridge, ipcRenderer } from 'electron';

type PublicConfig = {
  onboarded: boolean;
  model:
    | { mode: 'demo' }
    | { mode: 'local'; baseUrl: string; model: string }
    | { mode: 'cloud'; baseUrl: string; model: string; hasKey: boolean };
  requestTimeoutSec: number;
};

type LocalModelInfo = { name: string; vision: boolean };

type PermissionState = 'granted' | 'denied' | 'restricted' | 'not-determined' | 'unknown';

const initialConfig = ipcRenderer.sendSync('gale:get-config-sync') as PublicConfig;

function subscribe<T>(channel: string, callback: (payload: T) => void): () => void {
  const listener = (_event: unknown, payload: T) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('gale', {
  isDesktop: true,
  initialConfig,
  getConfig: (): Promise<PublicConfig> => ipcRenderer.invoke('gale:get-config'),
  setConfig: (patch: unknown): Promise<PublicConfig> => ipcRenderer.invoke('gale:set-config', patch),
  getAppInfo: (): Promise<{ version: string; platform: string; isPackaged: boolean; electron: string }> =>
    ipcRenderer.invoke('gale:app-info'),
  getPermission: (kind: 'screen' | 'microphone'): Promise<PermissionState> =>
    ipcRenderer.invoke('gale:get-permission', kind),
  requestScreenAccess: (): Promise<PermissionState> => ipcRenderer.invoke('gale:request-screen-access'),
  requestMicAccess: (): Promise<PermissionState> => ipcRenderer.invoke('gale:request-mic-access'),
  getScreenSource: (): Promise<{
    id: string;
    kind: 'screen' | 'window';
    name: string;
    thumbnail: string;
    width: number;
    height: number;
    scaleFactor: number;
  } | null> => ipcRenderer.invoke('gale:get-screen-source'),
  getCaptureSource: (kind: 'screen' | 'window'): Promise<{
    id: string;
    kind: 'screen' | 'window';
    name: string;
    thumbnail: string;
    width: number;
    height: number;
    scaleFactor: number;
  } | null> => ipcRenderer.invoke('gale:get-capture-source', kind),
  discoverLocalModels: (options?: { baseUrl?: string }): Promise<{
    found: boolean;
    models: LocalModelInfo[];
    baseUrl: string;
    error?: string;
  }> => ipcRenderer.invoke('gale:discover-local', options ?? {}),
  checkCloud: (options: { baseUrl?: string; apiKey?: string }): Promise<{ ok: boolean; message: string }> =>
    ipcRenderer.invoke('gale:check-cloud', options ?? {}),
  startRun: (prompt: string): Promise<{ ok: true } | { ok: false; error: 'no-model' | 'busy' | 'unsupported'; message?: string }> =>
    ipcRenderer.invoke('gale:run-start', prompt),
  stopRun: (): Promise<boolean> => ipcRenderer.invoke('gale:run-stop'),
  respondConfirm: (id: string, allow: boolean): Promise<boolean> =>
    ipcRenderer.invoke('gale:run-confirm', id, allow),
  onRunUpdate: (callback: (update: unknown) => void): (() => void) => subscribe('gale:run-update', callback),
  onOverlayEvent: (callback: (event: unknown) => void): (() => void) => subscribe('gale:overlay', callback),
  setWindowHeight: (height: number): void => ipcRenderer.send('gale:set-window-height', height),
  closeWindow: (): void => ipcRenderer.send('gale:close-window'),
});
