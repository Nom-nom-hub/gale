import { useCallback, useEffect, useRef, useState } from 'react';
import { DEMO_PROMPT, SCRIPT_STEPS } from '../lib/script';
import type { TaskStatus } from '../types';

export type TaskSnapshot = {
  status: TaskStatus;
  /** Index into SCRIPT_STEPS, or SCRIPT_STEPS.length when complete. -1 when idle/stopped. */
  stepIndex: number;
  prompt: string;
  runNumber: number;
};

const IDLE_TASK: TaskSnapshot = {
  status: 'idle',
  stepIndex: -1,
  prompt: DEMO_PROMPT,
  runNumber: 0,
};

export function useTaskRunner() {
  const [task, setTask] = useState<TaskSnapshot>(IDLE_TASK);
  const runIdRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      runIdRef.current += 1;
    };
  }, []);

  const run = useCallback((rawPrompt?: string) => {
    const prompt = rawPrompt?.trim() || DEMO_PROMPT;
    const runId = ++runIdRef.current;

    setTask((previous) => ({
      status: 'thinking',
      stepIndex: 0,
      prompt,
      runNumber: previous.runNumber + 1,
    }));

    void (async () => {
      for (let index = 0; index < SCRIPT_STEPS.length; index += 1) {
        if (runId !== runIdRef.current || !mountedRef.current) return;
        const step = SCRIPT_STEPS[index];

        setTask((previous) => ({
          ...previous,
          status: step.phase === 'think' ? 'thinking' : 'acting',
          stepIndex: index,
        }));

        await new Promise<void>((resolve) => window.setTimeout(resolve, step.duration));

        if (runId !== runIdRef.current || !mountedRef.current) return;
      }

      setTask((previous) => ({
        ...previous,
        status: 'done',
        stepIndex: SCRIPT_STEPS.length,
      }));
    })();
  }, []);

  const stop = useCallback(() => {
    runIdRef.current += 1;
    setTask((previous) => ({
      ...previous,
      status: 'stopped',
      stepIndex: -1,
    }));
  }, []);

  const reset = useCallback(() => {
    runIdRef.current += 1;
    setTask((previous) => ({
      ...previous,
      status: 'idle',
      stepIndex: -1,
    }));
  }, []);

  return { task, run, stop, reset };
}
