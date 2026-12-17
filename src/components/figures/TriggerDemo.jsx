import { useEffect, useRef, useState } from 'react';
import { flow } from '../../content.js';
import { useCanvas, useFrame, useInView, useReducedMotion } from '../../lib/hooks.js';
import { clamp, lerp } from '../../lib/math.js';
import { rgba, palette, MONO } from './color.js';

// One head-yaw signal feeds two page-turn triggers at once. Both read it ten times a second,
// as Flowsheet's tracker does.
//   bare threshold: turns whenever the yaw itself crosses ±15°, and re-arms once it comes back
//   Flowsheet:      turns when the mean of the last second of readings passes ±15°, then
//                   ignores the head for 5 s (src/backend/faceTracking.js)
// The rules and numbers are Flowsheet's. The head motion is simulated.

const TH = flow.thresholdDeg;
const HZ = flow.hz;
const N_AVG = Math.round(flow.windowS * HZ);
const LOCK = flow.cooldownS;
const YMAX = 34;
const WINDOW = 10; // seconds on screen
const SCRIPT_LEN = 10;
const IDLE_RESUME = 3.5;
const ROWS_H = 52;

// The scripted example: one deliberate turn, a sway that hovers near the threshold, then a
// quick glance to the side.
function script(t) {
  const u = t % SCRIPT_LEN;
  const bump = (x, a, b, c, d, peak) => {
    if (x < a || x > d) return 0;
    if (x < b) return peak * (0.5 - 0.5 * Math.cos(((x - a) / (b - a)) * Math.PI));
    if (x < c) return peak;
    return peak * (0.5 + 0.5 * Math.cos(((x - c) / (d - c)) * Math.PI));
  };
  const turn = bump(u, 0.6, 1.0, 1.9, 2.4, 26);
  const sway = bump(u, 3.0, 3.5, 5.6, 6.1, 13.5);
  const jitter = sway > 1 ? Math.sin(u * 23) * 2.8 + Math.sin(u * 37 + 1) * 1.7 : 0;
  const glance = bump(u, 7.4, 7.6, 7.85, 8.05, 23);
  return turn + sway + jitter + glance;
}

function makeSim() {
  return {
    t: 0,
    y: 0,
    seed: Math.random() * 100,
    samples: [],
    ring: [],
    avg: [],
    nextRead: 0,
    bare: { state: 0, turns: [], count: 0, page: 1 },
    flow: { lockUntil: -1, turns: [], locks: [], count: 0, page: 1 },
    manual: null,
    lastInput: -1e9,
    scriptT: 0,
  };
}

function stepSim(S, dt) {
  const t = S.t + dt;
  S.t = t;
  const manual = S.manual !== null && t - S.lastInput < IDLE_RESUME;
  if (!manual) {
    S.manual = null;
    S.scriptT += dt;
  }
  const target = manual ? S.manual : script(S.scriptT);
  // Tracker output: smoothed toward the target, plus a little sensor noise and tremor.
  const k = 1 - Math.exp(-dt / 0.07);
  const tremor = Math.sin(t * 9.1 + S.seed) * 0.35 + Math.sin(t * 15.7 + S.seed * 2) * 0.25;
  S.y = lerp(S.y, target, k) + tremor * k;
  S.samples.push([t, S.y]);

  let flipB = false;
  let flipF = false;
  const fire = (side, dir) => {
    side.turns.push([t, dir]);
    side.count++;
    side.page = Math.max(1, side.page + dir);
  };

  // Both triggers only see a reading every 100 ms.
  while (t >= S.nextRead) {
    S.nextRead += 1 / HZ;
    const y = S.y;

    const B = S.bare;
    if (B.state === 0 && y > TH) {
      B.state = 1;
      fire(B, 1);
      flipB = true;
    } else if (B.state === 0 && y < -TH) {
      B.state = -1;
      fire(B, -1);
      flipB = true;
    } else if ((B.state === 1 && y < TH) || (B.state === -1 && y > -TH)) {
      B.state = 0;
    }

    S.ring.push(y);
    if (S.ring.length > N_AVG) S.ring.shift();
    const mean = S.ring.reduce((a, b) => a + b, 0) / S.ring.length;
    S.avg.push([t, mean]);

    const F = S.flow;
    if (t >= F.lockUntil && Math.abs(mean) > TH) {
      fire(F, mean > 0 ? 1 : -1);
      F.lockUntil = t + LOCK;
      F.locks.push([t, t + LOCK]);
      flipF = true;
    }
  }

  const old = t - WINDOW - 0.5;
  while (S.samples.length && S.samples[0][0] < old) S.samples.shift();
  while (S.avg.length && S.avg[0][0] < old) S.avg.shift();
  [S.bare.turns, S.flow.turns].forEach((arr) => {
    while (arr.length && arr[0][0] < old) arr.shift();
  });
  while (S.flow.locks.length && S.flow.locks[0][1] < old) S.flow.locks.shift();
  return { flipB, flipF };
}

function draw(ctx, size, S, c) {
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const short = w < 420;
  const left = 44;
  const right = w - (short ? 78 : 118);
  const top = 12;
  const bottom = h - ROWS_H - 22;
  const X = (t) => right - ((S.t - t) / WINDOW) * (right - left);
  const Y = (deg) => top + ((YMAX - clamp(deg, -YMAX, YMAX)) / (2 * YMAX)) * (bottom - top);

  ctx.font = MONO(10);
  ctx.textBaseline = 'middle';

  // Plot ground, zero line and scale.
  ctx.fillStyle = rgba(c.ink, 0.04);
  ctx.fillRect(left, top, right - left, bottom - top);
  ctx.fillStyle = rgba(c.ink, 0.25);
  ctx.fillRect(left, Y(0), right - left, 1);
  ctx.fillStyle = c.ink3;
  [30, 0, -30].forEach((d) => ctx.fillText(`${d > 0 ? '+' : ''}${d}°`, 0, Y(d)));

  // While Flowsheet is locked, the plot is shaded behind the signal.
  S.flow.locks.forEach(([a, b]) => {
    const x0 = Math.max(left, X(a));
    const x1 = Math.min(right, X(b));
    if (x1 > x0) {
      ctx.fillStyle = rgba(c.accent, 0.07);
      ctx.fillRect(x0, top, x1 - x0, bottom - top);
    }
  });

  // Thresholds, one each way.
  [TH, -TH].forEach((deg) => {
    ctx.save();
    ctx.strokeStyle = rgba(c.ink, 0.7);
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(left, Math.round(Y(deg)) + 0.5);
    ctx.lineTo(right, Math.round(Y(deg)) + 0.5);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = c.ink2;
    const label = short ? `${deg > 0 ? '+' : '−'}${TH}°` : `${deg > 0 ? 'next' : 'back'} ${deg > 0 ? '+' : '−'}${TH}°`;
    ctx.fillText(label, right + 8, Y(deg));
  });

  const line = (pts, color, width) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach(([t, y], i) => {
      const x = Math.max(left, X(t));
      if (i === 0) ctx.moveTo(x, Y(y));
      else ctx.lineTo(x, Y(y));
    });
    ctx.stroke();
  };

  // Raw yaw, then the one-second mean that Flowsheet acts on.
  line(S.samples, rgba(c.ink, 0.55), 1.2);
  line(S.avg, c.accent, 2.2);
  if (S.samples.length) {
    ctx.fillStyle = c.ink;
    ctx.fillRect(right - 3, Y(S.y) - 3, 6, 6);
  }

  // Legend.
  const legend = [
    ['head yaw', rgba(c.ink, 0.55), 1.2],
    [short ? '1 s mean' : 'mean of the last second', c.accent, 2.2],
  ];
  let lx = left + 10;
  legend.forEach(([label, color, lw]) => {
    ctx.fillStyle = color;
    ctx.fillRect(lx, top + 12 - lw / 2, 14, lw);
    ctx.fillStyle = c.ink2;
    ctx.fillText(label, lx + 20, top + 12);
    lx += 20 + ctx.measureText(label).width + 18;
  });

  // Turn markers. An up tick is the next page, a down tick goes back.
  const rowY = [bottom + 20, bottom + 20 + 26];
  const rows = [
    [short ? 'bare' : 'bare threshold', S.bare.turns, rgba(c.ink, 0.85), c.ink2],
    ['Flowsheet', S.flow.turns, c.accent, c.accentInk],
  ];
  rows.forEach(([label, turns, color, text], r) => {
    ctx.fillStyle = rgba(c.ink, 0.15);
    ctx.fillRect(left, rowY[r], right - left, 1);
    ctx.fillStyle = text;
    ctx.fillText(label, right + 8, rowY[r]);
    if (r === 1) {
      S.flow.locks.forEach(([a, b]) => {
        const x0 = Math.max(left, X(a));
        const x1 = Math.min(right, X(b));
        if (x1 > x0) {
          ctx.fillStyle = rgba(c.accent, 0.22);
          ctx.fillRect(x0, rowY[r] - 3, x1 - x0, 6);
        }
      });
    }
    ctx.fillStyle = color;
    turns.forEach(([t, dir]) => {
      const x = X(t);
      if (x >= left) ctx.fillRect(x - 1, dir > 0 ? rowY[r] - 8 : rowY[r], 3, 8);
    });
  });
  ctx.fillStyle = c.ink3;
  ctx.fillText(short ? 'page turns' : 'page turns (shaded: Flowsheet ignoring the head)', left, rowY[0] - 11);
}

function Page({ label, page, count, flipKey, accent }) {
  return (
    <div className={accent ? 'page page--accent' : 'page'}>
      <div className="page__sheet" key={flipKey} data-flip={flipKey > 0 || undefined}>
        <svg viewBox="0 0 60 78" aria-hidden="true">
          {[0, 1, 2].map((sys) =>
            [0, 1, 2, 3, 4].map((l) => (
              <line key={`${sys}-${l}`} x1="6" x2="54" y1={12 + sys * 22 + l * 3} y2={12 + sys * 22 + l * 3} />
            )),
          )}
        </svg>
        <span className="page__n num">p. {page}</span>
      </div>
      <p className="page__label">{label}</p>
      <p className="page__count num">
        {count} {count === 1 ? 'turn' : 'turns'}
      </p>
    </div>
  );
}

const EMPTY = { b: 0, f: 0, pb: 1, pf: 1, fb: 0, ff: 0 };

export default function TriggerDemo() {
  const wrap = useRef(null);
  const canvas = useRef(null);
  const colors = useRef(null);
  const sim = useRef(makeSim());
  const [pages, setPages] = useState(EMPTY);
  const [yaw, setYaw] = useState(0);
  const inView = useInView(wrap, { rootMargin: '0px 0px -5% 0px' });
  const reduced = useReducedMotion();

  const render = () => {
    const s = size.current;
    if (!s.ctx) return;
    colors.current = colors.current || palette();
    draw(s.ctx, s, sim.current, colors.current);
  };
  const size = useCanvas(canvas, render);

  const [kick, setKick] = useState(0);
  const [paused, setPaused] = useState(false);
  // Still: no autoplay. The plot only moves while someone is steering it.
  const still = reduced || paused;

  const sync = (S, flips = { fb: 0, ff: 0 }) =>
    setPages({ b: S.bare.count, f: S.flow.count, pb: S.bare.page, pf: S.flow.page, ...flips });

  // Without autoplay, run the example once up front and hold its last frame.
  const prerun = (S) => {
    for (let i = 0; i < 60 * (SCRIPT_LEN - 0.3); i++) stepSim(S, 1 / 60);
  };

  useEffect(() => {
    if (!reduced) return;
    const S = sim.current;
    if (S.t === 0) prerun(S);
    sync(S);
    render();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  useFrame(inView && (!still || kick > 0) ? kick + 1 : 0, (now, dt) => {
    const S = sim.current;
    if (still && S.t - S.lastInput > IDLE_RESUME) return false;
    const { flipB, flipF } = stepSim(S, Math.min(dt, 50) / 1000);
    if (flipB || flipF) {
      setPages((p) => ({
        b: S.bare.count,
        f: S.flow.count,
        pb: S.bare.page,
        pf: S.flow.page,
        fb: flipB ? p.fb + 1 : p.fb,
        ff: flipF ? p.ff + 1 : p.ff,
      }));
    }
    render();
  });

  const input = (deg) => {
    const S = sim.current;
    S.manual = clamp(deg, -30, 30);
    S.lastInput = S.t;
    setYaw(Math.round(S.manual));
    if (still) setKick((k) => k + 1);
  };

  const onPointer = (e) => {
    if (e.pointerType === 'mouse' && e.buttons === 0 && e.type !== 'pointermove') return;
    const r = e.currentTarget.getBoundingClientRect();
    const plotBottom = r.height - ROWS_H - 22;
    const f = clamp((e.clientY - r.top - 12) / (plotBottom - 12), 0, 1);
    input(YMAX - f * 2 * YMAX);
  };

  const reset = () => {
    const S = makeSim();
    sim.current = S;
    if (still) prerun(S);
    sync(S);
    setYaw(0);
    render();
  };

  return (
    <figure className="fig trig" ref={wrap}>
      <div className="trig__grid">
        <div className="trig__plot">
          <canvas
            ref={canvas}
            className="trig__canvas"
            role="img"
            aria-label={`Live plot of head yaw and its one-second mean, with page-turn thresholds at plus and minus ${TH} degrees. A bare threshold turns on every crossing; Flowsheet turns when the mean crosses, then ignores the head for ${LOCK} seconds.`}
            onPointerMove={onPointer}
            onPointerDown={onPointer}
          />
        </div>
        <div className="trig__side">
          <div className="trig__pages">
            <Page label="Bare threshold" page={pages.pb} count={pages.b} flipKey={pages.fb} />
            <Page label="Flowsheet" page={pages.pf} count={pages.f} flipKey={pages.ff} accent />
          </div>
          <div className="trig__controls">
            <label className="trig__slider">
              <span>Head yaw</span>
              <input
                type="range"
                min="-30"
                max="30"
                step="1"
                value={yaw}
                onChange={(e) => input(Number(e.target.value))}
                aria-valuetext={`${yaw} degrees`}
              />
              <span className="num">{yaw > 0 ? `+${yaw}` : yaw}°</span>
            </label>
            <div className="trig__buttons">
              <button type="button" className="btn btn--line btn--sm" onClick={reset}>
                Restart the example
              </button>
              {reduced ? null : (
                <button
                  type="button"
                  className="btn btn--line btn--sm"
                  aria-pressed={paused}
                  onClick={() => setPaused((v) => !v)}
                >
                  {paused ? 'Play' : 'Pause'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      <figcaption className="figcap">
        <b>Fig. 7</b> Move over the plot, drag the slider or use the arrow keys to turn the head.
        Left alone, it plays an example: one deliberate turn, a sway near the threshold, then a quick
        glance. The rules are Flowsheet&rsquo;s own ({TH}°, a {flow.windowS}-second mean read{' '}
        {HZ} times a second, a {LOCK}-second lockout); the head motion is simulated.
      </figcaption>
    </figure>
  );
}
