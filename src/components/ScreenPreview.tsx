import { useEffect, useRef, useState } from 'react';
import { RefreshCw, TriangleAlert } from 'lucide-react';
import type { CaptureMode } from '../hooks/useScreenCapture';
import type { ScreenSource, ScriptStep, TaskStatus } from '../types';
import { SampleDesktop } from './SampleDesktop';

type ScreenPreviewProps = {
  mode: CaptureMode;
  stream: MediaStream | null;
  source?: ScreenSource | null;
  error?: string | null;
  step?: ScriptStep | null;
  taskStatus?: TaskStatus;
  onRetry?: () => void;
  className?: string;
  /** Hide the status badge and overlay copy (used by tiny compositions). */
  minimal?: boolean;
};

type PointerState = { x: number; y: number; label: string };

function statusText(mode: CaptureMode): string {
  switch (mode) {
    case 'live':
      return 'Live';
    case 'demo':
      return 'Demo view';
    case 'requesting':
      return 'Connecting';
    case 'error':
      return 'Access needed';
    default:
      return 'Sample view';
  }
}

export function ScreenPreview({
  mode,
  stream,
  source,
  error,
  step,
  taskStatus = 'idle',
  onRetry,
  className = '',
  minimal = false,
}: ScreenPreviewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [pointer, setPointer] = useState<PointerState | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (mode === 'live' && stream) {
      video.srcObject = stream;
      void video.play().catch(() => {
        // Autoplay can lag one frame behind mount. The stream still paints when ready.
      });
    } else {
      video.srcObject = null;
    }
  }, [mode, stream]);

  // Keep the pointer on its previous target while Gale thinks, so the move between
  // steps reads as one continuous, deliberate motion.
  useEffect(() => {
    if (step?.target) {
      setPointer({
        x: step.target.x,
        y: step.target.y,
        label: step.cursorLabel ?? 'Gale',
      });
    } else if (!step) {
      setPointer(null);
    }
  }, [step]);

  const showVideo = mode === 'live';

  return (
    <div className={`screen-preview screen-preview--${mode} ${className}`.trim()} data-mode={mode}>
      <div className="screen-preview__viewport">
        {showVideo ? (
          <video ref={videoRef} className="screen-preview__video" muted autoPlay playsInline />
        ) : (
          <SampleDesktop />
        )}

        <div className="screen-preview__vignette" aria-hidden="true" />

        {taskStatus === 'thinking' && (
          <>
            <div className="preview-scan" aria-hidden="true" />
            <div className="preview-thinking-chip">
              <span className="mini-spinner" aria-hidden="true" />
              Reading your screen
            </div>
          </>
        )}

        {step?.annotation && (
          <div
            className="preview-annotation"
            style={{
              left: `${step.annotation.x}%`,
              top: `${step.annotation.y}%`,
              width: `${step.annotation.width}%`,
              height: `${step.annotation.height}%`,
            }}
          >
            <span className="preview-annotation__label">{step.annotation.label}</span>
          </div>
        )}

        {pointer && (
          <div
            className="preview-pointer"
            style={{ left: `${pointer.x}%`, top: `${pointer.y}%` }}
            aria-hidden="true"
          >
            <svg viewBox="0 0 24 24" width="23" height="23" fill="none">
              <path
                d="M4 2.6 L19.6 11.1 L12.8 12.7 L9.3 19.4 Z"
                fill="#F7F3EA"
                stroke="#091018"
                strokeWidth="1.7"
                strokeLinejoin="round"
              />
            </svg>
            <span className="preview-pointer__label">{pointer.label}</span>
          </div>
        )}

        {step?.target && (
          <span
            key={step.id}
            className="preview-click"
            style={{ left: `${step.target.x}%`, top: `${step.target.y}%` }}
            aria-hidden="true"
          />
        )}

        {!minimal && (
          <div className="screen-preview__chrome">
            <span className={`preview-badge preview-badge--${mode}`}>
              <i aria-hidden="true" />
              {statusText(mode)}
            </span>
            {mode === 'live' && source && (
              <span className="preview-meta">
                {source.width} × {source.height}
              </span>
            )}
            {mode === 'demo' && <span className="preview-meta">Illustrative desktop</span>}
          </div>
        )}

        {mode === 'requesting' && (
          <div className="preview-requesting">
            <span className="mini-spinner" aria-hidden="true" />
            Requesting your screen…
          </div>
        )}

        {mode === 'error' && (
          <div className="preview-error" role="alert">
            <span className="preview-error__icon">
              <TriangleAlert size={18} strokeWidth={2} />
            </span>
            <strong>Live preview is not available</strong>
            <p>{error ?? 'Allow screen access in your system settings, then try again.'}</p>
            {onRetry && (
              <button type="button" className="btn btn--small btn--glass" onClick={onRetry}>
                <RefreshCw size={13} strokeWidth={2.2} />
                Try again
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
