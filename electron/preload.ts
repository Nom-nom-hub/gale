import { contextBridge, ipcRenderer } from 'electron';

type GaleConfig = { onboarded: boolean };
type PermissionState = 'granted' | 'denied' | 'restricted' | 'not-determined' | 'unknown';

const initialConfig = ipcRenderer.sendSync('gale:get-config-sync') as GaleConfig;

contextBridge.exposeInMainWorld('gale', {
  isDesktop: true,
  initialConfig,
  getConfig: (): Promise<GaleConfig> => ipcRenderer.invoke('gale:get-config'),
  setConfig: (patch: Partial<GaleConfig>): Promise<GaleConfig> => ipcRenderer.invoke('gale:set-config', patch),
  getAppInfo: (): Promise<{ version: string; platform: string; isPackaged: boolean; electron: string }> =>
    ipcRenderer.invoke('gale:app-info'),
  getPermission: (kind: 'screen' | 'microphone'): Promise<PermissionState> =>
    ipcRenderer.invoke('gale:get-permission', kind),
  requestScreenAccess: (): Promise<PermissionState> => ipcRenderer.invoke('gale:request-screen-access'),
  requestMicAccess: (): Promise<PermissionState> => ipcRenderer.invoke('gale:request-mic-access'),
  getScreenSource: (): Promise<{
    id: string;
    name: string;
    thumbnail: string;
    width: number;
    height: number;
    scaleFactor: number;
  } | null> => ipcRenderer.invoke('gale:get-screen-source'),
  setWindowHeight: (height: number): void => ipcRenderer.send('gale:set-window-height', height),
  closeWindow: (): void => ipcRenderer.send('gale:close-window'),
});
