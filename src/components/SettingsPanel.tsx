import { RotateCcw } from 'lucide-react';
import type { AppInfo } from '../types';
import { PanelHeader } from './PanelHeader';

type SettingsPanelProps = {
  appInfo: AppInfo;
  isDesktop: boolean;
  onReplayOnboarding: () => void;
  onClose: () => void;
  onQuit: () => void;
};

function platformLabel(info: AppInfo): string {
  switch (info.platform) {
    case 'win32':
      return 'Windows';
    case 'darwin':
      return 'macOS';
    case 'linux':
      return 'Linux';
    default:
      return 'Web preview';
  }
}

export function SettingsPanel({
  appInfo,
  isDesktop,
  onReplayOnboarding,
  onClose,
  onQuit,
}: SettingsPanelProps) {
  return (
    <section className="panel settings-panel" aria-label="Gale settings">
      <div className="panel__glow panel__glow--iris" aria-hidden="true" />
      <PanelHeader eyebrow="Gale" title="Settings" tone="iris" onClose={onClose} closeLabel="Close settings" />

      <div className="settings-list">
        <div className="settings-row">
          <div className="settings-row__copy">
            <strong>Setup tour</strong>
            <span>Walk through the welcome, screen access and microphone again.</span>
          </div>
          <button type="button" className="btn btn--glass btn--compact" onClick={onReplayOnboarding}>
            <RotateCcw size={13} strokeWidth={2.2} aria-hidden="true" />
            Replay setup
          </button>
        </div>

        <div className="settings-row">
          <div className="settings-row__copy">
            <strong>Model</strong>
            <span>Connect local Ollama or any compatible endpoint. Model setup arrives in the next stage.</span>
          </div>
          <span className="settings-pill">Not connected</span>
        </div>

        <div className="settings-row">
          <div className="settings-row__copy">
            <strong>App</strong>
            <span>
              {platformLabel(appInfo)} · v{appInfo.version}
              {appInfo.electron ? ` · Electron ${appInfo.electron}` : ''}
            </span>
          </div>
          <span className="settings-pill settings-pill--mint">Stage 1 shell</span>
        </div>

        <div className="settings-row">
          <div className="settings-row__copy">
            <strong>Mock mode</strong>
            <span>The demo task and preview are local. Gale does not control your mouse or keyboard yet.</span>
          </div>
          <span className="settings-pill settings-pill--aqua">On</span>
        </div>
      </div>

      {isDesktop && (
        <div className="settings-foot">
          <span>Gale stays on top until you quit.</span>
          <button type="button" className="btn btn--quiet btn--danger" onClick={onQuit}>
            Quit Gale
          </button>
        </div>
      )}
    </section>
  );
}
