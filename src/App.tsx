import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DemoPanel } from './components/DemoPanel';
import { DesktopBackdrop } from './components/DesktopBackdrop';
import { Onboarding } from './components/Onboarding';
import { PreviewPanel } from './components/PreviewPanel';
import { RunPanel } from './components/RunPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { TopBar } from './components/TopBar';
import { useAgentRun } from './hooks/useAgentRun';
import { useScreenCapture } from './hooks/useScreenCapture';
import { useTaskRunner } from './hooks/useTaskRunner';
import { bridge, isDesktop } from './lib/bridge';
import { DEMO_PROMPT, SCRIPT_STEPS } from './lib/script';
import type {
  AppInfo,
  CaptureKind,
  CheckResult,
  GaleConfig,
  GaleState,
  LocalModelsResult,
  ModelPatch,
  PanelKind,
  PermissionState,
} from './types';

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
  const [config, setConfig] = useState<GaleConfig>(bridge.initialConfig);
  const [runPrompt, setRunPrompt] = useState('');

  const [screenPermission, setScreenPermission] = useState<PermissionState>('not-determined');
  const [micPermission, setMicPermission] = useState<PermissionState>('not-determined');
  const [screenBusy, setScreenBusy] = useState(false);
  const [micBusy, setMicBusy] = useState(false);
  const [screenError, setScreenError] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);

  const [appInfo, setAppInfo] = useState<AppInfo>({
    version: '0.2.1',
    platform: isDesktop ? 'desktop' : 'web',
    isPackaged: false,
  });

  const { task, run: runTask, stop: stopTask } = useTaskRunner();
  const agent = useAgentRun();
  const capture = useScreenCapture();

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const demoActive = task.status === 'thinking' || task.status === 'acting';
  const runActive = agent.active;
  const taskRunning = demoActive || runActive;
  const galeState: GaleState = listening
    ? 'listening'
    : task.status === 'thinking' || (runActive && agent.run.phase === 'thinking')
      ? 'thinking'
      : runActive && agent.run.phase === 'loading'
        ? 'loading'
        : task.status === 'acting' || (runActive && (agent.run.phase === 'acting' || agent.run.phase === 'confirm'))
          ? 'acting'
          : 'idle';

  const captureWanted =
    panel === 'preview' ||
    panel === 'demo' ||
    panel === 'run' ||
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
      .getConfig()
      .then((next) => {
        if (!cancelled) setConfig(next);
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
      // Ignore collapsed measurements so the window never snaps shut by mistake.
      if (height >= 80) bridge.setWindowHeight(height);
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
    void bridge
      .setConfig({ onboarded: true })
      .then((next) => setConfig(next))
      .catch(() => undefined);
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

  const saveModel = useCallback(async (patch: ModelPatch): Promise<GaleConfig> => {
    const next = await bridge.setConfig({ model: patch });
    setConfig(next);
    return next;
  }, []);

  const discoverLocal = useCallback(
    (baseUrl?: string): Promise<LocalModelsResult> => bridge.discoverLocalModels(baseUrl ? { baseUrl } : undefined),
    [],
  );

  const checkCloud = useCallback(
    (options: { baseUrl?: string; apiKey?: string }): Promise<CheckResult> => bridge.checkCloud(options),
    [],
  );

  const saveTimeout = useCallback(async (seconds: number): Promise<GaleConfig> => {
    const next = await bridge.setConfig({ requestTimeoutSec: seconds });
    setConfig(next);
    return next;
  }, []);

  /** Stops any running task and keeps the panel open, so the user sees where it stopped. */
  const stopAll = useCallback(() => {
    if (demoActive) stopTask();
    if (runActive) agent.stop();
  }, [agent, demoActive, runActive, stopTask]);

  // On the desktop the bar alone shows a task. The big panel opens only when the
  // user clicks the state chip, so Gale stays small and never hides the screen it
  // is working on. The browser preview keeps opening the panel by itself.
  const startDemo = useCallback(() => {
    setListening(false);
    if (runActive) agent.stop();
    runTask(DEMO_PROMPT);
    if (isDesktop) {
      setPanel((current) => (current === 'settings' || current === 'preview' ? current : null));
    } else {
      setPanel('demo');
    }
  }, [agent, runActive, runTask]);

  const startRealRun = useCallback(
    async (rawPrompt: string) => {
      const prompt = rawPrompt.trim();
      if (!prompt) return;
      if (demoActive) stopTask();
      if (runActive) agent.stop();
      setRunPrompt(prompt);
      if (isDesktop) {
        setPanel((current) => (current === 'settings' || current === 'preview' ? current : null));
      } else {
        setPanel('run');
      }
      const result = await agent.start(prompt);
      if (result.ok) return;
      if (result.error === 'no-model') {
        runTask(prompt);
        if (!isDesktop) setPanel('demo');
        return;
      }
      agent.fail(
        result.message ??
          (result.error === 'busy'
            ? 'Gale is already busy with another run. Stop it first.'
            : 'Gale could not start this run on this PC.'),
      );
    },
    [agent, demoActive, runActive, runTask, stopTask],
  );

  const handleFinishOnboarding = useCallback(
    (action?: 'demo') => {
      markOnboarded();
      if (action === 'demo') {
        startDemo();
      } else {
        setPanel(null);
      }
    },
    [markOnboarded, startDemo],
  );

  const handleDemo = useCallback(() => {
    if (panel === 'onboarding') markOnboarded();
    startDemo();
  }, [markOnboarded, panel, startDemo]);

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
    if (listening) {
      setListening(false);
      focusInput();
      return;
    }

    if (taskRunning) {
      stopAll();
      return;
    }

    if (panel === 'onboarding') {
      markOnboarded();
      setPanel(null);
    }

    setListening(true);
    focusInput();
  }, [focusInput, listening, markOnboarded, panel, stopAll, taskRunning]);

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
    if (config.model.mode !== 'demo') {
      void startRealRun(prompt);
      return;
    }
    if (runActive) agent.stop();
    runTask(prompt);
    setPanel('demo');
  }, [agent, config.model.mode, input, markOnboarded, panel, runActive, runTask, startRealRun]);

  const handleStop = useCallback(() => {
    stopAll();
  }, [stopAll]);

  const handleRunAgain = useCallback(() => {
    setListening(false);
    // A real run that is still going must not be left behind a new demo task.
    if (runActive) agent.stop();
    runTask(task.prompt || DEMO_PROMPT);
  }, [agent, runActive, runTask, task.prompt]);

  const handleLiveRunAgain = useCallback(() => {
    if (runPrompt.trim()) void startRealRun(runPrompt);
  }, [runPrompt, startRealRun]);

  const handleClosePanel = useCallback(() => {
    setPanel(null);
  }, []);

  const canShowTask = runPrompt.trim().length > 0 || agent.run.phase !== 'idle' || task.status !== 'idle';

  /** The state chip opens the task panel on request. It never opens by itself on the desktop. */
  const handleShowTask = useCallback(() => {
    if (runPrompt.trim().length > 0 || agent.run.phase !== 'idle') {
      setPanel((current) => (current === 'run' ? null : 'run'));
      return;
    }
    if (task.status !== 'idle') {
      setPanel((current) => (current === 'demo' ? null : 'demo'));
    }
  }, [agent.run.phase, runPrompt, task.status]);

  const handleRetryCapture = useCallback(() => {
    setScreenError(null);
    capture.stop();
    void capture.start();
  }, [capture]);

  const handleKind = useCallback(
    (kind: CaptureKind) => {
      capture.setKind(kind);
    },
    [capture],
  );

  const handleConfirm = useCallback(
    (id: string, allow: boolean) => {
      agent.confirm(id, allow);
    },
    [agent],
  );

  const handleReplayOnboarding = useCallback(() => {
    setOnboardStep(0);
    setScreenError(null);
    setMicError(null);
    setPanel('onboarding');
  }, []);

  // Escape is the safe stop. It stops listening or a run at once and keeps the
  // task panel open. Task panels close only from their own Close controls.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;

      if (listening) {
        setListening(false);
        return;
      }
      if (taskRunning) {
        stopAll();
        return;
      }
      if (panel === 'preview' || panel === 'settings') {
        setPanel(null);
        return;
      }
      if (panel === 'onboarding' && onboardStep > 0) {
        setOnboardStep((current) => Math.max(0, current - 1));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [listening, onboardStep, panel, stopAll, taskRunning]);

  const demoStep = task.stepIndex >= 0 && task.stepIndex < SCRIPT_STEPS.length ? SCRIPT_STEPS[task.stepIndex] : null;
  const demoActNumber =
    task.status === 'acting' && task.stepIndex >= 1
      ? SCRIPT_STEPS.slice(0, task.stepIndex + 1).filter((step) => step.phase === 'act').length
      : 0;

  const actionText = runActive
    ? agent.run.phase === 'confirm'
      ? agent.run.confirm?.actionText ?? agent.run.text
      : agent.run.text
    : demoActive && task.status === 'acting'
      ? demoStep?.cursorLabel ?? demoStep?.title ?? null
      : null;
  const actCount = runActive ? agent.run.count : demoActive && task.status === 'acting' ? demoActNumber : 0;
  const actTotal = runActive ? agent.run.limit : demoActive ? TOTAL_ACT_STEPS : 0;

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
            actionText={actionText}
            actCount={actCount}
            actTotal={actTotal}
            model={config.model}
            canShowTask={canShowTask}
            onShowTask={handleShowTask}
            onInputChange={handleInputChange}
            onSubmit={handleSubmit}
            onDemo={handleDemo}
            onStop={handleStop}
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
              onKind={handleKind}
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
              onInterrupt={handleStop}
              onRunAgain={handleRunAgain}
              onClose={handleClosePanel}
            />
          )}

          {panel === 'run' && (
            <RunPanel
              run={agent.run}
              prompt={runPrompt}
              model={config.model}
              capture={capture}
              onRetry={handleRetryCapture}
              onStop={handleStop}
              onRunAgain={handleLiveRunAgain}
              onClose={handleClosePanel}
              onConfirm={handleConfirm}
            />
          )}

          {panel === 'settings' && (
            <SettingsPanel
              appInfo={appInfo}
              isDesktop={isDesktop}
              config={config}
              onSaveModel={saveModel}
              onSaveTimeout={saveTimeout}
              onDiscoverLocal={discoverLocal}
              onCheckCloud={checkCloud}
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
