import type { ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Check,
  Eye,
  LockKeyhole,
  Mic,
  MonitorUp,
  MousePointer2,
  Play,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { ScreenCapture } from '../hooks/useScreenCapture';
import type { PermissionState } from '../types';
import { GaleMark } from './GaleMark';
import { SampleDesktop } from './SampleDesktop';
import { ScreenPreview } from './ScreenPreview';

export const ONBOARDING_STEP_COUNT = 4;

type OnboardingProps = {
  step: number;
  onStep: (step: number) => void;
  onFinish: (action?: 'demo') => void;
  screenPermission: PermissionState;
  screenBusy: boolean;
  screenError: string | null;
  onAllowScreen: () => void;
  micPermission: PermissionState;
  micBusy: boolean;
  micError: string | null;
  onAllowMic: () => void;
  capture: ScreenCapture;
};

function PermissionCard({
  icon,
  title,
  detail,
  granted,
  busy,
}: {
  icon: ReactNode;
  title: string;
  detail: string;
  granted: boolean;
  busy: boolean;
}) {
  return (
    <div className={`permission-card ${granted ? 'is-granted' : ''} ${busy ? 'is-busy' : ''}`}>
      <span className="permission-card__icon">{icon}</span>
      <div className="permission-card__copy">
        <strong>{title}</strong>
        <span>{detail}</span>
      </div>
      <span className={`permission-pill ${granted ? 'is-granted' : ''}`}>
        {granted ? <Check size={11} strokeWidth={2.8} aria-hidden="true" /> : <i aria-hidden="true" />}
        {busy ? 'Waiting' : granted ? 'Allowed' : 'Not yet'}
      </span>
    </div>
  );
}

function IntroVisual() {
  return (
    <div className="intro-visual" aria-hidden="true">
      <div className="intro-visual__glow" />
      <svg className="intro-visual__gust" viewBox="0 0 480 420" fill="none">
        <defs>
          <linearGradient id="intro-gust" x1="20" y1="360" x2="460" y2="200" gradientUnits="userSpaceOnUse">
            <stop stopColor="#C7FF6B" stopOpacity="0.7" />
            <stop offset="0.55" stopColor="#72EFD6" stopOpacity="0.45" />
            <stop offset="1" stopColor="#B6A1FF" stopOpacity="0.15" />
          </linearGradient>
        </defs>
        <path d="M8 338 C 104 268, 170 340, 258 272 S 408 184, 482 214" stroke="url(#intro-gust)" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M34 380 C 134 326, 214 380, 306 318 S 436 264, 486 278" stroke="url(#intro-gust)" strokeOpacity="0.5" strokeWidth="1.2" strokeLinecap="round" />
      </svg>

      <div className="intro-screen">
        <div className="intro-screen__frame">
          <SampleDesktop />
        </div>
      </div>

      <div className="intro-chip intro-chip--see">
        <span className="intro-chip__icon">
          <Eye size={13} strokeWidth={2.1} />
        </span>
        Gale sees your screen
      </div>

      <div className="intro-mini-bar">
        <GaleMark size={22} />
        <span className="intro-mini-bar__state">
          <i />
          Acting
        </span>
        <span className="intro-mini-bar__wave" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </div>

      <div className="intro-chip intro-chip--done">
        <span className="intro-chip__check">
          <Check size={11} strokeWidth={3} />
        </span>
        <span>
          <small>Drafted in Notes</small>
          <strong>Ready for your review</strong>
        </span>
      </div>
    </div>
  );
}

function VoiceVisual({ micAllowed }: { micAllowed: boolean }) {
  return (
    <div className="voice-visual" aria-hidden="true">
      <div className="voice-visual__halo" />
      <span className="voice-visual__ring voice-visual__ring--a" />
      <span className="voice-visual__ring voice-visual__ring--b" />
      <span className="voice-visual__ring voice-visual__ring--c" />
      <div className="voice-visual__core">
        <GaleMark size={96} />
      </div>

      <div className={`voice-chip voice-chip--cue ${micAllowed ? 'is-live' : ''}`}>
        <Mic size={12} strokeWidth={2.2} />
        {micAllowed ? 'Microphone ready' : 'On your cue'}
      </div>
      <div className="voice-chip voice-chip--quiet">
        <ShieldCheck size={12} strokeWidth={2.2} />
        Never in the background
      </div>

      <div className="voice-dock">
        <span className="ask-wave ask-wave--large">
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
        <span>{micAllowed ? 'Listening' : 'Tap the mic to speak'}</span>
      </div>
    </div>
  );
}

function ReadyVisual() {
  return (
    <div className="ready-visual" aria-hidden="true">
      <div className="ready-visual__halo" />
      <span className="ready-visual__orbit ready-visual__orbit--a" />
      <span className="ready-visual__orbit ready-visual__orbit--b" />
      <div className="ready-visual__orb">
        <GaleMark size={84} />
      </div>
      <div className="ready-visual__states">
        <span className="ready-pill ready-pill--idle">
          <i />
          Idle
        </span>
        <span className="ready-pill ready-pill--listening">
          <i />
          Listening
        </span>
        <span className="ready-pill ready-pill--thinking">
          <i />
          Thinking
        </span>
        <span className="ready-pill ready-pill--acting">
          <i />
          Acting
        </span>
      </div>
      <p className="ready-visual__caption">One calm bar. Four clear states.</p>
    </div>
  );
}

export function Onboarding({
  step,
  onStep,
  onFinish,
  screenPermission,
  screenBusy,
  screenError,
  onAllowScreen,
  micPermission,
  micBusy,
  micError,
  onAllowMic,
  capture,
}: OnboardingProps) {
  const screenAllowed = screenPermission === 'granted';
  const micAllowed = micPermission === 'granted';

  let primaryLabel = 'Set up Gale';
  let primaryBusy = false;
  let primaryAction = () => onStep(1);

  if (step === 1) {
    primaryLabel = screenAllowed ? 'Continue' : 'Allow screen access';
    primaryBusy = screenBusy;
    primaryAction = screenAllowed ? () => onStep(2) : onAllowScreen;
  } else if (step === 2) {
    primaryLabel = micAllowed ? 'Continue' : 'Allow microphone';
    primaryBusy = micBusy;
    primaryAction = micAllowed ? () => onStep(3) : onAllowMic;
  } else if (step === 3) {
    primaryLabel = 'Open Gale';
    primaryAction = () => onFinish();
  }

  return (
    <section className="panel onboard" aria-label="Gale setup">
      <div className="onboard__glow" aria-hidden="true" />

      <div className="onboard__top">
        <span className="onboard__setup">
          <GaleMark size={18} orb={false} />
          <span>Gale setup</span>
        </span>
        <div className="onboard__progress">
          <div className="onboard__pips" aria-hidden="true">
            {Array.from({ length: ONBOARDING_STEP_COUNT }, (_, index) => (
              <span
                key={index}
                className={`onboard__pip ${index < step ? 'is-done' : ''} ${
                  index === step ? 'is-current' : ''
                }`}
              />
            ))}
          </div>
          <span className="onboard__count">
            0{step + 1} <i>/ 04</i>
          </span>
        </div>
      </div>

      <div className="onboard__content" key={step}>
        <div className="onboard__copy">
          {step === 0 && (
            <>
              <p className="eyebrow eyebrow--mint">
                <span className="eyebrow__dot" />
                Welcome to Gale
              </p>
              <h1 className="onboard__title">
                A second pair of hands for your <span className="text-gradient">whole screen.</span>
              </h1>
              <p className="onboard__lede">
                Type or talk. Gale sees what you see, then points, clicks, types and draws across
                your apps — while you stay in charge.
              </p>
              <ul className="feature-list">
                <li>
                  <span className="feature-list__icon feature-list__icon--mint">
                    <Eye size={15} strokeWidth={2} />
                  </span>
                  <div>
                    <strong>Sees your screen</strong>
                    <small>Live context from your main display.</small>
                  </div>
                </li>
                <li>
                  <span className="feature-list__icon feature-list__icon--aqua">
                    <AudioLines size={15} strokeWidth={2} />
                  </span>
                  <div>
                    <strong>Follows your voice</strong>
                    <small>Speaks up only when you ask.</small>
                  </div>
                </li>
                <li>
                  <span className="feature-list__icon feature-list__icon--iris">
                    <MousePointer2 size={15} strokeWidth={2} />
                  </span>
                  <div>
                    <strong>Acts with you</strong>
                    <small>Interrupt or steer it mid-task.</small>
                  </div>
                </li>
              </ul>
            </>
          )}

          {step === 1 && (
            <>
              <p className="eyebrow eyebrow--mint">
                <span className="eyebrow__dot" />
                Screen access
              </p>
              <h1 className="onboard__title">
                Let Gale see <span className="text-gradient">what you see.</span>
              </h1>
              <p className="onboard__lede">
                Gale previews your main display on this device so it can follow the context on
                screen.
              </p>
              <p className="onboard__body">
                Gale can click, type, scroll and press keys when you ask. Esc or Stop ends any run at
                once, and password fields, payment screens and system dialogs always ask first.
              </p>
              <PermissionCard
                icon={<MonitorUp size={18} strokeWidth={2} />}
                title="Screen recording"
                detail={
                  screenBusy
                    ? 'Waiting for your system to answer…'
                    : screenAllowed
                      ? 'Allowed. Gale is ready to show your main display.'
                      : 'Needed for the live preview and screen context.'
                }
                granted={screenAllowed}
                busy={screenBusy}
              />
              {(screenError || capture.error) && (
                <p className="onboard__error" role="alert">
                  {screenError ?? capture.error}
                </p>
              )}
              <p className="onboard__note">
                <ShieldCheck size={14} strokeWidth={2} />
                Screen frames stay on this device. They are only shared with the model you connect.
              </p>
            </>
          )}

          {step === 2 && (
            <>
              <p className="eyebrow eyebrow--aqua">
                <span className="eyebrow__dot" />
                Voice
              </p>
              <h1 className="onboard__title">
                Talk. Gale listens <span className="text-gradient text-gradient--aqua">on your cue.</span>
              </h1>
              <p className="onboard__lede">
                Your voice lets you give quick instructions and cut in while Gale is working.
              </p>
              <p className="onboard__body">
                Gale never listens in the background. The microphone is only open while you see
                Listening.
              </p>
              <PermissionCard
                icon={<Mic size={18} strokeWidth={2} />}
                title="Microphone"
                detail={
                  micBusy
                    ? 'Waiting for your system to answer…'
                    : micAllowed
                      ? 'Allowed. Say “Hey Gale” when Listening is on.'
                      : 'Needed for voice commands and mid-task steering.'
                }
                granted={micAllowed}
                busy={micBusy}
              />
              {micError && (
                <p className="onboard__error" role="alert">
                  {micError}
                </p>
              )}
              <p className="onboard__note">
                <ShieldCheck size={14} strokeWidth={2} />
                Prefer to type? Every voice action also works from the bar.
              </p>
            </>
          )}

          {step === 3 && (
            <>
              <p className="eyebrow eyebrow--iris">
                <span className="eyebrow__dot" />
                You&apos;re all set
              </p>
              <h1 className="onboard__title">
                Your Gale is <span className="text-gradient">ready.</span>
              </h1>
              <p className="onboard__lede">
                Gale lives at the top of your screen. Run the short demo to see it think, point and
                act — no model needed.
              </p>
              <div className="model-card">
                <div className="model-card__head">
                  <span className="model-card__icon">
                    <Sparkles size={17} strokeWidth={2} />
                  </span>
                  <span className="model-card__badge">In Settings</span>
                </div>
                <strong>Bring your own model</strong>
                <p>
                  Pick a model from local Ollama, or add any cloud endpoint with a standard chat API.
                  Gale does not bundle a model.
                </p>
              </div>
              <p className="onboard__note">
                <LockKeyhole size={14} strokeWidth={2} />
                Nothing leaves your device until you connect a model in Settings. Without one, Gale
                plays the scripted demo task.
              </p>
            </>
          )}
        </div>

        <div className="onboard__stage">
          {step === 0 && <IntroVisual />}
          {step === 1 && (
            <div className="screen-visual">
              <div className="screen-visual__head">
                <span className="screen-visual__label">What Gale sees</span>
                <span className="screen-visual__device">
                  <i aria-hidden="true" />
                  Main display
                </span>
              </div>
              <ScreenPreview
                mode={screenAllowed ? capture.mode : screenBusy ? 'requesting' : 'idle'}
                stream={capture.stream}
                source={capture.source}
                error={capture.error}
                onRetry={onAllowScreen}
              />
              <div className="screen-visual__foot">
                <span>
                  <LockKeyhole size={12} strokeWidth={2} />
                  Local capture
                </span>
                <span>
                  <MonitorUp size={12} strokeWidth={2} />
                  Preview only
                </span>
              </div>
            </div>
          )}
          {step === 2 && <VoiceVisual micAllowed={micAllowed} />}
          {step === 3 && <ReadyVisual />}
        </div>
      </div>

      <div className="onboard__actions">
        <div className="onboard__actions-main">
          <button
            type="button"
            className="btn btn--primary"
            onClick={primaryAction}
            disabled={primaryBusy}
          >
            {primaryBusy && <span className="btn-spinner" aria-hidden="true" />}
            {primaryBusy ? 'Waiting for permission…' : primaryLabel}
            {!primaryBusy && <ArrowRight size={16} strokeWidth={2.3} aria-hidden="true" />}
          </button>
          {step === 3 && (
            <button type="button" className="btn btn--glass" onClick={() => onFinish('demo')}>
              <Play size={13} fill="currentColor" strokeWidth={0} aria-hidden="true" />
              Play the demo
            </button>
          )}
        </div>

        <div className="onboard__actions-side">
          {step > 0 && (
            <button
              type="button"
              className="btn btn--quiet"
              onClick={() => onStep(step - 1)}
              disabled={primaryBusy}
            >
              <ArrowLeft size={14} strokeWidth={2.2} aria-hidden="true" />
              Back
            </button>
          )}
          {step === 0 && (
            <button type="button" className="btn btn--quiet" onClick={() => onFinish()}>
              Skip setup
            </button>
          )}
          {step === 1 && !screenAllowed && !screenBusy && (
            <button type="button" className="btn btn--quiet" onClick={() => onStep(2)}>
              Not now
            </button>
          )}
          {step === 2 && !micAllowed && !micBusy && (
            <button type="button" className="btn btn--quiet" onClick={() => onStep(3)}>
              Not now
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
