import { useEffect, useRef, useState } from 'react';
import { useCanvas, useFrame, useInView, useReducedMotion } from '../../lib/hooks.js';
import { useScrollScene } from '../../lib/scroll.js';
import { span, easeInOutCubic, lerp, clamp } from '../../lib/math.js';
import { rgba, palette } from './color.js';
import sample from './kidneyData.json?url';
import stats from './kidneySample.json';

// Both kidneys from the CT scan NephroRx ships as its sample: an expert-labelled case from the
// public KiTS kidney-tumor dataset. Every line traces that mask. scripts/kidney_extract.py reads
// the scan, takes 30 axial outlines and a set of sagittal ones, marks the sharpest bends, and runs
// NephroRx's own volume function on it. Scrolling walks through the pipeline: slices, surface,
// shape, volume.

const TILT = 0.36;

// Spin, in radians a second. Left alone it turns once every 50 seconds or so. Scrolling adds
// speed in the direction it is already turning, and a drag takes over completely; let go and it
// keeps the speed of the throw, easing back to the slow turn.
const BASE_SPIN = 0.13;
const SCROLL_SPIN = 0.006; // per pixel scrolled
const MAX_SPIN = 4;
const EASE_BACK = 0.9; // seconds for extra speed to fade by about two thirds

const STAGES = [
  {
    at: 0.0,
    title: 'Slices',
    text: `The scan arrives as ${stats.slices} slices, ${stats.sliceMm} mm apart, with both kidneys outlined by experts.`,
  },
  { at: 0.3, title: 'Surface', text: 'Marching cubes turns the binarized, padded mask into a closed mesh.' },
  {
    at: 0.55,
    title: 'Shape',
    text: 'The pipeline scores surface roughness and curvature variability. Orange marks the sharpest bends.',
  },
  {
    at: 0.78,
    title: 'Volume',
    text: `${stats.meshCm3} cm³ from the mesh. Counting the mask's voxels gives ${stats.voxelCm3} cm³.`,
  },
];

function stageAt(p) {
  let s = 0;
  STAGES.forEach((st, i) => {
    if (p >= st.at) s = i;
  });
  return s;
}

// Stored as half-millimetre integers, x/y pairs. Here: points [x, up, depth], scaled so the
// kidneys' height spans about 2 units.
function prepare(data) {
  const u = data.unit;
  let vMax = 0;
  data.slices.forEach((s) => (vMax = Math.max(vMax, Math.abs(s.z * u))));
  data.ribs.forEach((r) => {
    for (let i = 0; i < r.p.length; i += 2) vMax = Math.max(vMax, Math.abs(r.p[i] * u));
  });
  const k = 1 / vMax;
  let rMax = 0;
  const pt = (x, v, d) => {
    rMax = Math.max(rMax, Math.hypot(x, d));
    return [x, v, d];
  };
  const slices = data.slices.map((s) => ({
    loops: s.loops.map((l) => {
      const P = [];
      for (let i = 0; i < l.p.length; i += 2) P.push(pt(l.p[i] * u * k, s.z * u * k, l.p[i + 1] * u * k));
      return { P, hot: new Set(l.h) };
    }),
  }));
  const ribs = data.ribs.map((r) => {
    const P = [];
    for (let i = 0; i < r.p.length; i += 2) P.push(pt(r.x * u * k, r.p[i] * u * k, r.p[i + 1] * u * k));
    return P;
  });
  return { slices, ribs, rMax };
}

function draw(ctx, size, mesh, st, c) {
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (!mesh) return;

  const S = Math.min((w * 0.96) / (2 * mesh.rMax), (h * 0.86) / 2.1);
  const cx = w * 0.5;
  const cy = h * 0.5;
  const cosA = Math.cos(st.angle);
  const sinA = Math.sin(st.angle);
  const cosT = Math.cos(TILT);
  const sinT = Math.sin(TILT);

  const proj = (p) => {
    const x1 = p[0] * cosA + p[2] * sinA;
    const z1 = -p[0] * sinA + p[2] * cosA;
    const y2 = p[1] * cosT - z1 * sinT * 0.55;
    const z2 = p[1] * sinT * 0.3 + z1 * cosT;
    return [cx + x1 * S, cy - y2 * S, z2];
  };

  const p = st.p;
  const sliceIn = span(p, 0.02, 0.3);
  const meridIn = span(p, 0.3, 0.5);
  const curveIn = span(p, 0.55, 0.72);
  const volIn = span(p, 0.78, 0.92);
  const N = mesh.slices.length;
  const shown = sliceIn * N;

  // Volume: every outline filled faintly, so the solid builds up where the slices overlap.
  if (volIn > 0) {
    ctx.fillStyle = rgba(c.ink, 0.05 * volIn);
    mesh.slices.forEach((s) => {
      s.loops.forEach((l) => {
        ctx.beginPath();
        l.P.forEach((pt, j) => {
          const [x, y] = proj(pt);
          if (j === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.closePath();
        ctx.fill();
      });
    });
  }

  const LEVELS = 7;
  const inkPaths = Array.from({ length: LEVELS }, () => new Path2D());
  const accPaths = Array.from({ length: LEVELS }, () => new Path2D());
  const R = mesh.rMax * 1.05;
  const level = (z) => Math.max(0, Math.min(LEVELS - 1, Math.floor(((z + R) / (2 * R)) * LEVELS)));

  // Slices appear from the bottom of the kidneys to the top.
  for (let i = 0; i < N; i++) {
    const vis = Math.min(1, Math.max(0, shown - i));
    if (vis <= 0) break;
    const lift = (1 - easeInOutCubic(vis)) * 18;
    mesh.slices[i].loops.forEach((l) => {
      const P = l.P.map(proj);
      const n = P.length;
      for (let j = 0; j < n; j++) {
        const a = P[j];
        const b = P[(j + 1) % n];
        const lv = level((a[2] + b[2]) / 2);
        const path = curveIn > 0 && l.hot.has(j) ? accPaths[lv] : inkPaths[lv];
        path.moveTo(a[0], a[1] - lift);
        path.lineTo(b[0], b[1] - lift);
      }
    });
  }

  // Sagittal outlines join the slices into a surface.
  if (meridIn > 0) {
    mesh.ribs.forEach((rib) => {
      const P = rib.map(proj);
      const upto = Math.floor(meridIn * P.length);
      for (let i = 0; i < upto; i++) {
        const a = P[i];
        const b = P[(i + 1) % P.length];
        const lv = level((a[2] + b[2]) / 2);
        inkPaths[lv].moveTo(a[0], a[1]);
        inkPaths[lv].lineTo(b[0], b[1]);
      }
    });
  }

  for (let lv = 0; lv < LEVELS; lv++) {
    const front = lv / (LEVELS - 1);
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(c.ink, lerp(0.1, 0.8, front));
    ctx.stroke(inkPaths[lv]);
    if (curveIn > 0) {
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = rgba(c.accent, lerp(0.3, 1, front) * curveIn);
      ctx.stroke(accPaths[lv]);
    }
  }
}

export default function KidneyFigure() {
  const wrap = useRef(null);
  const canvas = useRef(null);
  const list = useRef(null);
  const colors = useRef(null);
  const st = useRef({ p: 0.6, angle: -0.35, spin: BASE_SPIN, dragging: false });
  const lastStage = useRef(-1);
  const [mesh, setMesh] = useState(null);
  const meshRef = useRef(null);
  meshRef.current = mesh;
  const reduced = useReducedMotion();
  const inView = useInView(wrap, { rootMargin: '10% 0px' });

  const render = () => {
    const s = size.current;
    if (!s.ctx) return;
    colors.current = colors.current || palette();
    const S = st.current;
    draw(s.ctx, s, meshRef.current, S, colors.current);
    const stage = stageAt(S.p);
    if (stage !== lastStage.current && list.current) {
      lastStage.current = stage;
      list.current.querySelectorAll('li').forEach((li, i) => li.toggleAttribute('data-active', i <= stage));
    }
  };
  const size = useCanvas(canvas, render);

  // The outlines (about 13 KB compressed) are fetched once the page has loaded.
  useEffect(() => {
    let live = true;
    fetch(sample)
      .then((r) => r.json())
      .then((data) => {
        if (live) setMesh(prepare(data));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (mesh) render();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mesh]);

  // The turning. Off with reduced motion: then only a drag or the arrow keys move it.
  useFrame(Boolean(inView && mesh && !reduced), (now, dt) => {
    const S = st.current;
    if (!S.dragging) {
      const t = Math.min(dt, 64) / 1000;
      const target = S.spin < 0 && S.spin < -BASE_SPIN ? -BASE_SPIN : BASE_SPIN;
      S.spin = target + (S.spin - target) * Math.exp(-t / EASE_BACK);
      S.angle += S.spin * t;
    }
    render();
  });

  // Scrolling past it speeds the turn up.
  useEffect(() => {
    if (reduced) return undefined;
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const S = st.current;
      if (!S.dragging) {
        const dir = S.spin < 0 ? -1 : 1;
        S.spin = clamp(S.spin + dir * Math.abs(y - last) * SCROLL_SPIN, -MAX_SPIN, MAX_SPIN);
      }
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [reduced]);

  useScrollScene(
    wrap,
    (p) => {
      st.current.p = span(p, 0.12, 0.78);
      render();
    },
    { range: 'through', smooth: 130 },
  );

  // Drag to turn it by hand. Letting go throws it at the speed of the last movement.
  const onPointerDown = (e) => {
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const S = st.current;
    S.dragging = true;
    let lastX = e.clientX;
    let lastT = performance.now();
    let vel = 0;
    const move = (ev) => {
      const now = performance.now();
      const dx = ev.clientX - lastX;
      S.angle += dx * 0.01;
      const dt = Math.max(1, now - lastT) / 1000;
      vel = vel * 0.6 + ((dx * 0.01) / dt) * 0.4;
      lastX = ev.clientX;
      lastT = now;
      render();
    };
    const up = () => {
      S.dragging = false;
      // A pause before letting go means no throw.
      const held = performance.now() - lastT > 120;
      S.spin = held ? BASE_SPIN : clamp(vel, -MAX_SPIN, MAX_SPIN);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };
  const onKeyDown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      st.current.angle += e.key === 'ArrowLeft' ? -0.15 : 0.15;
      render();
    }
  };

  return (
    <figure className="fig kidney" ref={wrap}>
      <div className="kidney__grid">
        <div className="kidney__stage" data-loading={mesh ? undefined : true}>
          <canvas
            ref={canvas}
            className="kidney__canvas"
            tabIndex={0}
            role="img"
            aria-label={`Both kidneys from a real CT scan, drawn from ${stats.slices} expert-labelled slices: axial outlines stacked into a surface, with the sharpest bends highlighted. Total kidney volume ${stats.meshCm3} cubic centimetres. Drag or use the arrow keys to rotate.`}
            onPointerDown={onPointerDown}
            onKeyDown={onKeyDown}
          />
          {mesh ? null : (
            // The two kidneys' footprint while the outlines load.
            <svg className="kidney__sk" viewBox="0 0 400 260" aria-hidden="true">
              <path d="M150 40c-34 0-58 34-58 90s24 90 58 90c22 0 30-20 22-44-6-18-6-74 0-92 8-24 0-44-22-44z" />
              <path d="M250 40c34 0 58 34 58 90s-24 90-58 90c-22 0-30-20-22-44 6-18 6-74 0-92-8-24 0-44 22-44z" />
            </svg>
          )}
          <p className="kidney__hint" aria-hidden="true">
            Drag to turn it
          </p>
        </div>
        <ol className="kidney__stages" ref={list}>
          {STAGES.map((s, i) => (
            <li key={s.title}>
              <span className="num">{String(i + 1).padStart(2, '0')}</span>
              <span className="kidney__t">{s.title}</span>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
      <figcaption className="figcap">
        <b>Fig. 6</b> The sample scan NephroRx ships with: an expert-labelled case from the public{' '}
        <a className="link" href="https://github.com/neheller/kits23" target="_blank" rel="noopener">
          KiTS kidney-tumor dataset
        </a>{' '}
        (Heller et al.). Every line traces that mask, and orange marks the sharpest bends in each
        slice.
      </figcaption>
    </figure>
  );
}
