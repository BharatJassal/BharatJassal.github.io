import { useEffect, useLayoutEffect, useRef } from 'react';
import { addJob } from '../lib/ticker.js';
import { easeOutExpo, fmt } from '../lib/math.js';
import { useInView, useReducedMotion } from '../lib/hooks.js';

// Counts up to `value` the first time it scrolls into view. Screen readers get the final value only.
export default function Counter({ value, digits = 0, duration = 1800, className }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, rootMargin: '0px 0px -12% 0px' });
  const reduced = useReducedMotion();
  const final = fmt(value, digits);

  useLayoutEffect(() => {
    if (!reduced) ref.current.textContent = fmt(0, digits);
  }, [reduced, digits]);

  useEffect(() => {
    const el = ref.current;
    if (!inView) return undefined;
    if (reduced) {
      el.textContent = final;
      return undefined;
    }
    let t0 = null;
    const stop = addJob((now) => {
      if (t0 === null) t0 = now;
      const p = Math.min(1, (now - t0) / duration);
      el.textContent = fmt(value * easeOutExpo(p), digits);
      if (p >= 1) {
        stop();
        return false;
      }
      return true;
    });
    return stop;
  }, [inView, reduced, value, digits, duration, final]);

  return (
    <span className={className}>
      <span aria-hidden="true" ref={ref}>
        {final}
      </span>
      <span className="sr-only">{final}</span>
    </span>
  );
}
