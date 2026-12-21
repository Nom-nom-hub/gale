export type GaleState = 'idle' | 'listening' | 'thinking' | 'loading' | 'acting';

export type PanelKind = 'onboarding' | 'preview' | 'demo' | 'run' | 'settings' | null;

export type PermissionState = 'granted' | 'denied' | 'restricted' | 'not-determined' | 'unknown';

export type PublicModelChoice =
  | { mode: 'demo' }
  | { mode: 'local'; baseUrl: string; model: string }
  | { mode: 'cloud'; baseUrl: string; model: string; hasKey: boolean };

export type ModelPatch = {
  mode?: 'demo' | 'local' | 'cloud';
  baseUrl?: string;
  model?: string;
  apiKey?: string;
  clearKey?: boolean;
};

export type GaleConfig = {
  onboarded: boolean;
  model: PublicModelChoice;
  /** How long Gale waits for one model answer, in seconds, before it retries once. */
  requestTimeoutSec: number;
};

export type ConfigPatch = {
  onboarded?: boolean;
  model?: ModelPatch;
  requestTimeoutSec?: number;
};

export type AppInfo = {
  version: string;
  platform: string;
  isPackaged: boolean;
  electron?: string;
};

export type CaptureKind = 'screen' | 'window';

export type ScreenSource = {
  id: string;
  kind: CaptureKind;
  name: string;
  thumbnail: string;
  width: number;
  height: number;
  scaleFactor: number;
};

export type LocalModelInfo = { name: string; vision: boolean };

export type LocalModelsResult = {
  found: boolean;
  models: LocalModelInfo[];
  baseUrl: string;
  error?: string;
};

export type CheckResult = { ok: boolean; message: string };

export type RunPhase = 'idle' | 'thinking' | 'loading' | 'acting' | 'confirm' | 'done' | 'stopped' | 'error';

export type ShotInfo = { width: number; height: number; kb: number };

export type RunStep = {
  index: number;
  text: string;
  state: 'active' | 'done';
};

export type ConfirmRequest = {
  id: string;
  title: string;
  detail: string;
  actionText: string;
};

export type RunUpdate = {
  phase: RunPhase;
  text: string;
  count: number;
  limit: number;
  steps: RunStep[];
  finalMessage?: string;
  confirm?: ConfirmRequest | null;
  code?: string;
  /** Size of the screen image sent with the request. */
  image?: ShotInfo;
};

export type StartRunResult =
  | { ok: true }
  | { ok: false; error: 'no-model' | 'busy' | 'unsupported'; message?: string };

export type OverlayBox = { x: number; y: number; width: number; height: number };

export type OverlayEvent =
  | { type: 'pointer'; x: number; y: number; label?: string }
  | { type: 'click'; x: number; y: number }
  | { type: 'target'; box: OverlayBox | null; label?: string }
  | { type: 'hide' };

export type GaleBridge = {
  isDesktop: boolean;
  initialConfig: GaleConfig;
  getConfig: () => Promise<GaleConfig>;
  setConfig: (patch: ConfigPatch) => Promise<GaleConfig>;
  getAppInfo: () => Promise<AppInfo>;
  getPermission: (kind: 'screen' | 'microphone') => Promise<PermissionState>;
  requestScreenAccess: () => Promise<PermissionState>;
  requestMicAccess: () => Promise<PermissionState>;
  getScreenSource: () => Promise<ScreenSource | null>;
  getCaptureSource: (kind: CaptureKind) => Promise<ScreenSource | null>;
  discoverLocalModels: (options?: { baseUrl?: string }) => Promise<LocalModelsResult>;
  checkCloud: (options: { baseUrl?: string; apiKey?: string }) => Promise<CheckResult>;
  startRun: (prompt: string) => Promise<StartRunResult>;
  stopRun: () => Promise<boolean>;
  respondConfirm: (id: string, allow: boolean) => Promise<boolean>;
  onRunUpdate: (callback: (update: RunUpdate) => void) => () => void;
  onOverlayEvent: (callback: (event: OverlayEvent) => void) => () => void;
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

export const IDLE_RUN: RunUpdate = {
  phase: 'idle',
  text: '',
  count: 0,
  limit: 20,
  steps: [],
  confirm: null,
};

export const DEFAULT_CONFIG: GaleConfig = {
  onboarded: false,
  model: { mode: 'demo' },
  requestTimeoutSec: 180,
};

declare global {
  interface Window {
    gale?: GaleBridge;
  }
}
