import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { addJob } from './ticker.js';

const RM = '(prefers-reduced-motion: reduce)';

export function useReducedMotion() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(RM);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(RM).matches,
    () => false,
  );
}

export function useInView(ref, { rootMargin = '0px', threshold = 0, once = false } = {}) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          if (once) io.disconnect();
        } else if (!once) {
          setInView(false);
        }
      },
      { rootMargin, threshold },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, rootMargin, threshold, once]);
  return inView;
}

// Keeps a canvas's backing store matched to its CSS box and the device pixel ratio,
// then calls onResize(ctx, size) so the figure can redraw at the new size.
export function useCanvas(ref, onResize) {
  const size = useRef({ w: 0, h: 0, dpr: 1, ctx: null });
  const cb = useRef(onResize);
  cb.current = onResize;
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    const fit = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(r.width));
      const h = Math.max(1, Math.round(r.height));
      const s = size.current;
      if (w === s.w && h === s.h && dpr === s.dpr) return;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      size.current = { w, h, dpr, ctx };
      if (cb.current) cb.current(ctx, size.current);
    };
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    fit();
    // Canvas text needs the web fonts; redraw once they are ready.
    if (document.fonts) {
      document.fonts.ready.then(() => {
        if (cb.current && size.current.ctx) cb.current(size.current.ctx, size.current);
      });
    }
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

// Runs fn(now, dt, elapsed) every frame while `active` is true.
export function useFrame(active, fn) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => {
    if (!active) return undefined;
    let start = null;
    const remove = addJob((now, dt) => {
      if (start === null) start = now;
      if (fnRef.current(now, dt, now - start) === false) {
        remove();
        return false;
      }
      return true;
    });
    return remove;
  }, [active]);
}

// Reads a CSS custom property once (colours for canvas drawing live in CSS, not in JS).
export function cssVar(name, el = document.documentElement) {
  return getComputedStyle(el).getPropertyValue(name).trim();
}
