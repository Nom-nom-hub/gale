import { Check, RotateCcw, ShieldAlert, Sparkles, Square, TriangleAlert } from 'lucide-react';
import type { ScreenCapture } from '../hooks/useScreenCapture';
import type { PublicModelChoice, RunUpdate } from '../types';
import { PanelHeader } from './PanelHeader';
import { ScreenPreview } from './ScreenPreview';

type RunPanelProps = {
  run: RunUpdate;
  prompt: string;
  model: PublicModelChoice;
  capture: ScreenCapture;
  onRetry: () => void;
  onStop: () => void;
  onRunAgain: () => void;
  onClose: () => void;
  onConfirm: (id: string, allow: boolean) => void;
};

function modelName(model: PublicModelChoice): string {
  if (model.mode === 'demo') return 'No model';
  return model.model;
}

function modelKind(model: PublicModelChoice): string {
  if (model.mode === 'local') return 'Local Ollama';
  if (model.mode === 'cloud') return 'Cloud endpoint';
  return 'No model';
}

export function RunPanel({
  run,
  prompt,
  model,
  capture,
  onRetry,
  onStop,
  onRunAgain,
  onClose,
  onConfirm,
}: RunPanelProps) {
  const thinking = run.phase === 'thinking';
  const loading = run.phase === 'loading';
  const acting = run.phase === 'acting';
  const confirming = run.phase === 'confirm';
  const running = thinking || loading || acting || confirming;
  const done = run.phase === 'done';
  const failed = run.phase === 'error';

  const title = loading
    ? 'Loading the model.'
    : thinking
      ? 'Looking at your screen.'
      : acting
        ? 'Gale is on it.'
        : confirming
          ? 'Gale needs your OK.'
          : done
            ? 'All done.'
            : failed
              ? 'Gale stopped.'
              : 'Stopped. Over to you.';

  const eyebrow = running
    ? `Live task · ${modelKind(model)}`
    : done
      ? 'Live task · complete'
      : failed
        ? 'Live task · stopped'
        : 'Live task · interrupted';

  const tone = thinking || loading || confirming ? 'iris' : done ? 'mint' : 'aqua';
  const progress =
    run.limit > 0 ? Math.min(100, Math.round((run.count / run.limit) * 100)) : 0;
  const visibleSteps = run.steps.slice(-4);
  const thinkingItem = thinking || loading || (confirming && run.steps.length === 0);

  return (
    <section className="panel view-panel run-panel" aria-label="Gale live task">
      <div className={`panel__glow ${done ? 'panel__glow--mint' : thinking || loading || confirming ? 'panel__glow--iris' : 'panel__glow--aqua'}`} aria-hidden="true" />
      <PanelHeader
        eyebrow={eyebrow}
        title={title}
        tone={tone}
        onClose={onClose}
        closeLabel="Close task panel"
        right={
          <span className={`head-pill ${done ? 'head-pill--live' : 'head-pill--demo'}`}>
            <i aria-hidden="true" />
            {modelName(model)}
          </span>
        }
      />

      <div className="demo-grid">
        <div className="demo-main">
          <ScreenPreview
            mode={capture.mode}
            stream={capture.stream}
            source={capture.source}
            error={capture.error}
            onRetry={onRetry}
            taskStatus={thinking || confirming ? 'thinking' : acting ? 'acting' : 'idle'}
          />
          <div className="prompt-strip">
            <span className="prompt-strip__icon">
              <Sparkles size={14} strokeWidth={2} aria-hidden="true" />
            </span>
            <div className="prompt-strip__copy">
              <span>You asked</span>
              <p>“{prompt}”</p>
            </div>
            {run.image && (
              <span
                className="prompt-strip__image"
                title="The screen image sent with the request. Gale sends one image, at most 1280 px wide."
              >
                Image {run.image.width} × {run.image.height} px · {run.image.kb} KB
              </span>
            )}
            {(acting || confirming) && (
              <span className="prompt-strip__count">
                Action {run.count} of {run.limit}
              </span>
            )}
            {thinking && <span className="prompt-strip__count">Step {run.count + 1}</span>}
            {done && <span className="prompt-strip__done">Complete</span>}
            {failed && <span className="prompt-strip__stopped">Stopped</span>}
          </div>
        </div>

        <aside className="activity" aria-label="Task activity">
          <div className="activity__head">
            <span>Live activity</span>
            <span className="activity__count">
              {run.count} of {run.limit} actions
            </span>
          </div>

          <ol className="timeline timeline--run">
            {thinkingItem && (
              <li className="timeline__item is-active">
                <span className="timeline__marker" aria-hidden="true">
                  <span className="mini-spinner mini-spinner--iris" />
                </span>
                <div className="timeline__copy">
                  <span className="timeline__kind">Think</span>
                  <strong>{loading ? run.text : 'Reading the screen'}</strong>
                  <p>
                    {loading
                      ? `Waiting for ${modelName(model)}. The first answer can take a few minutes while the model loads into memory. Gale retries once on a timeout.`
                      : `Sending it to ${modelName(model)} for the next action.`}
                  </p>
                </div>
              </li>
            )}

            {visibleSteps.map((step) => (
              <li key={`${step.index}-${step.text}`} className={`timeline__item is-${step.state === 'done' ? 'done' : 'active'}`}>
                <span className="timeline__marker" aria-hidden="true">
                  {step.state === 'done' ? (
                    <Check size={12} strokeWidth={3} />
                  ) : (
                    <span className="timeline__pulse" />
                  )}
                </span>
                <div className="timeline__copy">
                  <span className="timeline__kind">{step.state === 'done' ? 'Done' : 'Acting'}</span>
                  <strong>{step.text}</strong>
                  <p>Action {step.index} of {run.limit}</p>
                </div>
              </li>
            ))}

            {running && run.steps.length === 0 && !thinkingItem && (
              <li className="timeline__item is-pending">
                <span className="timeline__marker" aria-hidden="true">
                  <span className="timeline__number">01</span>
                </span>
                <div className="timeline__copy">
                  <span className="timeline__kind">Think</span>
                  <strong>Reading the screen</strong>
                  <p>Waiting for the first action.</p>
                </div>
              </li>
            )}

            {!running && run.steps.length === 0 && (
              <li className="timeline__item is-pending">
                <span className="timeline__marker" aria-hidden="true">
                  <span className="timeline__number">00</span>
                </span>
                <div className="timeline__copy">
                  <span className="timeline__kind">Note</span>
                  <strong>Nothing was done on your screen</strong>
                  <p>{run.finalMessage ?? 'The run ended before the first action.'}</p>
                </div>
              </li>
            )}
          </ol>

          {confirming && run.confirm && (
            <div className="confirm-card" role="alertdialog" aria-label="Gale needs your OK">
              <div className="confirm-card__head">
                <ShieldAlert size={15} strokeWidth={2.1} aria-hidden="true" />
                <strong>{run.confirm.title}</strong>
              </div>
              <p>{run.confirm.detail}</p>
              <p className="confirm-card__action">
                Next: <b>{run.confirm.actionText}</b>. Nothing has been done yet.
              </p>
              <div className="confirm-card__buttons">
                <button
                  type="button"
                  className="btn btn--interrupt btn--compact"
                  onClick={() => onConfirm(run.confirm!.id, false)}
                >
                  <Square size={11} fill="currentColor" strokeWidth={0} aria-hidden="true" />
                  Stop
                </button>
                <button
                  type="button"
                  className="btn btn--primary btn--compact"
                  onClick={() => onConfirm(run.confirm!.id, true)}
                >
                  Allow once
                </button>
              </div>
            </div>
          )}

          {!confirming && (
            <>
              <div className="activity__progress" aria-hidden="true">
                <span style={{ width: `${progress}%` }} />
              </div>
              <p className={`activity__note ${failed ? 'is-error' : ''}`}>
                {loading
                  ? `The first request to ${modelName(model)} can take a few minutes while it loads. Esc or Stop ends the run at once.`
                  : thinking
                    ? `Thinking with ${modelName(model)}. Esc or Stop ends the run at once.`
                    : acting
                      ? 'Gale is using your mouse and keyboard. Esc or Stop ends the run at once.'
                      : done
                        ? run.finalMessage ?? 'Done.'
                        : run.finalMessage ?? 'Stopped before anything else changed. Your turn.'}
              </p>
            </>
          )}
        </aside>
      </div>

      <div className="view-actions">
        <span className="view-actions__hint">
          {running
            ? 'Real actions on this PC. Esc or Stop ends the run at once. Password fields, payment screens and system dialogs always ask first.'
            : 'This panel stays open until you close it.'}
        </span>
        <div className="view-actions__buttons">
          {running ? (
            <>
              <button type="button" className="btn btn--glass btn--compact" onClick={onClose}>
                Hide
              </button>
              <button
                type="button"
                className="btn btn--interrupt btn--compact"
                onClick={onStop}
                title="Stop Gale at once (Esc)"
                aria-label="Stop Gale"
              >
                <Square size={11} fill="currentColor" strokeWidth={0} aria-hidden="true" />
                Stop
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn--glass btn--compact" onClick={onClose}>
                Close
              </button>
              <button type="button" className="btn btn--primary btn--compact" onClick={onRunAgain}>
                <RotateCcw size={14} strokeWidth={2.3} aria-hidden="true" />
                Run again
              </button>
            </>
          )}
        </div>
      </div>

      {failed && run.finalMessage && (
        <p className="run-panel__error" role="alert">
          <TriangleAlert size={13} strokeWidth={2.2} aria-hidden="true" />
          {run.finalMessage}
        </p>
      )}
    </section>
  );
}
