import type { RefObject } from 'react';
import { ArrowUp, Command, CornerDownLeft, MonitorUp, Play, Settings2, Square } from 'lucide-react';
import type { GaleState, PanelKind, PublicModelChoice } from '../types';
import { GaleMark } from './GaleMark';

type TopBarProps = {
  state: GaleState;
  panel: PanelKind;
  input: string;
  inputRef: RefObject<HTMLInputElement | null>;
  taskRunning: boolean;
  /** Plain words for the action in progress, for example "Clicking Send". */
  actionText: string | null;
  actCount: number;
  actTotal: number;
  model: PublicModelChoice;
  canShowTask: boolean;
  onShowTask: () => void;
  onInputChange: (value: string) => void;
  onSubmit: () => void;
  onDemo: () => void;
  onStop: () => void;
  onMic: () => void;
  onPreview: () => void;
  onSettings: () => void;
};

function placeholderFor(state: GaleState): string {
  if (state === 'listening') return 'Listening… speak, or type to steer';
  if (state === 'thinking' || state === 'loading' || state === 'acting') return 'Type to steer Gale…';
  return 'Ask Gale to do something…';
}

function modelTitle(model: PublicModelChoice): string {
  if (model.mode === 'local') return `Local model via Ollama: ${model.model}`;
  if (model.mode === 'cloud') return `Cloud model: ${model.model}`;
  return 'No model set. Demo mode only. Open Settings to connect one.';
}

function modelLabel(model: PublicModelChoice): string {
  if (model.mode === 'demo') return 'No model';
  return model.model;
}

function StateGlyph({ state }: { state: GaleState }) {
  if (state === 'listening') {
    return (
      <span className="state-glyph state-glyph--bars" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </span>
    );
  }
  if (state === 'thinking' || state === 'loading') {
    return <span className="state-glyph state-glyph--spinner" aria-hidden="true" />;
  }
  if (state === 'acting') {
    return (
      <span className="state-glyph state-glyph--spark" aria-hidden="true">
        <i />
      </span>
    );
  }
  return <span className="state-glyph state-glyph--dot" aria-hidden="true" />;
}

export function TopBar({
  state,
  panel,
  input,
  inputRef,
  taskRunning,
  actionText,
  actCount,
  actTotal,
  model,
  canShowTask,
  onShowTask,
  onInputChange,
  onSubmit,
  onDemo,
  onStop,
  onMic,
  onPreview,
  onSettings,
}: TopBarProps) {
  const placeholder = placeholderFor(state);
  const actingText =
    state === 'acting'
      ? actionText || 'Acting'
      : state === 'loading'
        ? actionText || 'Loading model'
        : state === 'thinking'
          ? 'Thinking'
          : state === 'listening'
            ? 'Listening'
            : 'Idle';
  const busy = state === 'acting' || state === 'thinking' || state === 'loading';

  return (
    <header className="bar" data-state={state}>
      <div className="bar__aura" aria-hidden="true" />
      <div className="bar__sheen" aria-hidden="true" />

      <div className="bar__brand">
        <GaleMark size={38} />
        <span className="bar__wordmark">Gale</span>
      </div>

      <span className="bar__divider" aria-hidden="true" />

      <button
        type="button"
        className={`state-chip state-chip--${state} ${busy ? 'has-action' : ''}`}
        disabled={!canShowTask}
        onClick={onShowTask}
        title={
          canShowTask
            ? `${busy ? `${actingText}. ` : ''}Open or close the task panel`
            : state === 'acting'
              ? `Acting: ${actingText}`
              : state === 'loading'
                ? `Loading the model: ${actingText}`
                : state === 'thinking'
                  ? 'Thinking'
                  : undefined
        }
      >
        <StateGlyph state={state} />
        <span className="state-chip__label" role="status" aria-live="polite">
          {actingText}
        </span>
        {busy && actTotal > 0 && (
          <span className="state-chip__meta" aria-label={`Action ${actCount} of ${actTotal}`}>
            {actCount}/{actTotal}
          </span>
        )}
      </button>

      <form
        className={`bar__ask ${state === 'listening' ? 'is-listening' : ''}`}
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        {state === 'listening' ? (
          <span className="ask-wave" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
        ) : (
          <Command className="bar__ask-icon" size={15} strokeWidth={2} aria-hidden="true" />
        )}
        <input
          ref={inputRef}
          className="bar__input"
          type="text"
          value={input}
          onChange={(event) => onInputChange(event.target.value)}
          placeholder={placeholder}
          aria-label="Ask Gale or steer it mid-task"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
        />
        {input.trim().length > 0 ? (
          <button type="submit" className="bar__send" aria-label="Send to Gale" title="Send">
            <ArrowUp size={15} strokeWidth={2.6} />
          </button>
        ) : (
          <kbd className="bar__kbd" aria-hidden="true">
            <CornerDownLeft size={12} strokeWidth={2.2} />
          </kbd>
        )}
      </form>

      <div className="bar__actions">
        <span className={`bar__model bar__model--${model.mode}`} title={modelTitle(model)} aria-label={modelTitle(model)}>
          <i aria-hidden="true" />
          <span className="bar__model-name">{modelLabel(model)}</span>
        </span>

        <button
          type="button"
          className="bar__demo"
          onClick={onDemo}
          title="Play the scripted demo task"
          aria-label="Play the demo task"
        >
          <Play size={13} fill="currentColor" strokeWidth={0} aria-hidden="true" />
          <span>Demo</span>
        </button>

        {taskRunning ? (
          <button
            type="button"
            className="bar__icon bar__stop"
            onClick={onStop}
            title="Stop Gale at once (Esc)"
            aria-label="Stop Gale"
          >
            <Square size={13} fill="currentColor" strokeWidth={0} aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            className={`bar__icon bar__mic ${state === 'listening' ? 'is-listening' : ''}`}
            onClick={onMic}
            title={state === 'listening' ? 'Stop listening' : 'Speak to Gale'}
            aria-label={state === 'listening' ? 'Stop listening' : 'Start listening'}
            aria-pressed={state === 'listening'}
          >
            {state === 'listening' ? (
              <Square size={12} fill="currentColor" strokeWidth={0} aria-hidden="true" />
            ) : (
              <MicGlyph />
            )}
          </button>
        )}

        <button
          type="button"
          className={`bar__icon ${panel === 'preview' ? 'is-active' : ''}`}
          onClick={onPreview}
          title={panel === 'preview' ? 'Close live view' : 'Open live view'}
          aria-label={panel === 'preview' ? 'Close live view' : 'Open live view'}
          aria-pressed={panel === 'preview'}
        >
          <MonitorUp size={18} strokeWidth={1.9} aria-hidden="true" />
        </button>

        <button
          type="button"
          className={`bar__icon ${panel === 'settings' ? 'is-active' : ''}`}
          onClick={onSettings}
          title="Gale settings"
          aria-label="Open Gale settings"
          aria-pressed={panel === 'settings'}
        >
          <Settings2 size={18} strokeWidth={1.9} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}

function MicGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
      <rect x="8.6" y="3.4" width="6.8" height="11.2" rx="3.4" stroke="currentColor" strokeWidth="1.9" />
      <path
        d="M5.4 11.4a6.6 6.6 0 0 0 13.2 0M12 18v2.6M8.8 20.6h6.4"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}
