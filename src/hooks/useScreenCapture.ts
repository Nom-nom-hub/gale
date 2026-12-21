import { useCallback, useEffect, useRef, useState } from 'react';
import { bridge } from '../lib/bridge';
import type { CaptureKind, ScreenSource } from '../types';

export type CaptureMode = 'idle' | 'requesting' | 'live' | 'demo' | 'error';

export type ScreenCapture = {
  mode: CaptureMode;
  kind: CaptureKind;
  stream: MediaStream | null;
  source: ScreenSource | null;
  error: string | null;
  start: () => Promise<void>;
  stop: () => void;
  setKind: (kind: CaptureKind) => void;
};

function describeCaptureError(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
      return 'Screen access was not allowed. Turn it on in your system settings, then try again.';
    }
    if (error.name === 'NotFoundError') {
      return 'No display was found to share.';
    }
  }
  return 'The live screen preview could not start. Try again.';
}

/**
 * Owns the desktop capture stream. Gale streams the whole screen or the
 * focused window at up to 30 fps. In the browser preview (no Electron bridge)
 * Gale shows a clearly labelled demo view instead of asking for real access.
 */
export function useScreenCapture(): ScreenCapture {
  const [mode, setMode] = useState<CaptureMode>('idle');
  const [kind, setKindState] = useState<CaptureKind>('screen');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [source, setSource] = useState<ScreenSource | null>(null);
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const tokenRef = useRef(0);
  const kindRef = useRef<CaptureKind>('screen');
  const wantedRef = useRef(false);

  const releaseStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setStream(null);
  }, []);

  const stop = useCallback(() => {
    wantedRef.current = false;
    tokenRef.current += 1;
    releaseStream();
    setMode('idle');
    setSource(null);
    setError(null);
  }, [releaseStream]);

  const start = useCallback(async () => {
    wantedRef.current = true;
    if (!bridge.isDesktop) {
      setMode('demo');
      setError(null);
      setSource(null);
      return;
    }

    if (streamRef.current) return;

    const token = ++tokenRef.current;
    setMode('requesting');
    setError(null);

    try {
      const nextSource = await bridge.getCaptureSource(kindRef.current);
      if (token !== tokenRef.current) return;

      if (!nextSource) {
        setMode('error');
        setError('No display was found, or screen access is blocked. Allow it in your system settings, then retry.');
        return;
      }

      setSource(nextSource);

      const constraints = {
        audio: false,
        video: {
          mandatory: {
            chromeMediaSource: 'desktop',
            chromeMediaSourceId: nextSource.id,
            minWidth: nextSource.width,
            maxWidth: nextSource.width,
            minHeight: nextSource.height,
            maxHeight: nextSource.height,
            maxFrameRate: 30,
          },
        },
      } as unknown as MediaStreamConstraints;

      const media = await navigator.mediaDevices.getUserMedia(constraints);

      if (token !== tokenRef.current) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = media;
      setStream(media);
      setMode('live');
      setError(null);
    } catch (captureError) {
      console.error('[gale] Screen capture failed:', captureError);
      if (token === tokenRef.current) {
        setMode('error');
        setError(describeCaptureError(captureError));
      }
    }
  }, []);

  const setKind = useCallback(
    (next: CaptureKind) => {
      if (next === kindRef.current) return;
      kindRef.current = next;
      setKindState(next);
      if (!wantedRef.current) return;
      // Restart on the new source. On the real desktop this swaps the stream.
      tokenRef.current += 1;
      releaseStream();
      if (bridge.isDesktop) {
        setMode('requesting');
        setSource(null);
        setError(null);
        window.setTimeout(() => {
          if (wantedRef.current) void start();
        }, 0);
      }
    },
    [releaseStream, start],
  );

  useEffect(() => {
    return () => {
      tokenRef.current += 1;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  return { mode, kind, stream, source, error, start, stop, setKind };
}
