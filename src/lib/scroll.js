import { useLayoutEffect, useRef } from 'react';
import { addJob, wake } from './ticker.js';

// Scroll scenes: each one maps the page's scroll position to a 0..1 progress value for one element.
// Element offsets are measured on resize only, so a scroll frame never forces layout.
// With `smooth` set (a time constant in ms), progress eases toward its target, which keeps
// animations fluid even when a mouse wheel scrolls in 100px steps. The page itself scrolls natively.

const scenes = new Set();
let scrollY = 0;
let viewH = 0;
let installed = false;
let reduced = null;
let navH = 0;

const RANGES = {
  // 0 when the element's top meets the bottom of the viewport, 1 when its bottom leaves the top.
  through: (top, h, vh) => [top - vh, top + h],
  // For a tall wrapper around a sticky child: 0 when pinning starts, 1 when it ends.
  pin: (top, h, vh) => [top, top + h - vh],
  // Same, for a child that sticks below the fixed nav bar.
  pinNav: (top, h, vh) => [top - navH, top + h - vh],
  // 0 as the top edge enters at the bottom, 1 when the top edge reaches the top of the viewport.
  enter: (top, h, vh) => [top - vh, top],
  // 0 when the bottom edge is at the bottom of the viewport, 1 when it leaves the top.
  exit: (top, h, vh) => [top + h - vh, top + h],
  // The element's own height scrolled past the top of the viewport (for heroes).
  leave: (top, h) => [top, top + h],
};

function measure(s) {
  const r = s.el.getBoundingClientRect();
  s.top = r.top + window.scrollY;
  s.h = r.height;
}

// The layout viewport. On mobile this is the small viewport, the same box that svh units use,
// so pinned ranges line up with sticky stages sized in svh.
export function viewportHeight() {
  return document.documentElement.clientHeight || window.innerHeight;
}

function readNav() {
  navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 0;
}

function measureAll() {
  readNav();
  scrollY = window.scrollY;
  viewH = viewportHeight();
  scenes.forEach(measure);
  wake();
}

function step(now, dt) {
  let busy = false;
  const snap = reduced.matches;
  for (const s of scenes) {
    const [a, b] = s.range(s.top, s.h, viewH);
    const target = Math.min(1, Math.max(0, (scrollY - a) / Math.max(1, b - a)));
    if (snap || !s.smooth || s.v === null) {
      s.v = target;
    } else {
      s.v += (target - s.v) * (1 - Math.exp(-dt / s.smooth));
      if (Math.abs(target - s.v) < 0.0003) s.v = target;
      else busy = true;
    }
    if (s.v !== s.out) {
      s.out = s.v;
      s.cb(s.v, s);
    }
  }
  return busy;
}

function install() {
  if (installed) return;
  installed = true;
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  readNav();
  scrollY = window.scrollY;
  viewH = viewportHeight();
  window.addEventListener(
    'scroll',
    () => {
      scrollY = window.scrollY;
      wake();
    },
    { passive: true },
  );
  window.addEventListener('resize', measureAll);
  window.addEventListener('load', measureAll);
  new ResizeObserver(measureAll).observe(document.body);
  if (document.fonts) document.fonts.ready.then(measureAll);
  addJob(step);
}

export function addScene(el, cb, { range = 'through', smooth = 0 } = {}) {
  install();
  const s = {
    el,
    cb,
    range: typeof range === 'function' ? range : RANGES[range],
    smooth,
    v: null,
    out: null,
    top: 0,
    h: 0,
  };
  measure(s);
  scenes.add(s);
  wake();
  return () => scenes.delete(s);
}

// Scroll position (in px) at which a scene's progress equals p. Used by controls that jump to a state.
export function scrollForProgress(el, p, range = 'pinNav') {
  install();
  const r = el.getBoundingClientRect();
  const top = r.top + window.scrollY;
  const [a, b] = RANGES[range](top, r.height, viewportHeight());
  return a + (b - a) * p;
}

export function useScrollScene(ref, cb, opts) {
  const cbRef = useRef(cb);
  cbRef.current = cb;
  useLayoutEffect(() => {
    if (!ref.current) return undefined;
    return addScene(ref.current, (v, s) => cbRef.current(v, s), opts);
    // Options are fixed for the life of a scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
