import { AppWindow, LockKeyhole, MonitorUp, MousePointerClick, Play, ShieldCheck } from 'lucide-react';
import type { ScreenCapture } from '../hooks/useScreenCapture';
import type { CaptureKind } from '../types';
import { PanelHeader } from './PanelHeader';
import { ScreenPreview } from './ScreenPreview';

type PreviewPanelProps = {
  capture: ScreenCapture;
  onKind: (kind: CaptureKind) => void;
  onRetry: () => void;
  onDemo: () => void;
  onClose: () => void;
};

export function PreviewPanel({ capture, onKind, onRetry, onDemo, onClose }: PreviewPanelProps) {
  const live = capture.mode === 'live' && Boolean(capture.stream);
  const activeKind: CaptureKind = capture.source?.kind ?? capture.kind;
  const resolution =
    live && capture.source
      ? `${capture.source.width} × ${capture.source.height} px`
      : activeKind === 'window'
        ? 'Focused window · sample'
        : 'Preview desktop · 800 × 500';

  return (
    <section className="panel view-panel" aria-label="Live screen preview">
      <div className="panel__glow panel__glow--aqua" aria-hidden="true" />
      <PanelHeader
        eyebrow="Live view"
        title="What Gale sees"
        tone="aqua"
        onClose={onClose}
        closeLabel="Close live view"
        right={
          <span className={`head-pill ${live ? 'head-pill--live' : 'head-pill--demo'}`}>
            <i aria-hidden="true" />
            {live ? 'Live capture' : 'Demo view'}
          </span>
        }
      />

      <div className="view-grid">
        <div className="view-main">
          <ScreenPreview
            mode={capture.mode}
            stream={capture.stream}
            source={capture.source}
            error={capture.error}
            onRetry={onRetry}
          />
          <div className="view-caption">
            <span>
              <LockKeyhole size={13} strokeWidth={2} />
              Captured on this device
            </span>
            <span>Up to 30 fps</span>
          </div>
        </div>

        <aside className="view-side">
          <h3>Your screen, in Gale&apos;s corner.</h3>
          <p className="view-side__copy">
            Gale follows what you are working on. Pick the whole display or just the window in front.
          </p>

          <div className="capture-toggle" role="group" aria-label="What to capture">
            <button
              type="button"
              className={`capture-toggle__btn ${activeKind === 'screen' ? 'is-active' : ''}`}
              aria-pressed={activeKind === 'screen'}
              onClick={() => onKind('screen')}
            >
              <MonitorUp size={13} strokeWidth={2.1} aria-hidden="true" />
              Whole screen
            </button>
            <button
              type="button"
              className={`capture-toggle__btn ${activeKind === 'window' ? 'is-active' : ''}`}
              aria-pressed={activeKind === 'window'}
              onClick={() => onKind('window')}
            >
              <AppWindow size={13} strokeWidth={2.1} aria-hidden="true" />
              Focused window
            </button>
          </div>

          <div className="info-list">
            <div className="info-row">
              <span className="info-row__icon info-row__icon--aqua">
                <MonitorUp size={16} strokeWidth={2} aria-hidden="true" />
              </span>
              <div>
                <strong>{live && activeKind === 'window' ? 'Focused window' : 'Main display'}</strong>
                <small>{resolution}</small>
              </div>
            </div>
            <div className="info-row">
              <span className="info-row__icon info-row__icon--mint">
                <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />
              </span>
              <div>
                <strong>On-device capture</strong>
                <small>Frames go only to the model you connect.</small>
              </div>
            </div>
            <div className="info-row">
              <span className="info-row__icon info-row__icon--iris">
                <MousePointerClick size={16} strokeWidth={2} aria-hidden="true" />
              </span>
              <div>
                <strong>Real actions, on your OK</strong>
                <small>Gale can click, type, scroll and press keys. Esc stops at once.</small>
              </div>
            </div>
          </div>

          <button type="button" className="btn btn--primary btn--full btn--compact" onClick={onDemo}>
            <Play size={13} fill="currentColor" strokeWidth={0} aria-hidden="true" />
            Watch the demo task
          </button>
        </aside>
      </div>
    </section>
  );
}
