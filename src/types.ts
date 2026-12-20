export type GaleState = 'idle' | 'listening' | 'thinking' | 'acting';

export type PanelKind = 'onboarding' | 'preview' | 'demo' | 'settings' | null;

export type PermissionState = 'granted' | 'denied' | 'restricted' | 'not-determined' | 'unknown';

export type GaleConfig = {
  onboarded: boolean;
};

export type AppInfo = {
  version: string;
  platform: string;
  isPackaged: boolean;
  electron?: string;
};

export type ScreenSource = {
  id: string;
  name: string;
  thumbnail: string;
  width: number;
  height: number;
  scaleFactor: number;
};

export type GaleBridge = {
  isDesktop: boolean;
  initialConfig: GaleConfig;
  getConfig: () => Promise<GaleConfig>;
  setConfig: (patch: Partial<GaleConfig>) => Promise<GaleConfig>;
  getAppInfo: () => Promise<AppInfo>;
  getPermission: (kind: 'screen' | 'microphone') => Promise<PermissionState>;
  requestScreenAccess: () => Promise<PermissionState>;
  requestMicAccess: () => Promise<PermissionState>;
  getScreenSource: () => Promise<ScreenSource | null>;
  setWindowHeight: (height: number) => void;
  closeWindow: () => void;
};

export type ScriptStep = {
  id: string;
  phase: 'think' | 'act';
  title: string;
  detail: string;
  duration: number;
  /** Position of the Gale pointer inside the preview, in percent. */
  target?: { x: number; y: number };
  cursorLabel?: string;
  annotation?: {
    x: number;
    y: number;
    width: number;
    height: number;
    label: string;
  };
};

export type TaskStatus = 'idle' | 'thinking' | 'acting' | 'done' | 'stopped';

declare global {
  interface Window {
    gale?: GaleBridge;
  }
}
