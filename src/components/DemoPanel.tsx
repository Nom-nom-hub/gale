import { Check, RotateCcw, Sparkles, Square } from 'lucide-react';
import type { ScreenCapture } from '../hooks/useScreenCapture';
import { SCRIPT_STEPS } from '../lib/script';
import type { TaskSnapshot } from '../hooks/useTaskRunner';
import { PanelHeader } from './PanelHeader';
import { ScreenPreview } from './ScreenPreview';

type DemoPanelProps = {
  task: TaskSnapshot;
  capture: ScreenCapture;
  onRetry: () => void;
  onInterrupt: () => void;
  onRunAgain: () => void;
  onClose: () => void;
};

export function DemoPanel({
  task,
  capture,
  onRetry,
  onInterrupt,
  onRunAgain,
  onClose,
}: DemoPanelProps) {
  const running = task.status === 'thinking' || task.status === 'acting';
  const done = task.status === 'done';
  const activeStep = running && task.stepIndex >= 0 ? SCRIPT_STEPS[task.stepIndex] : null;

  const title = running
    ? activeStep?.phase === 'think'
      ? 'Reading your screen.'
      : 'Gale is on it.'
    : done
      ? 'Ready for your review.'
      : 'Stopped. Over to you.';

  const eyebrow = running
    ? 'Demo task · live activity'
    : done
      ? 'Demo task · complete'
      : 'Demo task · interrupted';

  const tone = running && activeStep?.phase === 'think' ? 'iris' : done ? 'mint' : 'aqua';

  const completedCount = done
    ? SCRIPT_STEPS.length
    : running
      ? Math.max(0, task.stepIndex)
      : 0;
  const progress = Math.round((completedCount / SCRIPT_STEPS.length) * 100);
  const activeActNumber =
    running && activeStep?.phase === 'act'
      ? SCRIPT_STEPS.slice(0, task.stepIndex + 1).filter((step) => step.phase === 'act').length
      : 0;
  const totalActSteps = SCRIPT_STEPS.filter((step) => step.phase === 'act').length;

  return (
    <section className="panel view-panel demo-panel" aria-label="Gale demo task">
      <div className="panel__glow panel__glow--mint" aria-hidden="true" />
      <PanelHeader
        eyebrow={eyebrow}
        title={title}
        tone={tone}
        onClose={onClose}
        closeLabel="Close demo panel"
        right={
          <span className="head-pill head-pill--mock">
            <Sparkles size={12} strokeWidth={2.2} aria-hidden="true" />
            Mock mode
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
            step={activeStep}
            taskStatus={task.status}
          />
          <div className="prompt-strip">
            <span className="prompt-strip__icon">
              <Sparkles size={14} strokeWidth={2} aria-hidden="true" />
            </span>
            <div className="prompt-strip__copy">
              <span>You asked</span>
              <p>“{task.prompt}”</p>
            </div>
            {running && activeStep?.phase === 'act' && (
              <span className="prompt-strip__count">
                Action {activeActNumber} of {totalActSteps}
              </span>
            )}
            {done && <span className="prompt-strip__done">Complete</span>}
          </div>
        </div>

        <aside className="activity" aria-label="Task activity">
          <div className="activity__head">
            <span>Live activity</span>
            <span className="activity__count">
              {completedCount} of {SCRIPT_STEPS.length} steps
            </span>
          </div>

          <ol className="timeline">
            {SCRIPT_STEPS.map((step, index) => {
              const stepState = done
                ? 'done'
                : running && task.stepIndex > index
                  ? 'done'
                  : running && task.stepIndex === index
                    ? 'active'
                    : 'pending';

              return (
                <li key={step.id} className={`timeline__item is-${stepState}`}>
                  <span className="timeline__marker" aria-hidden="true">
                    {stepState === 'done' ? (
                      <Check size={12} strokeWidth={3} />
                    ) : stepState === 'active' && step.phase === 'think' ? (
                      <span className="mini-spinner mini-spinner--iris" />
                    ) : stepState === 'active' ? (
                      <span className="timeline__pulse" />
                    ) : (
                      <span className="timeline__number">{String(index + 1).padStart(2, '0')}</span>
                    )}
                  </span>
                  <div className="timeline__copy">
                    <span className="timeline__kind">
                      {step.phase === 'think' ? 'Think' : 'Act'}
                    </span>
                    <strong>{step.title}</strong>
                    <p>{step.detail}</p>
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="activity__progress" aria-hidden="true">
            <span style={{ width: `${progress}%` }} />
          </div>
          <p className="activity__note">
            {running
              ? 'Type in the bar or press the mic to cut in at any time.'
              : done
                ? 'Draft created in Notes. Nothing was sent.'
                : 'Stopped before anything changed. Your turn.'}
          </p>
        </aside>
      </div>

      <div className="view-actions">
        <span className="view-actions__hint">
          {running
            ? 'Nothing on your desktop is being touched. Esc or Stop ends it at once.'
            : 'That was the mock task. No apps were opened or changed. This panel stays open until you close it.'}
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
                onClick={onInterrupt}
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
    </section>
  );
}
