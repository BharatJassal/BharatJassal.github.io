import { useRef, useState } from 'react';
import { useCanvas, useFrame, useInView, useReducedMotion } from '../../lib/hooks.js';
import { span, easeInOutCubic } from '../../lib/math.js';
import { rgba, palette, MONO } from './color.js';

// Schematic of a warp-per-row INT8 GEMV, y = W x.
// One warp (32 lanes) owns one output row. Each lane reads a contiguous run of INT8 weights with a
// vector load, multiplies by the matching activations, and the warp then sums its 32 partials with
// five shuffle steps (offsets 16, 8, 4, 2, 1). Lane 0 writes y[row].

const DW = 620;
const DH = 404;
const LANES = 32;
const ROWS = 8;
const CW = 14;
const PITCH = 16.5;
const GX = 30;
const XY = 34;
const WY = 74;
const RH = 11;
const RP = 15;
const GRID_R = GX + (LANES - 1) * PITCH + CW;
const YX = GRID_R + 22;
const LEVEL_Y = [232, 262, 290, 318, 346, 374];
const OFFSETS = [16, 8, 4, 2, 1];
const CYCLE = 3800;

// Timeline of one row, as fractions of CYCLE.
const T_LOAD = [0.06, 0.2];
const T_MUL = [0.2, 0.32];
const T_RED = [0.32, 0.8];
const T_WRITE = [0.8, 0.9];

const laneX = (l) => GX + l * PITCH + CW / 2;

const STEPS = [
  {
    title: 'Load',
    text: 'Each of the 32 lanes in the warp reads a run of INT8 weights with a vector load. Neighbouring lanes read neighbouring memory, so the reads coalesce.',
  },
  {
    title: 'Multiply',
    text: 'Each lane multiplies its weights by the matching activations and keeps a running sum. With a batch of up to 8, each loaded weight can serve every sequence.',
  },
  {
    title: 'Reduce',
    text: 'The warp adds its 32 partial sums with shuffles at offsets 16, 8, 4, 2 and 1: five steps, all in registers.',
  },
  {
    title: 'Write',
    text: 'One lane applies the quantization scale and writes the output. Every other row runs the same steps on its own warp.',
  },
];

function stepAt(t) {
  if (t < T_MUL[0]) return 0;
  if (t < T_RED[0]) return 1;
  if (t < T_WRITE[0]) return 2;
  return 3;
}

function bez(x0, y0, x1, y1, u) {
  // Cubic S-curve from (x0,y0) to (x1,y1) with vertical tangents.
  const ym = (y0 + y1) / 2;
  const a = 1 - u;
  const x = a * a * a * x0 + 3 * a * a * u * x0 + 3 * a * u * u * x1 + u * u * u * x1;
  const y = a * a * a * y0 + 3 * a * a * u * ym + 3 * a * u * u * ym + u * u * u * y1;
  return [x, y];
}

function curve(ctx, x0, y0, x1, y1, u) {
  if (u <= 0) return;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  const n = 18;
  for (let k = 1; k <= n; k++) {
    const [x, y] = bez(x0, y0, x1, y1, (k / n) * u);
    ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function draw(ctx, size, st, c) {
  const { w, h, dpr } = size;
  const s = Math.min(w / DW, h / DH);
  const ox = (w - DW * s) / 2;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, 0);

  const { row, t, done } = st;
  // Labels are drawn in design units; keep them at least ~8.5 CSS px on small screens.
  const fs = (n) => Math.max(n, 8.5 / s);
  const load = span(t, ...T_LOAD);
  const mul = span(t, ...T_MUL);
  const red = span(t, ...T_RED);
  const write = span(t, ...T_WRITE);
  const flash = load * (1 - red * 0.6);

  // Labels.
  ctx.font = MONO(fs(10));
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = c.ink3;
  ctx.fillText('x  activations', GX, XY - 9);
  ctx.fillText('W  INT8 weights, one row per warp', GX, WY - 9);
  ctx.textAlign = 'center';
  ctx.fillText('y', YX + CW / 2, WY - 9);
  ctx.textAlign = 'left';

  // Activation strip.
  for (let l = 0; l < LANES; l++) {
    ctx.fillStyle = rgba(c.ink, 0.16 + flash * 0.5);
    ctx.fillRect(GX + l * PITCH, XY, CW, 8);
  }

  // Weight matrix.
  for (let r = 0; r < ROWS; r++) {
    const active = r === row;
    for (let l = 0; l < LANES; l++) {
      const x = GX + l * PITCH;
      const y = WY + r * RP;
      if (active) {
        ctx.fillStyle = rgba(c.ink, 0.3);
        ctx.fillRect(x, y, CW, RH);
        if (flash > 0) {
          ctx.fillStyle = rgba(c.accent, flash * 0.95);
          ctx.fillRect(x, y, CW, RH);
        }
      } else {
        ctx.fillStyle = rgba(c.ink, done.has(r) ? 0.16 : 0.09);
        ctx.fillRect(x, y, CW, RH);
      }
    }
  }

  // Output vector.
  for (let r = 0; r < ROWS; r++) {
    const y = WY + r * RP;
    ctx.strokeStyle = rgba(c.ink, 0.35);
    ctx.lineWidth = 1;
    ctx.strokeRect(YX + 0.5, y + 0.5, CW - 1, RH - 1);
    let a = done.has(r) ? 0.55 : 0;
    if (r === row) a = Math.max(a, span(write, 0.6, 1));
    if (a > 0) {
      ctx.fillStyle = rgba(c.accent, a);
      ctx.fillRect(YX, y, CW, RH);
    }
  }

  // Lane labels.
  ctx.fillStyle = c.ink3;
  ctx.font = MONO(fs(9.5));
  const laneLabelY = WY + ROWS * RP + 12;
  ctx.fillText('lane 0', GX, laneLabelY);
  ctx.textAlign = 'right';
  ctx.fillText('lane 31', GRID_R, laneLabelY);
  ctx.textAlign = 'left';

  // Each lane drops its product down to its partial sum.
  const rowBottom = WY + row * RP + RH;
  if (mul > 0) {
    ctx.strokeStyle = rgba(c.accent, 0.55 * (1 - red * 0.7));
    ctx.lineWidth = 1;
    for (let l = 0; l < LANES; l++) {
      const x = laneX(l);
      const y1 = rowBottom + (LEVEL_Y[0] - 5 - rowBottom) * easeInOutCubic(mul);
      ctx.beginPath();
      ctx.moveTo(x, rowBottom);
      ctx.lineTo(x, y1);
      ctx.stroke();
    }
  }

  // Partial sums (level 0) and the five shuffle levels.
  const dot = (x, y, a, accent) => {
    ctx.fillStyle = accent ? rgba(c.accent, a) : rgba(c.ink, a);
    ctx.fillRect(x - 2.75, y - 2.75, 5.5, 5.5);
  };

  // Level guides, so the structure reads even at rest.
  ctx.font = MONO(fs(9.5));
  for (let k = 0; k < OFFSETS.length; k++) {
    const levelStart = T_RED[0] + (k / OFFSETS.length) * (T_RED[1] - T_RED[0]);
    const activeLevel = t >= levelStart && t < levelStart + (T_RED[1] - T_RED[0]) / OFFSETS.length;
    ctx.fillStyle = activeLevel ? c.accentInk : c.ink3;
    ctx.textAlign = 'right';
    ctx.fillText(`shfl  +${OFFSETS[k]}`, GRID_R, (LEVEL_Y[k] + LEVEL_Y[k + 1]) / 2 + 3);
  }
  ctx.textAlign = 'left';

  const partialA = span(mul, 0.6, 1);
  for (let l = 0; l < LANES; l++) {
    const consumed = red > 0 ? 0.25 : 1;
    if (partialA > 0) dot(laneX(l), LEVEL_Y[0], partialA * 0.9 * consumed, false);
    else dot(laneX(l), LEVEL_Y[0], 0.12, false);
  }

  for (let k = 0; k < OFFSETS.length; k++) {
    const off = OFFSETS[k];
    const u = span(red, k / OFFSETS.length, (k + 1) / OFFSETS.length);
    const y0 = LEVEL_Y[k];
    const y1 = LEVEL_Y[k + 1];
    for (let i = 0; i < off; i++) {
      // Resting structure.
      ctx.strokeStyle = rgba(c.ink, 0.08);
      ctx.lineWidth = 1;
      curve(ctx, laneX(i + off), y0, laneX(i), y1, 1);
      // Live structure.
      if (u > 0) {
        const fresh = u < 1;
        ctx.strokeStyle = fresh ? rgba(c.accent, 0.9) : rgba(c.ink, 0.32);
        ctx.lineWidth = fresh ? 1.25 : 1;
        curve(ctx, laneX(i + off), y0, laneX(i), y1, easeInOutCubic(u));
        ctx.strokeStyle = fresh ? rgba(c.accent, 0.5) : rgba(c.ink, 0.18);
        ctx.beginPath();
        ctx.moveTo(laneX(i), y0);
        ctx.lineTo(laneX(i), y0 + (y1 - y0) * easeInOutCubic(u));
        ctx.stroke();
      }
      const arrived = span(u, 0.75, 1);
      const finalDot = k === OFFSETS.length - 1;
      if (arrived > 0) dot(laneX(i), y1, arrived * (finalDot ? 1 : 0.85), finalDot);
      else dot(laneX(i), y1, 0.1, false);
    }
  }

  // Lane 0 carries the sum up to y[row].
  if (write > 0) {
    const x0 = laneX(0);
    const yb = LEVEL_Y[5];
    const yRow = WY + row * RP + RH / 2;
    const xr = YX + CW / 2;
    const run1 = xr - x0;
    const run2 = yb + 14 - yRow;
    const total = 14 + run1 + run2;
    let left = easeInOutCubic(span(write, 0, 0.7)) * total;
    ctx.strokeStyle = rgba(c.accent, 0.95);
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(x0, yb);
    const seg = Math.min(left, 14);
    ctx.lineTo(x0, yb + seg);
    left -= seg;
    if (left > 0) {
      const s2 = Math.min(left, run1);
      ctx.lineTo(x0 + s2, yb + 14);
      left -= s2;
    }
    if (left > 0) {
      ctx.lineTo(xr, yb + 14 - Math.min(left, run2));
    }
    ctx.stroke();
  }

  ctx.fillStyle = c.ink3;
  ctx.font = MONO(fs(9.5));
  ctx.fillText('32 partial sums', GX, LEVEL_Y[0] - 10);
  ctx.fillText('lane 0 writes y[row]', GX + 18, LEVEL_Y[5] + 4);
}

export default function GemvFigure() {
  const wrap = useRef(null);
  const canvas = useRef(null);
  const steps = useRef(null);
  const colors = useRef(null);
  const lastStep = useRef(-1);
  const st = useRef({ row: 2, t: 0.93, done: new Set([0, 1]) });
  const inView = useInView(wrap, { rootMargin: '0px 0px -8% 0px' });
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  // Playback clock; it only advances while the animation runs, so Pause resumes in place.
  const clock = useRef(0);

  const render = () => {
    const s = size.current;
    if (!s.ctx) return;
    colors.current = colors.current || palette();
    draw(s.ctx, s, st.current, colors.current);
    const step = stepAt(st.current.t);
    if (step !== lastStep.current && steps.current) {
      lastStep.current = step;
      steps.current.querySelectorAll('li').forEach((li, i) => li.toggleAttribute('data-active', i === step));
    }
  };

  const size = useCanvas(canvas, render);

  useFrame(inView && !reduced && !paused, (now, dt) => {
    clock.current += dt;
    const total = clock.current % (CYCLE * ROWS);
    const row = Math.floor(total / CYCLE);
    const done = new Set();
    for (let r = 0; r < row; r++) done.add(r);
    st.current = { row, t: (total % CYCLE) / CYCLE, done };
    render();
  });

  return (
    <figure className="fig gemv" ref={wrap}>
      <div className="gemv__grid">
        <div className="gemv__canvas">
          <canvas
            ref={canvas}
            role="img"
            aria-label="Schematic of a warp-per-row INT8 matrix-vector kernel: 32 lanes load a row, multiply it with the activations, reduce their partial sums in five shuffle steps, and one lane writes the output."
          />
        </div>
        <div className="gemv__side">
        <ol className="gemv__steps" ref={steps}>
          {STEPS.map((s, i) => (
            <li key={s.title} data-active={i === 3 || undefined}>
              <span className="gemv__n num">{String(i + 1).padStart(2, '0')}</span>
              <span className="gemv__t">{s.title}</span>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
        {reduced ? null : (
          <button
            type="button"
            className="btn btn--line btn--sm gemv__pause"
            aria-pressed={paused}
            onClick={() => setPaused((v) => !v)}
          >
            {paused ? 'Play' : 'Pause'} animation
          </button>
        )}
        </div>
      </div>
      <figcaption className="figcap">
        <b>Fig. 3</b> The warp-per-row technique, slowed to one row at a time and drawn as a
        schematic. Qwen2.5-0.5B's projection matrices have 128 to 4,864 rows.
      </figcaption>
    </figure>
  );
}

