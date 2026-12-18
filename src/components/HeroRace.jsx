import { useEffect, useRef, useState } from 'react';
import { engineDetail } from '../content.js';
import { useCanvas, useFrame, useInView, useReducedMotion, cssVar } from '../lib/hooks.js';
import { fmt } from '../lib/math.js';

// The hero figure: the benchmark from the engine's README, played back at its real speed.
// Every row decodes the same 300 tokens at its measured median rate, so the engine's row is
// done in about a second while Hugging Face is still a quarter of the way through.
// x is time (0 to 4.5 s). Each tick is one token, placed at the moment it would be emitted.
// Hover or drag across the figure to scrub time; letting go resumes playback from there.

const TOKENS = 300;
const T_AXIS = 4.5; // seconds shown on the axis; the slowest row ends at 4.21 s
const HOLD = 1.8; // pause at the end before the race runs again
const START_DELAY = 1250; // ms after mount, so the name lands first

const ROWS = engineDetail.baselines.map(([label, rate, own]) => ({
  label: label.replace('Hugging Face transformers', 'HF transformers'),
  rate,
  own: Boolean(own),
  done: TOKENS / rate,
}));

const SANS = (size, weight = 400) =>
  `${weight} ${size}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`;
const MONO = (size, weight = 400) =>
  `${weight} ${size}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;

function layout(w, h) {
  const narrow = w < 560;
  const top = 26;
  const axis = 26;
  const rowH = (h - top - axis) / ROWS.length;
  if (narrow) {
    return { narrow, top, axis, rowH, trackX: 0, trackW: w, valueX: w, laneH: 9, laneDy: 24 };
  }
  const labelW = Math.round(Math.min(250, Math.max(170, w * 0.21)));
  const valueW = 78;
  return {
    narrow,
    top,
    axis,
    rowH,
    labelW,
    trackX: labelW,
    trackW: w - labelW - valueW - 14,
    valueX: w,
    laneH: Math.min(14, rowH * 0.42),
    laneDy: rowH / 2,
  };
}

function draw(ctx, size, t, col, scrubbing) {
  const { w, h, dpr } = size;
  if (!ctx || !w) return;
  ctx.clearRect(0, 0, w, h);
  const L = layout(w, h);
  const xOf = (s) => L.trackX + (Math.min(s, T_AXIS) / T_AXIS) * L.trackW;
  const px = 1 / dpr;

  ROWS.forEach((r, i) => {
    const rowTop = L.top + i * L.rowH;
    const cy = rowTop + L.laneDy;
    const fill = r.own ? col.accent : col.ink;

    // Where the row's tokens will land, drawn faintly so the final shape is readable at once.
    ctx.globalAlpha = 0.075;
    ctx.fillStyle = col.ink;
    ctx.fillRect(L.trackX, cy - L.laneH / 2, xOf(r.done) - L.trackX, L.laneH);
    ctx.globalAlpha = 1;

    // Tokens emitted so far. The newest swell for a moment, which gives the leading edge a wave.
    const n = Math.min(TOKENS, Math.floor(t * r.rate + 1e-9));
    const pitch = L.trackW / T_AXIS / r.rate;
    // Ticks snap to device pixels so dense rows read as clean combs, without moire.
    const bw = Math.max(1, Math.min(Math.round(pitch * dpr * 0.5), 3 * dpr)) / dpr;
    ctx.fillStyle = fill;
    for (let k = 0; k < n; k++) {
      const te = (k + 1) / r.rate;
      const age = t - te;
      const pop = age < 0.45 ? 1 + 0.7 * Math.exp(-age / 0.075) : 1;
      const hh = L.laneH * pop;
      ctx.fillRect(Math.round(xOf(te) * dpr) / dpr - bw, cy - hh / 2, bw, hh);
    }

    // Labels.
    ctx.textBaseline = 'alphabetic';
    const finished = n >= TOKENS;
    const value = finished ? `${r.done.toFixed(2)} s` : `${n}`;
    if (L.narrow) {
      const ly = rowTop + 12;
      ctx.textAlign = 'left';
      ctx.font = SANS(12, r.own ? 560 : 420);
      ctx.fillStyle = col.ink;
      ctx.fillText(r.label, 0, ly);
      const lw = ctx.measureText(r.label).width;
      ctx.font = MONO(11);
      ctx.fillStyle = r.own ? col.accentInk : col.ink3;
      ctx.fillText(`${r.rate.toFixed(1)}`, lw + 8, ly);
      ctx.textAlign = 'right';
      ctx.font = MONO(11.5, finished ? 500 : 400);
      ctx.fillStyle = finished ? (r.own ? col.accentInk : col.ink) : col.ink3;
      ctx.fillText(value, w, ly);
    } else {
      const ly = cy + 4.5;
      ctx.textAlign = 'left';
      ctx.font = SANS(13.5, r.own ? 560 : 420);
      ctx.fillStyle = col.ink;
      ctx.fillText(r.label, 0, ly);
      ctx.textAlign = 'right';
      ctx.font = MONO(12);
      ctx.fillStyle = r.own ? col.accentInk : col.ink3;
      ctx.fillText(r.rate.toFixed(1), L.labelW - 18, ly);
      ctx.font = MONO(12.5, finished ? 500 : 400);
      ctx.fillStyle = finished ? (r.own ? col.accentInk : col.ink) : col.ink3;
      ctx.fillText(value, L.valueX, ly);
    }
  });

  // Time axis.
  const ay = h - L.axis + 6;
  ctx.fillStyle = col.rule;
  ctx.fillRect(L.trackX, ay, L.trackW, px);
  ctx.font = MONO(11);
  ctx.fillStyle = col.ink3;
  for (let s = 0; s <= 4; s++) {
    const x = Math.round(xOf(s) * dpr) / dpr;
    ctx.fillRect(x, ay, px, 5);
    ctx.textAlign = s === 0 && L.narrow ? 'left' : 'center';
    ctx.fillText(`${s} s`, x, ay + 18);
  }
  if (!L.narrow) {
    ctx.textAlign = 'right';
    ctx.fillText('tok/s', L.labelW - 18, L.top - 13);
    ctx.fillText('300 tokens', L.valueX, L.top - 13);
  }

  // Playhead.
  if (t > 0) {
    const x = Math.round(xOf(t) * dpr) / dpr;
    ctx.fillStyle = col.ink;
    ctx.fillRect(x, L.top - 8, px * (scrubbing ? 2 : 1), h - L.axis - L.top + 14);
    const label = `${Math.min(t, T_AXIS).toFixed(2)} s`;
    ctx.font = MONO(11.5, 500);
    const tw = ctx.measureText(label).width;
    const lx = Math.min(Math.max(x, L.trackX + tw / 2), L.trackX + L.trackW - tw / 2);
    ctx.textAlign = 'center';
    ctx.fillText(label, lx, L.top - 13);
  }
}

export default function HeroRace() {
  const wrap = useRef(null);
  const canvas = useRef(null);
  const reduced = useReducedMotion();
  const inView = useInView(wrap);
  const [started, setStarted] = useState(false);
  const t = useRef(0);
  const scrub = useRef(null);
  const col = useRef(null);

  const colors = () => {
    col.current = {
      ink: cssVar('--ink'),
      ink3: cssVar('--ink-3'),
      rule: cssVar('--rule-2'),
      accent: cssVar('--accent'),
      accentInk: cssVar('--accent-ink'),
    };
    return col.current;
  };

  const paint = () => {
    const s = size.current;
    if (!s.ctx) return;
    const now = scrub.current !== null ? scrub.current : t.current;
    draw(s.ctx, s, now, col.current || colors(), scrub.current !== null);
  };

  const size = useCanvas(canvas, () => {
    colors();
    paint();
  });

  // Reduced motion shows the finished race and only moves under the pointer.
  useEffect(() => {
    if (reduced) {
      t.current = T_AXIS;
      paint();
      return undefined;
    }
    const id = setTimeout(() => setStarted(true), START_DELAY);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  useFrame(started && inView && !reduced, (now, dt) => {
    if (scrub.current === null) {
      t.current += dt / 1000;
      if (t.current > T_AXIS + HOLD) t.current = 0;
    }
    paint();
    return true;
  });

  const timeAt = (e) => {
    const r = canvas.current.getBoundingClientRect();
    const L = layout(r.width, r.height);
    const x = e.clientX - r.left - L.trackX;
    return Math.min(T_AXIS, Math.max(0, (x / L.trackW) * T_AXIS));
  };

  const onMove = (e) => {
    if (e.pointerType === 'touch' && !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    scrub.current = timeAt(e);
    if (reduced || !started || !inView) paint();
  };
  const onDown = (e) => {
    if (e.pointerType === 'touch') e.currentTarget.setPointerCapture(e.pointerId);
    scrub.current = timeAt(e);
    paint();
  };
  const onUp = (e) => {
    if (e.pointerType !== 'touch') return;
    release();
  };
  const release = () => {
    if (scrub.current === null) return;
    if (!reduced && started) t.current = scrub.current;
    scrub.current = null;
    if (reduced || !started) {
      if (reduced) t.current = T_AXIS;
      paint();
    }
  };

  const replay = () => {
    scrub.current = null;
    t.current = 0;
    setStarted(true);
    paint();
  };

  return (
    <figure className="hero-race" ref={wrap}>
      <div className="hero-race__head">
        <p className="hero-race__title">
          <span className="num">300</span> tokens, same prompt, played back in real time
        </p>
        {reduced ? null : (
          <button type="button" className="hero-race__replay" onClick={replay}>
            Replay
          </button>
        )}
      </div>
      <canvas
        ref={canvas}
        className="hero-race__canvas"
        aria-hidden="true"
        onPointerMove={onMove}
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={release}
        onPointerLeave={release}
      />
      <div className="sr-only">
        <table>
        <caption>Time to generate 300 tokens, one request, GTX 1080 Ti</caption>
        <thead>
          <tr>
            <th scope="col">Runtime</th>
            <th scope="col">Tokens per second</th>
            <th scope="col">Seconds for 300 tokens</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              <td>{fmt(r.rate, 1)}</td>
              <td>{r.done.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <figcaption className="hero-race__cap">
        Qwen2.5-0.5B on one GTX 1080 Ti, batch 1, greedy decoding, median of 3 runs. Each tick is
        one token. Hover or drag to scrub.
      </figcaption>
    </figure>
  );
}
