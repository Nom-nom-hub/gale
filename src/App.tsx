import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DemoPanel } from './components/DemoPanel';
import { DesktopBackdrop } from './components/DesktopBackdrop';
import { Onboarding } from './components/Onboarding';
import { PreviewPanel } from './components/PreviewPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { TopBar } from './components/TopBar';
import { useScreenCapture } from './hooks/useScreenCapture';
import { useTaskRunner } from './hooks/useTaskRunner';
import { bridge, isDesktop } from './lib/bridge';
import { DEMO_PROMPT, SCRIPT_STEPS } from './lib/script';
import type { AppInfo, GaleState, PanelKind, PermissionState } from './types';

const TOTAL_ACT_STEPS = SCRIPT_STEPS.filter((step) => step.phase === 'act').length;

function permissionMessage(kind: 'screen' | 'microphone', state: PermissionState): string | null {
  if (state === 'denied' || state === 'restricted') {
    return kind === 'screen'
      ? 'Screen access is blocked. Open your system settings, allow Gale, then come back and try again.'
      : 'Microphone access is blocked. Allow it in your system settings, or keep typing instead.';
  }
  if (state === 'not-determined') {
    return kind === 'screen'
      ? 'Screen access is not granted yet. Allow it in the system prompt, then try again.'
      : 'Microphone access is not granted yet. Allow it in the system prompt, then try again.';
  }
  return null;
}

export default function App() {
  const [panel, setPanel] = useState<PanelKind>(bridge.initialConfig.onboarded ? null : 'onboarding');
  const [onboardStep, setOnboardStep] = useState(0);
  const [listening, setListening] = useState(false);
  const [input, setInput] = useState('');

  const [screenPermission, setScreenPermission] = useState<PermissionState>('not-determined');
  const [micPermission, setMicPermission] = useState<PermissionState>('not-determined');
  const [screenBusy, setScreenBusy] = useState(false);
  const [micBusy, setMicBusy] = useState(false);
  const [screenError, setScreenError] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);

  const [appInfo, setAppInfo] = useState<AppInfo>({
    version: '0.1.0',
    platform: isDesktop ? 'desktop' : 'web',
    isPackaged: false,
  });

  const { task, run: runTask, stop: stopTask } = useTaskRunner();
  const capture = useScreenCapture();

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const taskRunning = task.status === 'thinking' || task.status === 'acting';
  const galeState: GaleState = listening
    ? 'listening'
    : task.status === 'thinking'
      ? 'thinking'
      : task.status === 'acting'
        ? 'acting'
        : 'idle';

  const captureWanted =
    panel === 'preview' ||
    panel === 'demo' ||
    (panel === 'onboarding' && onboardStep === 1 && screenPermission === 'granted');

  // Read app details and existing OS permissions once on start.
  useEffect(() => {
    let cancelled = false;

    void bridge
      .getAppInfo()
      .then((info) => {
        if (!cancelled) setAppInfo(info);
      })
      .catch(() => undefined);

    void bridge
      .getPermission('screen')
      .then((status) => {
        if (!cancelled) setScreenPermission(status);
      })
      .catch(() => undefined);

    void bridge
      .getPermission('microphone')
      .then((status) => {
        if (!cancelled) setMicPermission(status);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, []);

  // Let the transparent Electron window hug the rendered content exactly.
  useLayoutEffect(() => {
    const element = rootRef.current;
    if (!element) return;

    const reportHeight = () => {
      const height = Math.ceil(element.getBoundingClientRect().height);
      if (height > 0) bridge.setWindowHeight(height);
    };

    reportHeight();
    const observer = new ResizeObserver(reportHeight);
    observer.observe(element);
    window.addEventListener('resize', reportHeight);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', reportHeight);
    };
  }, []);

  // Start capture only when a live surface is on screen. During setup, the user
  // must allow screen access first so the OS prompt never appears unasked.
  useEffect(() => {
    if (captureWanted) {
      void capture.start();
    } else {
      capture.stop();
    }
  }, [captureWanted, capture.start, capture.stop]);

  const markOnboarded = useCallback(() => {
    void bridge.setConfig({ onboarded: true }).catch(() => undefined);
  }, []);

  const handleAllowScreen = useCallback(async () => {
    setScreenBusy(true);
    setScreenError(null);
    try {
      const status = await bridge.requestScreenAccess();
      setScreenPermission(status);
      const message = permissionMessage('screen', status);
      if (message) {
        setScreenError(message);
        return;
      }
      // Restart so a retry after an error or a previously skipped step gets a fresh capture.
      capture.stop();
      void capture.start();
    } catch {
      setScreenError('Gale could not ask for screen access. Try again.');
    } finally {
      setScreenBusy(false);
    }
  }, [capture]);

  const handleAllowMic = useCallback(async () => {
    setMicBusy(true);
    setMicError(null);
    try {
      const status = await bridge.requestMicAccess();
      if (status !== 'granted') {
        setMicPermission(status);
        setMicError(permissionMessage('microphone', status));
        return;
      }

      // On a real desktop, probing the device triggers the OS prompt on Windows
      // and confirms that a microphone exists. No audio is stored or sent.
      if (isDesktop) {
        try {
          const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
          probe.getTracks().forEach((track) => track.stop());
        } catch (probeError) {
          setMicPermission('denied');
          setMicError(
            probeError instanceof DOMException && probeError.name === 'NotFoundError'
              ? 'No microphone was found. You can keep typing instead.'
              : 'Microphone access was not allowed. Allow it in your system settings, or keep typing instead.',
          );
          return;
        }
      }

      setMicPermission('granted');
    } catch {
      setMicPermission('denied');
      setMicError('Gale could not ask for the microphone. Try again.');
    } finally {
      setMicBusy(false);
    }
  }, []);

  const focusInput = useCallback(() => {
    window.setTimeout(() => inputRef.current?.focus(), 30);
  }, []);

  const handleFinishOnboarding = useCallback(
    (action?: 'demo') => {
      markOnboarded();
      if (action === 'demo') {
        setListening(false);
        runTask(DEMO_PROMPT);
        setPanel('demo');
      } else {
        setPanel(null);
      }
    },
    [markOnboarded, runTask],
  );

  const handleDemo = useCallback(() => {
    if (panel === 'onboarding') markOnboarded();
    setListening(false);
    runTask(DEMO_PROMPT);
    setPanel('demo');
  }, [markOnboarded, panel, runTask]);

  const handlePreview = useCallback(() => {
    if (panel === 'preview') {
      setPanel(null);
      return;
    }
    if (panel === 'onboarding') markOnboarded();
    setPanel('preview');
  }, [markOnboarded, panel]);

  const handleSettings = useCallback(() => {
    if (panel === 'settings') {
      setPanel(null);
      return;
    }
    if (panel === 'onboarding') markOnboarded();
    setPanel('settings');
  }, [markOnboarded, panel]);

  const handleMic = useCallback(() => {
    if (galeState === 'listening') {
      setListening(false);
      focusInput();
      return;
    }

    if (panel === 'onboarding') {
      markOnboarded();
      setPanel(null);
    }

    if (taskRunning) stopTask();
    if (panel === 'demo') setPanel(null);

    setListening(true);
    focusInput();
  }, [focusInput, galeState, markOnboarded, panel, stopTask, taskRunning]);

  const handleInputChange = useCallback(
    (value: string) => {
      setInput(value);
      if (listening) setListening(false);
    },
    [listening],
  );

  const handleSubmit = useCallback(() => {
    const prompt = input.trim();
    if (!prompt) return;

    if (panel === 'onboarding') markOnboarded();
    setInput('');
    setListening(false);
    runTask(prompt);
    setPanel('demo');
  }, [input, markOnboarded, panel, runTask]);

  const handleInterrupt = useCallback(() => {
    stopTask();
    setListening(true);
    setPanel(null);
    focusInput();
  }, [focusInput, stopTask]);

  const handleRunAgain = useCallback(() => {
    setListening(false);
    runTask(task.prompt || DEMO_PROMPT);
  }, [runTask, task.prompt]);

  const handleClosePanel = useCallback(() => {
    setPanel(null);
  }, []);

  const handleRetryCapture = useCallback(() => {
    setScreenError(null);
    capture.stop();
    void capture.start();
  }, [capture]);

  const handleReplayOnboarding = useCallback(() => {
    setOnboardStep(0);
    setScreenError(null);
    setMicError(null);
    setPanel('onboarding');
  }, []);

  // Escape steps back: stop listening, close a panel, or go back one setup step.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;

      if (galeState === 'listening') {
        setListening(false);
        return;
      }
      if (panel && panel !== 'onboarding') {
        setPanel(null);
        return;
      }
      if (panel === 'onboarding' && onboardStep > 0) {
        setOnboardStep((current) => Math.max(0, current - 1));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [galeState, onboardStep, panel]);

  const activeActStep = task.status === 'acting' && task.stepIndex >= 1 ? task.stepIndex : 0;

  return (
    <>
      {!isDesktop && <DesktopBackdrop />}

      <div className={`app-frame ${isDesktop ? 'is-desktop' : 'is-preview'}`} ref={rootRef}>
        <div className="app-stack">
          <TopBar
            state={galeState}
            panel={panel}
            input={input}
            inputRef={inputRef}
            taskRunning={taskRunning}
            actStep={activeActStep}
            totalActSteps={TOTAL_ACT_STEPS}
            onInputChange={handleInputChange}
            onSubmit={handleSubmit}
            onDemo={handleDemo}
            onMic={handleMic}
            onPreview={handlePreview}
            onSettings={handleSettings}
          />

          {panel === 'onboarding' && (
            <Onboarding
              step={onboardStep}
              onStep={setOnboardStep}
              onFinish={handleFinishOnboarding}
              screenPermission={screenPermission}
              screenBusy={screenBusy}
              screenError={screenError}
              onAllowScreen={() => void handleAllowScreen()}
              micPermission={micPermission}
              micBusy={micBusy}
              micError={micError}
              onAllowMic={() => void handleAllowMic()}
              capture={capture}
            />
          )}

          {panel === 'preview' && (
            <PreviewPanel
              capture={capture}
              onRetry={handleRetryCapture}
              onDemo={handleDemo}
              onClose={handleClosePanel}
            />
          )}

          {panel === 'demo' && (
            <DemoPanel
              task={task}
              capture={capture}
              onRetry={handleRetryCapture}
              onInterrupt={handleInterrupt}
              onRunAgain={handleRunAgain}
              onClose={handleClosePanel}
            />
          )}

          {panel === 'settings' && (
            <SettingsPanel
              appInfo={appInfo}
              isDesktop={isDesktop}
              onReplayOnboarding={handleReplayOnboarding}
              onClose={handleClosePanel}
              onQuit={() => bridge.closeWindow()}
            />
          )}
        </div>
      </div>
    </>
  );
}
