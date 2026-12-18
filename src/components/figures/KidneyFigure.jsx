import { useEffect, useRef, useState } from 'react';
import { useCanvas, useFrame, useInView, useReducedMotion } from '../../lib/hooks.js';
import { useScrollScene, scrollForProgress } from '../../lib/scroll.js';
import { span, easeInOutCubic, easeOutCubic, lerp, clamp, fmt } from '../../lib/math.js';
import { rgba, palette, MONO } from './color.js';
import sample from './kidneyData.json?url';
import stats from './kidneySample.json';

// Both kidneys from the CT scan NephroRx ships as its sample: an expert-labelled case from the
// public KiTS kidney-tumor dataset. Every line traces that mask. scripts/kidney_extract.py reads
// the scan, takes 30 axial outlines and a set of sagittal ones, marks the sharpest bends, and runs
// NephroRx's own volume function on it.
//
// The figure pins while the page scrolls past it. A scan plane sweeps up through the kidneys and
// leaves each outline behind; the bars on the left are each outline's area, measured here from
// the same points, and their running sum is the volume they enclose. Then the sagittal outlines
// close the surface, the sharpest bends light up, and the solid fills in.

// Camera: yaw spins, pitch eases from looking down on the slices to a three-quarter view.
const PITCH_START = 0.95;
const PITCH_END = 0.34;
const BASE_SPIN = 0.13; // radians a second, about one turn every 50 s
const MAX_SPIN = 4;
const EASE_BACK = 0.9;

const STAGES = [
  {
    at: 0.0,
    title: 'Slices',
    text: `The scan arrives as ${stats.slices} slices, ${stats.sliceMm} mm apart, with both kidneys outlined by experts.`,
  },
  { at: 0.42, title: 'Surface', text: 'Marching cubes turns the binarized, padded mask into a closed mesh.' },
  {
    at: 0.62,
    title: 'Shape',
    text: 'The pipeline scores surface roughness and curvature variability. Orange marks the sharpest bends.',
  },
  {
    at: 0.8,
    title: 'Volume',
    text: `${stats.meshCm3} cm³ from the mesh. Counting the mask's voxels gives ${stats.voxelCm3} cm³.`,
  },
];

const SWEEP = [0.03, 0.4];
const RIBS = [0.42, 0.6];
const HOT = [0.62, 0.78];
const FILL = [0.8, 0.95];

function stageAt(p) {
  let s = 0;
  STAGES.forEach((st, i) => {
    if (p >= st.at) s = i;
  });
  return s;
}

// Stored as half-millimetre integers, x/y pairs. Here: points [x, up, depth] scaled so the
// kidneys' height spans about 2 units, plus each slice's area in mm² by the shoelace formula.
function prepare(data) {
  const u = data.unit;
  let vMax = 0;
  data.slices.forEach((s) => (vMax = Math.max(vMax, Math.abs(s.z * u))));
  data.ribs.forEach((r) => {
    for (let i = 0; i < r.p.length; i += 2) vMax = Math.max(vMax, Math.abs(r.p[i] * u));
  });
  const k = 1 / vMax;
  let rMax = 0;
  let xMax = 0;
  let dMax = 0;
  const pt = (x, v, d) => {
    rMax = Math.max(rMax, Math.hypot(x, d));
    xMax = Math.max(xMax, Math.abs(x));
    dMax = Math.max(dMax, Math.abs(d));
    return [x, v, d];
  };
  const slices = data.slices.map((s) => {
    let area = 0;
    const loops = s.loops.map((l) => {
      const P = [];
      const n = l.p.length / 2;
      let a = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        a += l.p[2 * i] * l.p[2 * j + 1] - l.p[2 * j] * l.p[2 * i + 1];
        P.push(pt(l.p[2 * i] * u * k, s.z * u * k, l.p[2 * i + 1] * u * k));
      }
      area += (Math.abs(a) / 2) * u * u;
      return { P, hot: new Set(l.h) };
    });
    return { loops, area, zMm: s.z * u, y: s.z * u * k };
  });
  // Running volume: trapezoids between neighbouring outlines, in cm³.
  let sum = 0;
  slices.forEach((s, i) => {
    if (i > 0) sum += ((s.area + slices[i - 1].area) / 2) * (s.zMm - slices[i - 1].zMm) / 1000;
    s.cum = sum;
  });
  const ribs = data.ribs.map((r) => {
    const P = [];
    for (let i = 0; i < r.p.length; i += 2) P.push(pt(r.x * u * k, r.p[i] * u * k, r.p[i + 1] * u * k));
    return P;
  });
  const maxArea = Math.max(...slices.map((s) => s.area));
  return { slices, ribs, rMax, xMax, dMax, maxArea, total: sum, mmPerUnit: 1 / k };
}

function layout(w) {
  const narrow = w < 560;
  return { narrow, gutter: narrow ? 56 : 96 };
}

function draw(ctx, size, mesh, st, c) {
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (!mesh) return;

  const p = st.p;
  const sweep = span(p, SWEEP[0], SWEEP[1]);
  const ribIn = span(p, RIBS[0], RIBS[1]);
  const hotIn = span(p, HOT[0], HOT[1]);
  const fillIn = span(p, FILL[0], FILL[1]);
  const N = mesh.slices.length;

  const { narrow, gutter } = layout(w);
  const pitch = lerp(PITCH_START, PITCH_END, easeInOutCubic(span(p, 0.08, 0.55)));
  const cosA = Math.cos(st.angle);
  const sinA = Math.sin(st.angle);
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);

  const plotL = gutter;
  const plotW = w - gutter - (narrow ? 8 : 24);
  const S = Math.min((plotW * 0.94) / (2 * mesh.rMax), (h * 0.78) / (2 * cosP + 2 * mesh.rMax * sinP));
  const cx = plotL + plotW / 2;
  const cy = h * 0.5;

  // Orthographic: yaw about the vertical axis, then pitch the camera down toward the slices.
  const proj = (q) => {
    const x1 = q[0] * cosA + q[2] * sinA;
    const d1 = -q[0] * sinA + q[2] * cosA;
    return [cx + x1 * S, cy - (q[1] * cosP - d1 * sinP) * S, q[1] * sinP + d1 * cosP];
  };

  // The swept height: an outline is laid down once the plane has passed it.
  const yLo = mesh.slices[0].y;
  const yHi = mesh.slices[N - 1].y;
  const planeY = lerp(yLo - 0.06, yHi + 0.06, easeInOutCubic(sweep));
  let cur = -1;
  for (let i = 0; i < N; i++) if (mesh.slices[i].y <= planeY) cur = i;
  const sweeping = sweep > 0 && sweep < 1;

  // Depth buckets, so the far side of each outline is fainter than the near side.
  const LEVELS = 7;
  const R = mesh.rMax * 1.05;
  const level = (z) => clamp(Math.floor(((z + R) / (2 * R)) * LEVELS), 0, LEVELS - 1);
  const ink = Array.from({ length: LEVELS }, () => new Path2D());
  const acc = Array.from({ length: LEVELS }, () => new Path2D());

  // Volume: each outline filled faintly, so the solid builds up where they overlap.
  if (fillIn > 0) {
    ctx.fillStyle = rgba(c.ink, 0.06 * fillIn);
    for (let i = 0; i <= cur; i++) {
      mesh.slices[i].loops.forEach((l) => {
        ctx.beginPath();
        l.P.forEach((q, j) => {
          const [x, y] = proj(q);
          if (j === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.closePath();
        ctx.fill();
      });
    }
  }

  const fadeOld = lerp(1, 0.55, hotIn);
  for (let i = 0; i <= cur; i++) {
    const s = mesh.slices[i];
    // A freshly cut outline settles down onto its plane.
    const age = clamp((planeY - s.y) / 0.12);
    const drop = sweeping ? (1 - easeOutCubic(age)) * 10 : 0;
    s.loops.forEach((l) => {
      const P = l.P.map(proj);
      const n = P.length;
      for (let j = 0; j < n; j++) {
        const a = P[j];
        const b = P[(j + 1) % n];
        const lv = level((a[2] + b[2]) / 2);
        const path = hotIn > 0 && l.hot.has(j) ? acc[lv] : ink[lv];
        path.moveTo(a[0], a[1] + drop);
        path.lineTo(b[0], b[1] + drop);
      }
    });
  }

  // Sagittal outlines run top to bottom, closing the slices into a surface.
  if (ribIn > 0) {
    mesh.ribs.forEach((rib, r) => {
      const local = clamp(ribIn * 1.4 - (r / mesh.ribs.length) * 0.4);
      const P = rib.map(proj);
      const upto = Math.floor(local * P.length);
      for (let i = 0; i < upto; i++) {
        const a = P[i];
        const b = P[(i + 1) % P.length];
        const lv = level((a[2] + b[2]) / 2);
        ink[lv].moveTo(a[0], a[1]);
        ink[lv].lineTo(b[0], b[1]);
      }
    });
  }

  for (let lv = 0; lv < LEVELS; lv++) {
    const front = lv / (LEVELS - 1);
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(c.ink, lerp(0.1, 0.78, front) * fadeOld);
    ctx.stroke(ink[lv]);
    if (hotIn > 0) {
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = rgba(c.accent, lerp(0.3, 1, front) * hotIn);
      ctx.stroke(acc[lv]);
    }
  }

  // The scan plane, while it sweeps: a frame at the current height, and the outline it is cutting.
  if (sweeping) {
    const X = mesh.xMax * 1.12;
    const D = mesh.dMax * 1.25;
    const corners = [
      [-X, planeY, -D],
      [X, planeY, -D],
      [X, planeY, D],
      [-X, planeY, D],
    ].map(proj);
    ctx.beginPath();
    corners.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = rgba(c.accent, 0.06);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(c.accent, 0.55);
    ctx.stroke();
    if (cur >= 0) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = c.accent;
      mesh.slices[cur].loops.forEach((l) => {
        ctx.beginPath();
        l.P.forEach((q, j) => {
          const [x, y] = proj(q);
          if (j === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.closePath();
        ctx.stroke();
      });
    }
  }

  // Area of each outline, as bars down the left edge at the height of its slice.
  const barMax = gutter - (narrow ? 18 : 30);
  const barX = 6;
  const shown = sweep >= 1 ? N - 1 : cur;
  const barH = Math.max(1.5, (((yHi - yLo) / (N - 1)) * cosP * S) * 0.62);
  for (let i = 0; i < N; i++) {
    const s = mesh.slices[i];
    const y = cy - s.y * cosP * S;
    ctx.fillStyle = rgba(c.ink, 0.08);
    ctx.fillRect(barX, y - barH / 2, barMax, barH);
    if (i <= shown) {
      ctx.fillStyle = i === cur && sweeping ? c.accent : rgba(c.ink, lerp(0.7, 0.4, fillIn));
      ctx.fillRect(barX, y - barH / 2, (s.area / mesh.maxArea) * barMax, barH);
    }
  }
  ctx.font = MONO(10);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = c.ink3;
  const topY = cy - yHi * cosP * S - barH - 8;
  ctx.fillText('mm²', barX, topY);
  ctx.textBaseline = 'top';
  ctx.fillText(fmt(Math.round(mesh.maxArea / 100) * 100), barX, cy - yLo * cosP * S + barH + 6);

  // Scale bar, bottom right: 50 mm at the current zoom.
  const sb = (50 / mesh.mmPerUnit) * S;
  const sx = w - (narrow ? 10 : 26) - sb;
  const sy = h - 18;
  ctx.fillStyle = rgba(c.ink, 0.7);
  ctx.fillRect(sx, sy, sb, 1);
  ctx.fillRect(sx, sy - 4, 1, 5);
  ctx.fillRect(sx + sb - 1, sy - 4, 1, 5);
  ctx.fillStyle = c.ink3;
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'right';
  ctx.fillText('50 mm', sx + sb, sy - 6);
  ctx.textAlign = 'left';

  return cur;
}

export default function KidneyFigure() {
  const wrap = useRef(null);
  const track = useRef(null);
  const canvas = useRef(null);
  const list = useRef(null);
  const out = useRef({});
  const colors = useRef(null);
  const st = useRef({ p: 0, angle: -0.35, spin: BASE_SPIN, dragging: false });
  const last = useRef({ stage: -1, cur: -2, vol: -1 });
  const [mesh, setMesh] = useState(null);
  const meshRef = useRef(null);
  meshRef.current = mesh;
  const reduced = useReducedMotion();
  const inView = useInView(wrap, { rootMargin: '10% 0px' });

  // Readouts are written straight to the DOM, so scrolling never re-renders React.
  const readout = (cur, M) => {
    const L = last.current;
    const o = out.current;
    const S = st.current;
    const stage = stageAt(S.p);
    if (stage !== L.stage && list.current) {
      L.stage = stage;
      list.current.querySelectorAll('li').forEach((li, i) => {
        li.toggleAttribute('data-active', i <= stage);
        li.toggleAttribute('data-now', i === stage);
      });
      if (o.now) o.now.textContent = STAGES[stage].text;
    }
    if (!M || !o.slice) return;
    const N = M.slices.length;
    if (cur !== L.cur) {
      L.cur = cur;
      const s = cur >= 0 ? M.slices[cur] : null;
      o.slice.textContent = s ? `${String(cur + 1).padStart(2, '0')} / ${N}` : `00 / ${N}`;
      o.z.textContent = s ? `${s.zMm > 0 ? '+' : s.zMm < 0 ? '−' : ''}${Math.abs(s.zMm).toFixed(1)} mm` : '';
      o.area.textContent = s ? `${fmt(Math.round(s.area))} mm²` : '';
      o.sum.textContent = s ? `${s.cum.toFixed(1)} cm³` : '0.0 cm³';
    }
    // The headline number counts up as the solid fills.
    const f = easeOutCubic(span(S.p, FILL[0], FILL[1]));
    const v = Math.round(f * stats.meshCm3 * 100) / 100;
    if (v !== L.vol) {
      L.vol = v;
      o.vol.textContent = fmt(v, 2);
      o.volRow.toggleAttribute('data-done', f >= 1);
    }
  };

  const render = () => {
    const s = size.current;
    if (!s.ctx) return;
    colors.current = colors.current || palette();
    const cur = draw(s.ctx, s, meshRef.current, st.current, colors.current);
    readout(cur ?? -1, meshRef.current);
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
    if (reduced) st.current.p = 1;
    if (mesh) render();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mesh, reduced]);

  // The slow turn. Off with reduced motion: then only a drag or the arrow keys move it.
  useFrame(Boolean(inView && mesh && !reduced), (now, dt) => {
    const S = st.current;
    if (!S.dragging) {
      const t = Math.min(dt, 64) / 1000;
      const target = S.spin < -BASE_SPIN ? -BASE_SPIN : BASE_SPIN;
      S.spin = target + (S.spin - target) * Math.exp(-t / EASE_BACK);
      S.angle += S.spin * t;
    }
    render();
  });

  // Scroll walks through the pipeline while the stage is pinned.
  useScrollScene(
    track,
    (p) => {
      if (reduced) return;
      st.current.p = p;
      render();
    },
    { range: 'pinNav', smooth: 140 },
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

  // Each stage title jumps the page to that point in the sweep.
  const jump = (i) => {
    if (reduced || !track.current) return;
    const target = STAGES[i].at + (i === 0 ? 0.0 : 0.12);
    window.scrollTo({ top: scrollForProgress(track.current, Math.min(1, target), 'pinNav'), behavior: 'smooth' });
  };

  const bind = (k) => (el) => {
    out.current[k] = el;
  };

  return (
    <figure className="fig kidney" ref={wrap} data-static={reduced || undefined}>
      <div className="kidney__track" ref={track}>
        <div className="kidney__pin">
          <div className="kidney__grid">
            <div className="kidney__stage">
              <canvas
                ref={canvas}
                className="kidney__canvas"
                tabIndex={0}
                role="img"
                aria-label={`Both kidneys from a real CT scan, drawn from 30 of its ${stats.slices} expert-labelled slices: axial outlines stacked into a surface, with the sharpest bends highlighted and each outline's area plotted beside it. Total kidney volume ${stats.meshCm3} cubic centimetres. Drag or use the arrow keys to rotate.`}
                onPointerDown={onPointerDown}
                onKeyDown={onKeyDown}
              />
              {mesh ? null : <p className="kidney__loading num">Loading the outlines</p>}
              <p className="kidney__hint" aria-hidden="true">
                Drag to turn it
              </p>
            </div>

            <div className="kidney__side">
              <ol className="kidney__stages" ref={list}>
                {STAGES.map((s, i) => (
                  <li key={s.title}>
                    <button type="button" className="kidney__step" onClick={() => jump(i)} tabIndex={reduced ? -1 : 0}>
                      <span className="num">{String(i + 1).padStart(2, '0')}</span>
                      <span className="kidney__t">{s.title}</span>
                    </button>
                    <p>{s.text}</p>
                  </li>
                ))}
              </ol>
              <p className="kidney__now" ref={bind('now')} aria-hidden="true">
                {STAGES[0].text}
              </p>

              <dl className="kidney__read" aria-hidden="true">
                <div>
                  <dt>Outline</dt>
                  <dd className="num" ref={bind('slice')}>
                    00 / 30
                  </dd>
                </div>
                <div>
                  <dt>Height</dt>
                  <dd className="num" ref={bind('z')} />
                </div>
                <div>
                  <dt>Area</dt>
                  <dd className="num" ref={bind('area')} />
                </div>
                <div>
                  <dt>Sum of slices</dt>
                  <dd className="num" ref={bind('sum')}>
                    0.0 cm³
                  </dd>
                </div>
              </dl>
              <p className="kidney__vol" ref={bind('volRow')}>
                <span className="kidney__volnum display" ref={bind('vol')}>
                  0.00
                </span>
                <span className="kidney__volunit">cm³ total kidney volume</span>
              </p>
            </div>
          </div>
        </div>
      </div>
      <figcaption className="figcap">
        <b>Fig. 6</b> The sample scan NephroRx ships with: an expert-labelled case from the public{' '}
        <a className="link" href="https://github.com/neheller/kits23" target="_blank" rel="noopener">
          KiTS kidney-tumor dataset
        </a>{' '}
        (Heller et al.). Every line traces that mask. The bars are the area inside each of the 30
        outlines drawn here; summing them gives{' '}
        {mesh ? `${mesh.total.toFixed(1)} cm³` : 'close to the mesh volume'}, against {stats.meshCm3} cm³
        from the full mesh.
      </figcaption>
    </figure>
  );
}
