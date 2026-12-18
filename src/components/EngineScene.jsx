import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { addScene, viewportHeight } from '../lib/scroll.js';
import { addJob } from '../lib/ticker.js';
import { useInView, useReducedMotion } from '../lib/hooks.js';
import { easeInOutCubic } from '../lib/math.js';

// A pinned chapter of the engine story. The stage sticks below the nav while the page scrolls
// through a taller wrapper, and the scroll position is published as a 0..1 progress value on a
// small channel that the chapter's figure subscribes to. Figures redraw from that value directly,
// so a scroll frame never re-renders React.
//
// When the stage cannot fit the viewport (short windows, narrow phones, browser zoom) or the reader
// prefers reduced motion, the chapter drops into normal flow: no pinning, and the figure either
// scrubs as it passes through the viewport or shows its finished state.

export function makeChannel() {
  const subs = new Set();
  const ch = {
    v: 0,
    set(v) {
      if (v === ch.v) return;
      ch.v = v;
      subs.forEach((f) => f(v));
    },
    sub(f) {
      subs.add(f);
      f(ch.v);
      return () => subs.delete(f);
    },
  };
  return ch;
}

// Figures call this. With a channel, progress comes from the scene. Standing alone, the figure
// plays 0..1 once the first time it scrolls into view.
export function useProgress(chan, ref, onProgress, duration = 1800) {
  const cb = useRef(onProgress);
  cb.current = onProgress;
  const reduced = useReducedMotion();
  const inView = useInView(ref, { once: true, rootMargin: '0px 0px -15% 0px' });

  useLayoutEffect(() => {
    if (chan) return chan.sub((v) => cb.current(v));
    cb.current(0);
    return undefined;
  }, [chan]);

  useEffect(() => {
    if (chan || !inView) return undefined;
    if (reduced) {
      cb.current(1);
      return undefined;
    }
    let t0 = null;
    const stop = addJob((now) => {
      if (t0 === null) t0 = now;
      const k = Math.min(1, (now - t0) / duration);
      cb.current(easeInOutCubic(k));
      if (k >= 1) {
        stop();
        return false;
      }
      return true;
    });
    return stop;
  }, [chan, inView, reduced, duration]);
}

function readNav() {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 0;
}

export default function EngineScene({ id, n, label, title, line, extra, figure, len = 2.2, layout = 'split' }) {
  const pin = useRef(null);
  const inner = useRef(null);
  const bar = useRef(null);
  const chan = useRef(null);
  if (!chan.current) chan.current = makeChannel();
  const reduced = useReducedMotion();
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;
  const [flow, setFlow] = useState(false);
  const flowRef = useRef(false);
  const navH = useRef(0);

  // Pinned: 0 when the stage locks under the nav, 1 when it lets go.
  // Flow: 0 as the chapter's top reaches the lower quarter of the screen, 1 a little past its middle.
  useLayoutEffect(() => {
    const el = pin.current;
    navH.current = readNav();
    const range = (top, h, vh) =>
      flowRef.current ? [top - vh * 0.78, top + h * 0.6 - vh * 0.4] : [top - navH.current, top + h - vh];
    return addScene(
      el,
      (p) => {
        const v = reducedRef.current ? 1 : p;
        chan.current.set(v);
        if (bar.current) bar.current.style.transform = `scaleX(${v})`;
      },
      { range, smooth: 140 },
    );
  }, []);

  useEffect(() => {
    if (reduced) chan.current.set(1);
  }, [reduced]);

  useEffect(() => {
    const check = () => {
      navH.current = readNav();
      const need = inner.current.scrollHeight + 32;
      const vh = viewportHeight();
      const next = reducedRef.current || vh < 520 || need > vh - navH.current;
      if (next !== flowRef.current) {
        flowRef.current = next;
        setFlow(next);
      }
    };
    const ro = new ResizeObserver(check);
    ro.observe(inner.current);
    window.addEventListener('resize', check);
    check();
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', check);
    };
  }, [reduced]);

  return (
    <article
      className="scene"
      id={id}
      ref={pin}
      data-layout={layout}
      data-flow={flow || undefined}
      style={{ '--len': len }}
      aria-labelledby={`${id}-title`}
    >
      <div className="scene__stage">
        <div className="wrap scene__inner" ref={inner}>
          <div className="scene__bar" aria-hidden="true">
            <i ref={bar} />
          </div>
          <div className="scene__text">
            <p className="kicker chapter__kicker">
              <span className="num">{n}</span> {label}
            </p>
            <h3 className="h3" id={`${id}-title`}>
              {title}
            </h3>
            {line ? <p className="chapter__line">{line}</p> : null}
            {extra}
          </div>
          <div className="scene__fig">{figure(chan.current)}</div>
        </div>
      </div>
    </article>
  );
}
