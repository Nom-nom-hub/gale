import { useCallback, useEffect, useRef, useState } from 'react';
import { bridge } from '../lib/bridge';
import { IDLE_RUN } from '../types';
import type { RunUpdate, StartRunResult } from '../types';

export type AgentRun = {
  run: RunUpdate;
  active: boolean;
  start: (prompt: string) => Promise<StartRunResult>;
  stop: () => void;
  confirm: (id: string, allow: boolean) => void;
  reset: () => void;
  /** Shows a plain stopping line when a run cannot start. */
  fail: (message: string) => void;
};

/**
 * Subscribes to real runs from the desktop process. The main process owns the
 * loop; it pushes one snapshot per phase change, and the bar and panel render
 * the latest snapshot.
 */
export function useAgentRun(): AgentRun {
  const [run, setRun] = useState<RunUpdate>(IDLE_RUN);
  const activeRef = useRef(false);

  useEffect(() => {
    const unsubscribe = bridge.onRunUpdate((update) => {
      setRun((previous) => {
        // A new run starts with a thinking update. Keep count/limit sane.
        const next: RunUpdate = {
          phase: update?.phase ?? 'idle',
          text: typeof update?.text === 'string' ? update.text : '',
          count: typeof update?.count === 'number' ? update.count : 0,
          limit: typeof update?.limit === 'number' && update.limit > 0 ? update.limit : 20,
          steps: Array.isArray(update?.steps) ? update.steps : [],
          finalMessage: update?.finalMessage,
          confirm: update?.confirm ?? null,
          code: update?.code,
          image: update?.image,
        };
        activeRef.current =
          next.phase === 'thinking' ||
          next.phase === 'loading' ||
          next.phase === 'acting' ||
          next.phase === 'confirm';
        return next.phase === 'idle' && previous.phase === 'idle' ? previous : next;
      });
    });
    return unsubscribe;
  }, []);

  const start = useCallback(async (prompt: string): Promise<StartRunResult> => {
    const result = await bridge.startRun(prompt);
    if (result.ok) {
      activeRef.current = true;
      setRun({
        phase: 'thinking',
        text: 'Thinking',
        count: 0,
        limit: 20,
        steps: [],
        confirm: null,
      });
    }
    return result;
  }, []);

  const stop = useCallback(() => {
    void bridge.stopRun();
  }, []);

  const confirm = useCallback((id: string, allow: boolean) => {
    void bridge.respondConfirm(id, allow);
  }, []);

  const reset = useCallback(() => {
    setRun(IDLE_RUN);
  }, []);

  const fail = useCallback((message: string) => {
    activeRef.current = false;
    setRun({
      phase: 'error',
      text: 'Gale stopped.',
      count: 0,
      limit: 20,
      steps: [],
      finalMessage: message,
      confirm: null,
      code: 'start',
    });
  }, []);

  const active =
    run.phase === 'thinking' || run.phase === 'loading' || run.phase === 'acting' || run.phase === 'confirm';
  return { run, active, start, stop, confirm, reset, fail };
}
