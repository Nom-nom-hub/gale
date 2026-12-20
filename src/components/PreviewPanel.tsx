import { LockKeyhole, MonitorUp, MousePointer2, Play, ShieldCheck } from 'lucide-react';
import type { ScreenCapture } from '../hooks/useScreenCapture';
import { PanelHeader } from './PanelHeader';
import { ScreenPreview } from './ScreenPreview';

type PreviewPanelProps = {
  capture: ScreenCapture;
  onRetry: () => void;
  onDemo: () => void;
  onClose: () => void;
};

export function PreviewPanel({ capture, onRetry, onDemo, onClose }: PreviewPanelProps) {
  const live = capture.mode === 'live' && Boolean(capture.stream);
  const resolution =
    live && capture.source ? `${capture.source.width} × ${capture.source.height} px` : 'Preview desktop · 800 × 500';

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
            <span>Up to 15 fps</span>
          </div>
        </div>

        <aside className="view-side">
          <h3>Your screen, in Gale&apos;s corner.</h3>
          <p className="view-side__copy">
            Gale follows what you are working on. No screenshots to paste, no window names to
            explain.
          </p>

          <div className="info-list">
            <div className="info-row">
              <span className="info-row__icon info-row__icon--aqua">
                <MonitorUp size={16} strokeWidth={2} />
              </span>
              <div>
                <strong>Main display</strong>
                <small>{resolution}</small>
              </div>
            </div>
            <div className="info-row">
              <span className="info-row__icon info-row__icon--mint">
                <ShieldCheck size={16} strokeWidth={2} />
              </span>
              <div>
                <strong>On-device capture</strong>
                <small>Frames go only to the model you connect.</small>
              </div>
            </div>
            <div className="info-row">
              <span className="info-row__icon info-row__icon--iris">
                <MousePointer2 size={16} strokeWidth={2} />
              </span>
              <div>
                <strong>Preview only, for now</strong>
                <small>Mouse and keyboard actions arrive next.</small>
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
