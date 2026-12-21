/**
 * Overlay controller. Pure logic, no Electron imports, so it can be tested.
 *
 * The overlay window is created hidden. The first version only showed it after
 * the window's `ready-to-show` event, and on Windows that event does not always
 * arrive for a hidden transparent window. Every overlay event was then sent to
 * a window that never became visible. This controller never waits for that
 * event: showing the overlay is unconditional, the mouse-passthrough and
 * topmost flags are set again on every show, and events that arrive before the
 * overlay page has loaded are queued and sent as soon as it is ready.
 */

export type OverlayBox = { x: number; y: number; width: number; height: number };

export type OverlayEvent =
  | { type: 'pointer'; x: number; y: number; label?: string }
  | { type: 'click'; x: number; y: number }
  | { type: 'target'; box: OverlayBox | null; label?: string }
  | { type: 'hide' };

export type OverlayBounds = { x: number; y: number; width: number; height: number };

export type OverlayWindowLike = {
  isDestroyed(): boolean;
  isVisible(): boolean;
  showInactive(): void;
  hide(): void;
  setAlwaysOnTop(flag: boolean, level?: string): void;
  setIgnoreMouseEvents(ignore: boolean): void;
  setBounds(bounds: OverlayBounds, animate?: boolean): void;
  setContentProtection?(enable: boolean): void;
  moveTop?(): void;
  send(channel: string, event: OverlayEvent): void;
};

export const OVERLAY_CHANNEL = 'gale:overlay';
export const OVERLAY_TOP_LEVEL = 'screen-saver';
export const MAX_QUEUED_EVENTS = 20;

/** Options for the overlay BrowserWindow. Hidden until the first event, always transparent and click-through. */
export function overlayWindowOptions(preload: string) {
  return {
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
      preload,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  };
}

export class OverlayController {
  private win: OverlayWindowLike | null = null;
  private loaded = false;
  private wanted = false;
  private queue: OverlayEvent[] = [];
  private platform: string;
  private channel: string;

  constructor(options: { platform?: string; channel?: string } = {}) {
    this.platform = options.platform ?? 'linux';
    this.channel = options.channel ?? OVERLAY_CHANNEL;
  }

  attach(win: OverlayWindowLike): void {
    this.win = win;
    this.loaded = false;
    this.wanted = false;
    this.queue = [];
    win.setIgnoreMouseEvents(true);
    if (this.platform === 'win32' && typeof win.setContentProtection === 'function') {
      // Keeps the amber ring out of desktopCapturer frames and Gale's own live view.
      win.setContentProtection(true);
    }
  }

  /** Call on `did-finish-load`, `ready-to-show`, or as a fallback once loading is done. */
  onViewReady(): void {
    const first = !this.loaded;
    this.loaded = true;
    if (this.wanted) this.show();
    if (!first) return;
    const queued = this.queue.splice(0);
    for (const event of queued) this.deliver(event);
  }

  place(bounds: OverlayBounds): void {
    if (!this.win || this.win.isDestroyed()) return;
    this.win.setBounds(bounds, false);
  }

  /** Shows or hides the overlay window. Showing never waits for a window event. */
  setVisible(visible: boolean): void {
    this.wanted = visible;
    if (!this.win || this.win.isDestroyed()) return;
    if (visible) {
      this.show();
    } else {
      this.queue.length = 0;
      if (this.win.isVisible()) this.win.hide();
    }
  }

  isWanted(): boolean {
    return this.wanted;
  }

  send(event: OverlayEvent): void {
    if (!this.win || this.win.isDestroyed()) return;
    if (event.type === 'hide') {
      this.queue.length = 0;
      this.wanted = false;
      if (this.loaded) this.deliver(event);
      if (this.win.isVisible()) this.win.hide();
      return;
    }
    this.wanted = true;
    this.show();
    if (this.loaded) {
      this.deliver(event);
      return;
    }
    this.queue.push(event);
    if (this.queue.length > MAX_QUEUED_EVENTS) this.queue.shift();
  }

  private show(): void {
    if (!this.win || this.win.isDestroyed()) return;
    this.win.showInactive();
    this.win.setAlwaysOnTop(true, OVERLAY_TOP_LEVEL);
    this.win.setIgnoreMouseEvents(true);
    this.win.moveTop?.();
  }

  private deliver(event: OverlayEvent): void {
    if (!this.win || this.win.isDestroyed()) return;
    this.win.send(this.channel, event);
  }
}
