import { useCallback, useEffect, useState } from 'react';
import { Check, Cpu, PlugZap, RefreshCw, RotateCcw } from 'lucide-react';
import type {
  AppInfo,
  CheckResult,
  GaleConfig,
  LocalModelInfo,
  LocalModelsResult,
  ModelPatch,
} from '../types';
import { PanelHeader } from './PanelHeader';

const MIN_TIMEOUT_SEC = 15;
const MAX_TIMEOUT_SEC = 600;

type SettingsPanelProps = {
  appInfo: AppInfo;
  isDesktop: boolean;
  config: GaleConfig;
  onSaveModel: (patch: ModelPatch) => Promise<GaleConfig>;
  onSaveTimeout: (seconds: number) => Promise<GaleConfig>;
  onDiscoverLocal: (baseUrl?: string) => Promise<LocalModelsResult>;
  onCheckCloud: (options: { baseUrl?: string; apiKey?: string }) => Promise<CheckResult>;
  onReplayOnboarding: () => void;
  onClose: () => void;
  onQuit: () => void;
};

type Status = { tone: 'ok' | 'error' | 'info'; text: string };
type LocalState = 'idle' | 'loading' | 'ready' | 'missing';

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

function currentSummary(config: GaleConfig): string {
  if (config.model.mode === 'local') return `Using ${config.model.model} from local Ollama.`;
  if (config.model.mode === 'cloud') return `Using ${config.model.model} from ${config.model.baseUrl}.`;
  return 'Not set. Gale plays the scripted demo task only.';
}

export function SettingsPanel({
  appInfo,
  isDesktop,
  config,
  onSaveModel,
  onSaveTimeout,
  onDiscoverLocal,
  onCheckCloud,
  onReplayOnboarding,
  onClose,
  onQuit,
}: SettingsPanelProps) {
  const [tab, setTab] = useState<'local' | 'cloud'>(config.model.mode === 'cloud' ? 'cloud' : 'local');
  const [localState, setLocalState] = useState<LocalState>('idle');
  const [localModels, setLocalModels] = useState<LocalModelInfo[]>([]);
  const [localMessage, setLocalMessage] = useState<string | null>(null);
  const [selectedLocal, setSelectedLocal] = useState(
    config.model.mode === 'local' ? config.model.model : '',
  );

  const [cloudBase, setCloudBase] = useState(config.model.mode === 'cloud' ? config.model.baseUrl : '');
  const [cloudModel, setCloudModel] = useState(config.model.mode === 'cloud' ? config.model.model : '');
  const [cloudKey, setCloudKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const [timeoutSec, setTimeoutSec] = useState(String(config.requestTimeoutSec));
  const [savingTimeout, setSavingTimeout] = useState(false);

  const discover = useCallback(async () => {
    setLocalState('loading');
    setLocalMessage(null);
    setStatus(null);
    try {
      const result = await onDiscoverLocal();
      if (!result.found) {
        setLocalState('missing');
        setLocalModels([]);
        setLocalMessage(result.error ?? 'No local model service was found on this PC.');
        return;
      }
      setLocalState('ready');
      setLocalModels(result.models);
      setSelectedLocal((current) => {
        const kept = result.models.find((model) => model.name === current && model.vision);
        if (kept) return kept.name;
        return result.models.find((model) => model.vision)?.name ?? '';
      });
    } catch {
      setLocalState('missing');
      setLocalModels([]);
      setLocalMessage('No local model service was found on this PC.');
    }
  }, [onDiscoverLocal]);

  useEffect(() => {
    if (tab === 'local' && localState === 'idle') void discover();
  }, [discover, localState, tab]);

  const saveLocal = useCallback(async () => {
    const picked = localModels.find((model) => model.name === selectedLocal);
    if (!selectedLocal || !picked) {
      setStatus({ tone: 'error', text: 'Pick a model first.' });
      return;
    }
    if (!picked.vision) {
      setStatus({ tone: 'error', text: `${picked.name} cannot see images. Pick a model that can see images for screen work.` });
      return;
    }
    setSaving(true);
    setStatus(null);
    try {
      const next = await onSaveModel({ mode: 'local', model: selectedLocal });
      if (next.model.mode !== 'local') {
        setStatus({ tone: 'error', text: 'Gale could not save that model.' });
        return;
      }
      setStatus({ tone: 'ok', text: `Gale will use ${next.model.model} from local Ollama.` });
    } catch {
      setStatus({ tone: 'error', text: 'Gale could not save that model.' });
    } finally {
      setSaving(false);
    }
  }, [localModels, onSaveModel, selectedLocal]);

  const saveTimeoutValue = useCallback(async () => {
    const value = Number(timeoutSec);
    if (!Number.isFinite(value) || value < MIN_TIMEOUT_SEC || value > MAX_TIMEOUT_SEC) {
      setStatus({ tone: 'error', text: `Enter a timeout from ${MIN_TIMEOUT_SEC} to ${MAX_TIMEOUT_SEC} seconds.` });
      return;
    }
    setSavingTimeout(true);
    setStatus(null);
    try {
      const next = await onSaveTimeout(Math.round(value));
      setTimeoutSec(String(next.requestTimeoutSec));
      setStatus({
        tone: 'ok',
        text: `Gale waits up to ${next.requestTimeoutSec} seconds for one answer, then retries once.`,
      });
    } catch {
      setStatus({ tone: 'error', text: 'Gale could not save the timeout.' });
    } finally {
      setSavingTimeout(false);
    }
  }, [onSaveTimeout, timeoutSec]);

  // Compare the same way the main process stores the URL: strip a trailing
  // slash and a pasted /chat/completions or /models suffix, so a saved key is
  // still recognized after the user re-pastes the address with a slash.
  const normalizedBase = (raw: string) =>
    raw.trim().replace(/\/+$/, '').replace(/\/chat\/completions$/i, '').replace(/\/models$/i, '');

  const saveCloud = useCallback(async () => {
    const baseUrl = cloudBase.trim();
    const model = cloudModel.trim();
    if (!baseUrl || !model) {
      setStatus({ tone: 'error', text: 'Enter the base URL and the model name.' });
      return;
    }
    // A saved key belongs to the endpoint it was saved for. Asking for a key
    // here, before the save, keeps a changed URL from wiping the stored
    // endpoint, model and key just to report an error afterwards.
    const savedKey =
      config.model.mode === 'cloud' &&
      config.model.hasKey &&
      normalizedBase(config.model.baseUrl) === normalizedBase(baseUrl);
    if (!cloudKey.trim() && !savedKey) {
      setStatus({ tone: 'error', text: 'Paste your API key for this endpoint.' });
      return;
    }
    setSaving(true);
    setStatus(null);
    try {
      const next = await onSaveModel({
        mode: 'cloud',
        baseUrl,
        model,
        apiKey: cloudKey.trim() || undefined,
      });
      if (next.model.mode !== 'cloud') {
        setStatus({ tone: 'error', text: 'Check the base URL (http or https) and fill every field.' });
        return;
      }
      setCloudKey('');
      setCloudBase(next.model.baseUrl);
      setStatus({ tone: 'ok', text: `Gale will use ${next.model.model} at ${next.model.baseUrl}.` });
    } catch {
      setStatus({ tone: 'error', text: 'Gale could not save the cloud model.' });
    } finally {
      setSaving(false);
    }
  }, [cloudBase, cloudKey, cloudModel, config.model, onSaveModel]);

  const runCheck = useCallback(async () => {
    setChecking(true);
    setStatus(null);
    try {
      const result = await onCheckCloud({ baseUrl: cloudBase.trim(), apiKey: cloudKey.trim() || undefined });
      setStatus({ tone: result.ok ? 'ok' : 'error', text: result.message });
    } catch {
      setStatus({ tone: 'error', text: 'Gale could not reach the model endpoint.' });
    } finally {
      setChecking(false);
    }
  }, [cloudBase, cloudKey, onCheckCloud]);

  const useDemo = useCallback(async () => {
    setSaving(true);
    setStatus(null);
    try {
      const next = await onSaveModel({ mode: 'demo' });
      if (next.model.mode === 'demo') {
        setStatus({ tone: 'info', text: 'Demo mode is on. Gale plays the scripted demo task only.' });
      }
    } catch {
      setStatus({ tone: 'error', text: 'Gale could not switch to demo mode.' });
    } finally {
      setSaving(false);
    }
  }, [onSaveModel]);

  const savedKeyForBase =
    config.model.mode === 'cloud' &&
    config.model.hasKey &&
    normalizedBase(config.model.baseUrl) === normalizedBase(cloudBase);
  const hasModel = config.model.mode !== 'demo';

  return (
    <section className="panel settings-panel" aria-label="Gale settings">
      <div className="panel__glow panel__glow--iris" aria-hidden="true" />
      <PanelHeader
        eyebrow="Gale"
        title="Settings"
        tone="iris"
        onClose={onClose}
        closeLabel="Close settings"
        right={
          <span className={`settings-pill ${config.model.mode === 'demo' ? '' : 'settings-pill--aqua'}`}>
            {config.model.mode === 'demo' ? 'Demo mode' : config.model.mode === 'local' ? 'Local model' : 'Cloud model'}
          </span>
        }
      />

      <div className="settings-list">
        <div className="model-setup" aria-label="Model setup">
          <div className="model-setup__top">
            <div className="model-setup__title">
              <span className="model-setup__icon">
                <Cpu size={16} strokeWidth={2} aria-hidden="true" />
              </span>
              <div>
                <strong>Model</strong>
                <span>{currentSummary(config)}</span>
              </div>
            </div>
            <div className="model-tabs" role="tablist" aria-label="Model type">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'local'}
                className={`model-tab ${tab === 'local' ? 'is-active' : ''}`}
                onClick={() => setTab('local')}
              >
                Local
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'cloud'}
                className={`model-tab ${tab === 'cloud' ? 'is-active' : ''}`}
                onClick={() => setTab('cloud')}
              >
                Cloud
              </button>
            </div>
          </div>

          {tab === 'local' ? (
            <div className="model-pane" role="tabpanel" aria-label="Local model">
              <div className="model-status">
                <span className={`model-status__dot is-${localState}`} aria-hidden="true" />
                <span>
                  {localState === 'loading'
                    ? 'Looking for Ollama on 127.0.0.1:11434…'
                    : localState === 'ready'
                      ? 'Ollama found on 127.0.0.1:11434'
                      : localState === 'missing'
                        ? 'No Ollama on 127.0.0.1:11434'
                        : 'Local Ollama'}
                </span>
                <button
                  type="button"
                  className="btn btn--quiet btn--small model-refresh"
                  onClick={() => void discover()}
                  disabled={localState === 'loading'}
                >
                  <RefreshCw size={12} strokeWidth={2.2} aria-hidden="true" />
                  Refresh
                </button>
              </div>

              {localState === 'ready' && localModels.length > 0 && (
                <>
                  <div className="model-options" role="radiogroup" aria-label="Pulled models that can see images">
                    {localModels.map((model) => {
                      const usable = model.vision;
                      return (
                        <button
                          key={model.name}
                          type="button"
                          role="radio"
                          aria-checked={selectedLocal === model.name}
                          aria-disabled={!usable}
                          disabled={!usable}
                          title={
                            usable
                              ? `${model.name} can see images and can do screen work.`
                              : `${model.name} cannot take an image, so it is not usable for screen work.`
                          }
                          className={`model-option ${selectedLocal === model.name ? 'is-picked' : ''} ${usable ? '' : 'is-unusable'}`}
                          onClick={() => {
                            if (usable) setSelectedLocal(model.name);
                          }}
                        >
                          <span className="model-option__check" aria-hidden="true">
                            {selectedLocal === model.name && <Check size={10} strokeWidth={3.2} />}
                          </span>
                          <span className="model-option__name">{model.name}</span>
                          {!usable && <span className="model-option__note">Cannot see images · not usable for screen work</span>}
                        </button>
                      );
                    })}
                  </div>
                  {localModels.some((model) => !model.vision) && (
                    <p className="model-hint">
                      Greyed-out models cannot take an image, so Gale cannot use them to see your screen.
                    </p>
                  )}
                  {!localModels.some((model) => model.vision) && (
                    <p className="model-empty">
                      None of the pulled models can see images. Pull an image-capable model in Ollama, then refresh.
                    </p>
                  )}
                </>
              )}

              {localState === 'ready' && localModels.length === 0 && (
                <p className="model-empty">
                  Ollama is running, but no models are pulled yet. Pull one in Ollama, then refresh.
                </p>
              )}
              {localState === 'missing' && (
                <p className="model-empty">
                  {localMessage ?? 'No local model service was found on this PC.'} Start Ollama, then refresh.
                </p>
              )}

              <div className="model-actions">
                <button
                  type="button"
                  className="btn btn--primary btn--compact"
                  onClick={() => void saveLocal()}
                  disabled={saving || !selectedLocal}
                >
                  Use this model
                </button>
                {hasModel && (
                  <button type="button" className="btn btn--glass btn--compact" onClick={() => void useDemo()} disabled={saving}>
                    Use demo mode
                  </button>
                )}
                <span className="model-hint">Requests stay on this PC.</span>
              </div>
            </div>
          ) : (
            <div className="model-pane" role="tabpanel" aria-label="Cloud model">
              <div className="model-fields">
                <label className="model-field">
                  <span>Base URL</span>
                  <input
                    type="text"
                    value={cloudBase}
                    onChange={(event) => setCloudBase(event.target.value)}
                    placeholder="https://your-provider.example/v1"
                    spellCheck={false}
                    autoComplete="off"
                    autoCorrect="off"
                  />
                </label>
                <label className="model-field">
                  <span>Model</span>
                  <input
                    type="text"
                    value={cloudModel}
                    onChange={(event) => setCloudModel(event.target.value)}
                    placeholder="model-name"
                    spellCheck={false}
                    autoComplete="off"
                    autoCorrect="off"
                  />
                </label>
                <label className="model-field model-field--key">
                  <span>API key</span>
                  <input
                    type="password"
                    value={cloudKey}
                    onChange={(event) => setCloudKey(event.target.value)}
                    placeholder={savedKeyForBase ? 'Saved on this PC. Leave empty to keep it.' : 'Paste your key'}
                    spellCheck={false}
                    autoComplete="off"
                    autoCorrect="off"
                  />
                </label>
              </div>
              <div className="model-actions">
                <button
                  type="button"
                  className="btn btn--primary btn--compact"
                  onClick={() => void saveCloud()}
                  disabled={saving}
                >
                  Save and use
                </button>
                <button
                  type="button"
                  className="btn btn--glass btn--compact"
                  onClick={() => void runCheck()}
                  disabled={checking || saving}
                >
                  {checking ? (
                    <span className="btn-spinner btn-spinner--light" aria-hidden="true" />
                  ) : (
                    <PlugZap size={13} strokeWidth={2.2} aria-hidden="true" />
                  )}
                  Test connection
                </button>
                {hasModel && (
                  <button type="button" className="btn btn--glass btn--compact" onClick={() => void useDemo()} disabled={saving}>
                    Use demo mode
                  </button>
                )}
              </div>
              <p className="model-hint">
                Any provider with a standard chat-completions API works. Use a model that can see images:
                a text-only model cannot look at your screen. The key is kept only in the Gale config on this
                PC and is sent only to this address.
              </p>
            </div>
          )}

          <div className="model-timeout">
            <label className="model-timeout__copy" htmlFor="gale-request-timeout">
              <strong>Request timeout</strong>
              <span>
                How long Gale waits for one answer before it retries once. A cold local model can take a few
                minutes on its first request. 15 to 600 seconds.
              </span>
            </label>
            <div className="model-timeout__control">
              <input
                id="gale-request-timeout"
                type="number"
                min={MIN_TIMEOUT_SEC}
                max={MAX_TIMEOUT_SEC}
                step={15}
                value={timeoutSec}
                onChange={(event) => setTimeoutSec(event.target.value)}
                aria-label="Request timeout in seconds"
              />
              <span>seconds</span>
              <button
                type="button"
                className="btn btn--glass btn--compact"
                onClick={() => void saveTimeoutValue()}
                disabled={savingTimeout}
              >
                Save timeout
              </button>
            </div>
          </div>

          {status && (
            <p className={`model-message is-${status.tone}`} role="status">
              {status.text}
            </p>
          )}
        </div>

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
            <strong>App</strong>
            <span>
              {platformLabel(appInfo)} · v{appInfo.version}
              {appInfo.electron ? ` · Electron ${appInfo.electron}` : ''}
            </span>
          </div>
          <span className="settings-pill settings-pill--mint">Stage 2.1 · real actions</span>
        </div>
      </div>

      {isDesktop && (
        <div className="settings-foot">
          <span>Gale stays on top until you quit. Esc or the Stop button ends any run at once.</span>
          <button type="button" className="btn btn--quiet btn--danger" onClick={onQuit}>
            Quit Gale
          </button>
        </div>
      )}
    </section>
  );
}
