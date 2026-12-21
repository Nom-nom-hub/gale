import { useEffect, useState } from 'react';
import { bridge, isDesktop } from '../lib/bridge';
import type { OverlayBox, OverlayEvent } from '../types';

type PointerState = { x: number; y: number; label?: string };
type TargetState = { box: OverlayBox };
type PingState = { x: number; y: number; id: number };

/**
 * Gale's own cursor. Drawn in a separate click-through window that covers the
 * screen: an amber ring with a short trail, a ping on click, and an amber ring
 * around any target Gale points at. It never receives mouse input.
 */
export function Overlay() {
  const [pointer, setPointer] = useState<PointerState | null>(null);
  const [target, setTarget] = useState<TargetState | null>(null);
  const [pings, setPings] = useState<PingState[]>([]);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const handle = (event: OverlayEvent) => {
      if (!event || typeof event !== 'object') return;
      if (event.type === 'pointer') {
        setVisible(true);
        setPointer({ x: event.x, y: event.y, label: event.label });
      } else if (event.type === 'click') {
        const id = Date.now() + Math.random();
        setVisible(true);
        setPings((current) => [...current.slice(-2), { x: event.x, y: event.y, id }]);
        window.setTimeout(() => {
          setPings((current) => current.filter((ping) => ping.id !== id));
        }, 900);
      } else if (event.type === 'target') {
        if (event.box) {
          setVisible(true);
          setTarget({ box: event.box });
        } else {
          setTarget(null);
        }
      } else if (event.type === 'hide') {
        setVisible(false);
        setPointer(null);
        setTarget(null);
      }
    };

    const unsubscribe = bridge.onOverlayEvent(handle);

    // In the browser preview there is no desktop process to drive the overlay,
    // so play one short pointer move, target ring and click for design review.
    const timers: number[] = [];
    if (!isDesktop) {
      timers.push(window.setTimeout(() => handle({ type: 'pointer', x: 430, y: 648 }), 220));
      timers.push(
        window.setTimeout(() => {
          handle({ type: 'pointer', x: 836, y: 452, label: 'send' });
          handle({ type: 'target', box: { x: 786, y: 420, width: 112, height: 56 } });
        }, 620),
      );
      timers.push(window.setTimeout(() => handle({ type: 'click', x: 836, y: 452 }), 1100));
    }

    return () => {
      unsubscribe();
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  return (
    <div className={`overlay ${visible ? 'is-on' : ''}`} aria-hidden="true">
      {target && (
        <div
          className="overlay__target"
          style={{
            left: target.box.x,
            top: target.box.y,
            width: target.box.width,
            height: target.box.height,
          }}
        />
      )}

      {pointer && (
        <>
          <span className="overlay__trail overlay__trail--far" style={{ transform: `translate(${pointer.x}px, ${pointer.y}px)` }} />
          <span className="overlay__trail overlay__trail--mid" style={{ transform: `translate(${pointer.x}px, ${pointer.y}px)` }} />
          <span className="overlay__trail overlay__trail--near" style={{ transform: `translate(${pointer.x}px, ${pointer.y}px)` }} />
          <span className="overlay__ring" style={{ transform: `translate(${pointer.x}px, ${pointer.y}px)` }}>
            <span className="overlay__core" />
          </span>
          {pointer.label && (
            <span className="overlay__label" style={{ transform: `translate(${pointer.x + 20}px, ${pointer.y + 22}px)` }}>
              {pointer.label}
            </span>
          )}
        </>
      )}

      {pings.map((ping) => (
        <span key={ping.id} className="overlay__ping" style={{ transform: `translate(${ping.x}px, ${ping.y}px)` }}>
          <i />
        </span>
      ))}
    </div>
  );
}
