import { memo, useEffect, useRef, useState } from 'react';
import { flow } from '../../content.js';
import { useCanvas, useFrame, useInView, useReducedMotion } from '../../lib/hooks.js';
import { clamp, lerp, rng } from '../../lib/math.js';
import { rgba, palette, MONO } from './color.js';

// One head-yaw signal feeds two page-turn triggers at once. Both read it ten times a second,
// as Flowsheet's tracker does.
//   bare threshold: turns whenever the yaw itself crosses ±15°, and re-arms once it comes back
//   Flowsheet:      turns when the mean of the last second of readings passes ±15°, then
//                   ignores the head for 5 s (src/backend/faceTracking.js)
// The rules and numbers are Flowsheet's. The head motion is simulated, or steered by the reader:
// drag the head on the dial, move over the plot, use the slider, or tilt a phone.

const TH = flow.thresholdDeg;
const HZ = flow.hz;
const N_AVG = Math.round(flow.windowS * HZ);
const LOCK = flow.cooldownS;
const YMAX = 34;
const LIM = 30; // the reader can steer to ±30°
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
    mean: 0,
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

  let flipB = 0;
  let flipF = 0;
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
      flipB = 1;
    } else if (B.state === 0 && y < -TH) {
      B.state = -1;
      fire(B, -1);
      flipB = -1;
    } else if ((B.state === 1 && y < TH) || (B.state === -1 && y > -TH)) {
      B.state = 0;
    }

    S.ring.push(y);
    if (S.ring.length > N_AVG) S.ring.shift();
    const mean = S.ring.reduce((a, b) => a + b, 0) / S.ring.length;
    S.mean = mean;
    S.avg.push([t, mean]);

    const F = S.flow;
    if (t >= F.lockUntil && Math.abs(mean) > TH) {
      const dir = mean > 0 ? 1 : -1;
      fire(F, dir);
      F.lockUntil = t + LOCK;
      F.locks.push([t, t + LOCK]);
      flipF = dir;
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

// The ten-second trace: raw yaw, its one-second mean, the thresholds, and every page turn.
function drawPlot(ctx, size, S, c) {
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const short = w < 460;
  const left = 40;
  const right = w - (short ? 70 : 112);
  const top = 30;
  const bottom = h - ROWS_H - 22;
  const X = (t) => right - ((S.t - t) / WINDOW) * (right - left);
  const Y = (deg) => top + ((YMAX - clamp(deg, -YMAX, YMAX)) / (2 * YMAX)) * (bottom - top);

  ctx.font = MONO(10);
  ctx.textBaseline = 'middle';

  // The zones past each threshold, faintly, so the band the head has to leave is visible.
  ctx.fillStyle = rgba(c.ink, 0.045);
  ctx.fillRect(left, top, right - left, Y(TH) - top);
  ctx.fillRect(left, Y(-TH), right - left, bottom - Y(-TH));
  ctx.fillStyle = rgba(c.ink, 0.25);
  ctx.fillRect(left, Y(0), right - left, 1);
  ctx.fillStyle = c.ink3;
  [30, 0, -30].forEach((d) => ctx.fillText(`${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)}°`, 0, Y(d)));

  // Seconds, counting back from now.
  ctx.textAlign = 'center';
  for (let s = 0; s <= WINDOW; s += 2) {
    const x = right - (s / WINDOW) * (right - left);
    ctx.fillStyle = rgba(c.ink, 0.25);
    ctx.fillRect(Math.round(x), bottom, 1, 4);
  }
  ctx.textAlign = 'left';

  // While Flowsheet is locked, the plot is shaded behind the signal.
  S.flow.locks.forEach(([a, b]) => {
    const x0 = Math.max(left, X(a));
    const x1 = Math.min(right, X(b));
    if (x1 > x0) {
      ctx.fillStyle = rgba(c.accent, 0.07);
      ctx.fillRect(x0, top, x1 - x0, bottom - top);
    }
  });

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
    const sign = deg > 0 ? '+' : '−';
    const label = short ? `${sign}${TH}°` : `${deg > 0 ? 'next' : 'back'} ${sign}${TH}°`;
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

  line(S.samples, rgba(c.ink, 0.55), 1.2);
  line(S.avg, c.accent, 2.2);
  if (S.samples.length) {
    ctx.fillStyle = c.ink;
    ctx.fillRect(right - 3, Y(S.y) - 3, 6, 6);
  }

  // Legend, above the plot.
  const legend = [
    ['head yaw', rgba(c.ink, 0.55), 1.2],
    [short ? '1 s mean' : 'mean of the last second', c.accent, 2.2],
  ];
  let lx = left;
  legend.forEach(([label, color, lw]) => {
    ctx.fillStyle = color;
    ctx.fillRect(lx, 12 - lw / 2, 14, lw);
    ctx.fillStyle = c.ink2;
    ctx.fillText(label, lx + 20, 12);
    lx += 20 + ctx.measureText(label).width + 18;
  });

  // Turn markers. An up tick is the next page, a down tick goes back.
  const rowY = [bottom + 22, bottom + 22 + 26];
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
}

// The dial: the head seen from above. Its nose points along the raw yaw; the orange ray is the
// one-second mean. Past ±15° on either side is the zone that turns a page. While Flowsheet is
// locked, the ring around the head runs down the five seconds.
const DC = { x: 150, y: 150 };
const DR = 122;
const rad = (deg) => (deg * Math.PI) / 180;
const polar = (deg, r) => [DC.x + Math.sin(rad(deg)) * r, DC.y - Math.cos(rad(deg)) * r];
const arc = (a0, a1, r) => {
  const [x0, y0] = polar(a0, r);
  const [x1, y1] = polar(a1, r);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} ${a1 > a0 ? 1 : 0} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};
const wedge = (a0, a1, r0, r1) => {
  const [x0, y0] = polar(a0, r1);
  const [x1, y1] = polar(a1, r1);
  const [x2, y2] = polar(a1, r0);
  const [x3, y3] = polar(a0, r0);
  return `M${x0} ${y0}A${r1} ${r1} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 0 0 ${x3} ${y3}Z`;
};
const RING = 2 * Math.PI * 40;

function Dial({ refs, onAngle }) {
  const ticks = [];
  for (let d = -40; d <= 40; d += 5) {
    const long = d % 15 === 0;
    const [x0, y0] = polar(d, DR);
    const [x1, y1] = polar(d, DR - (long ? 10 : 5));
    ticks.push(<line key={d} x1={x0} y1={y0} x2={x1} y2={y1} className={long ? 'dial__tick dial__tick--l' : 'dial__tick'} />);
  }
  const bind = (k) => (el) => {
    refs.current[k] = el;
  };
  const [lx, ly] = polar(-TH, DR + 14);
  const [rx, ry] = polar(TH, DR + 14);

  const fromEvent = (e) => {
    const svg = e.currentTarget;
    const r = svg.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * 300;
    const sy = ((e.clientY - r.top) / r.height) * 176;
    const deg = (Math.atan2(sx - DC.x, DC.y - sy) * 180) / Math.PI;
    onAngle(clamp(deg, -LIM, LIM));
  };
  const onDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    fromEvent(e);
  };
  const onMove = (e) => {
    if (e.pointerType === 'mouse' || e.buttons) fromEvent(e);
  };

  return (
    <svg className="dial" viewBox="0 0 300 176" onPointerDown={onDown} onPointerMove={onMove} aria-hidden="true">
      <path className="dial__zone" d={wedge(TH, 42, 44, DR)} ref={bind('zoneR')} />
      <path className="dial__zone" d={wedge(-42, -TH, 44, DR)} ref={bind('zoneL')} />
      <path className="dial__track" d={arc(-42, 42, DR)} />
      {ticks}
      <line className="dial__th" x1={polar(TH, 44)[0]} y1={polar(TH, 44)[1]} x2={polar(TH, DR)[0]} y2={polar(TH, DR)[1]} />
      <line className="dial__th" x1={polar(-TH, 44)[0]} y1={polar(-TH, 44)[1]} x2={polar(-TH, DR)[0]} y2={polar(-TH, DR)[1]} />
      <text className="dial__lab" x={lx} y={ly} textAnchor="end">
        back
      </text>
      <text className="dial__lab" x={rx} y={ry} textAnchor="start">
        next
      </text>

      <line className="dial__mean" ref={bind('mean')} x1={DC.x} y1={DC.y - 44} x2={DC.x} y2={DC.y - DR + 2} />
      <line className="dial__raw" ref={bind('raw')} x1={DC.x} y1={DC.y - 44} x2={DC.x} y2={DC.y - DR + 14} />

      {/* Lockout ring: full when a page turns, empty when Flowsheet listens again. */}
      <circle className="dial__ring-bg" cx={DC.x} cy={DC.y} r="40" />
      <circle
        className="dial__ring"
        ref={bind('ring')}
        cx={DC.x}
        cy={DC.y}
        r="40"
        strokeDasharray={`0 ${RING}`}
        transform={`rotate(-90 ${DC.x} ${DC.y})`}
      />

      <g ref={bind('head')} className="dial__head">
        <circle cx={DC.x} cy={DC.y} r="26" />
        <path d={`M${DC.x - 7} ${DC.y - 24.5}L${DC.x} ${DC.y - 35}L${DC.x + 7} ${DC.y - 24.5}`} />
        <path d={`M${DC.x - 26} ${DC.y - 5}q-6 5 0 10M${DC.x + 26} ${DC.y - 5}q6 5 0 10`} />
      </g>
      <text className="dial__read" ref={bind('read')} x={DC.x} y={DC.y + 6} textAnchor="middle">
        0°
      </text>
    </svg>
  );
}

// A page of score: five-line staves, bar lines and a few notes, different on every page.
const Score = memo(function Score({ page }) {
  const r = rng(page * 7919 + 13);
  const systems = [];
  for (let s = 0; s < 5; s++) {
    const y0 = 11 + s * 13;
    const lines = [0, 1, 2, 3, 4].map((l) => <line key={l} x1="5" x2="55" y1={y0 + l * 1.6} y2={y0 + l * 1.6} />);
    const bars = [];
    const nb = 3 + Math.floor(r() * 2);
    for (let b = 1; b < nb; b++) {
      const x = 5 + (50 * b) / nb;
      bars.push(<line key={`b${b}`} className="score__bar" x1={x} x2={x} y1={y0} y2={y0 + 6.4} />);
    }
    const notes = [];
    let x = s === 0 ? 12 : 8;
    while (x < 53) {
      const pos = Math.floor(r() * 9) - 1;
      const y = y0 + 6.4 - pos * 0.8;
      notes.push(<ellipse key={`n${x}`} cx={x} cy={y} rx="1.05" ry="0.78" transform={`rotate(-22 ${x} ${y})`} />);
      notes.push(<line key={`s${x}`} className="score__stem" x1={x + 0.95} x2={x + 0.95} y1={y} y2={y - 4.6} />);
      x += 2.6 + r() * 3.4;
    }
    systems.push(
      <g key={s}>
        {lines}
        {bars}
        {notes}
      </g>,
    );
  }
  return (
    <svg className="score" viewBox="0 0 60 78" aria-hidden="true">
      {page === 1 ? <line className="score__title" x1="20" x2="40" y1="5.5" y2="5.5" /> : null}
      {systems}
    </svg>
  );
});

// One stand of music. A turn forward lifts the current page away to the left; a turn back
// brings the previous page in over it.
function Stand({ label, side, accent }) {
  const { page, count, flip, dir, from } = side;
  const forward = dir > 0;
  return (
    <div className={accent ? 'stand stand--accent' : 'stand'}>
      <div className="stand__sheet">
        <div className="stand__page">
          <Score page={forward || !flip ? page : from} />
          <span className="stand__n num">{forward || !flip ? page : from}</span>
        </div>
        {flip ? (
          <div key={flip} className={forward ? 'stand__leaf stand__leaf--out' : 'stand__leaf stand__leaf--in'}>
            <Score page={forward ? from : page} />
            <span className="stand__n num">{forward ? from : page}</span>
          </div>
        ) : null}
      </div>
      <p className="stand__label">{label}</p>
      <p className="stand__count num">
        p. {page}
        <span className="stand__sep" aria-hidden="true">
          /
        </span>
        {count} {count === 1 ? 'turn' : 'turns'}
      </p>
    </div>
  );
}

const side0 = { page: 1, count: 0, flip: 0, dir: 1, from: 1 };
const EMPTY = { b: side0, f: side0 };

// A turn back on page 1 counts, but there is no page to turn to.
const advance = (prev, sim, d) => {
  if (!d) return prev;
  if (sim.page === prev.page) return { ...prev, count: sim.count };
  return { page: sim.page, count: sim.count, flip: prev.flip + 1, dir: d, from: prev.page };
};

export default function TriggerDemo() {
  const wrap = useRef(null);
  const canvas = useRef(null);
  const colors = useRef(null);
  const dial = useRef({});
  const sim = useRef(makeSim());
  const [pages, setPages] = useState(EMPTY);
  const [yaw, setYaw] = useState(0);
  const [tilt, setTilt] = useState(null); // null: not offered, false: off, true: on
  const inView = useInView(wrap, { rootMargin: '0px 0px -5% 0px' });
  const reduced = useReducedMotion();

  const paintDial = (S) => {
    const d = dial.current;
    if (!d.head) return;
    const y = clamp(S.y, -40, 40);
    const m = clamp(S.mean, -40, 40);
    d.head.setAttribute('transform', `rotate(${y.toFixed(2)} ${DC.x} ${DC.y})`);
    d.raw.setAttribute('transform', `rotate(${y.toFixed(2)} ${DC.x} ${DC.y})`);
    d.mean.setAttribute('transform', `rotate(${m.toFixed(2)} ${DC.x} ${DC.y})`);
    d.read.textContent = `${y > 0.5 ? '+' : y < -0.5 ? '−' : ''}${Math.abs(Math.round(y))}°`;
    d.zoneR.toggleAttribute('data-on', S.mean > TH);
    d.zoneL.toggleAttribute('data-on', S.mean < -TH);
    const left = clamp((S.flow.lockUntil - S.t) / LOCK, 0, 1);
    d.ring.setAttribute('stroke-dasharray', `${(left * RING).toFixed(2)} ${RING}`);
  };

  const render = () => {
    const s = size.current;
    if (!s.ctx) return;
    colors.current = colors.current || palette();
    drawPlot(s.ctx, s, sim.current, colors.current);
    paintDial(sim.current);
  };
  const size = useCanvas(canvas, render);

  const [kick, setKick] = useState(0);
  const [paused, setPaused] = useState(false);
  // Still: no autoplay. The plot only moves while someone is steering it.
  const still = reduced || paused;

  const sync = (S) =>
    setPages({
      b: { ...side0, page: S.bare.page, count: S.bare.count },
      f: { ...side0, page: S.flow.page, count: S.flow.count },
    });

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
      setPages((p) => ({ b: advance(p.b, S.bare, flipB), f: advance(p.f, S.flow, flipF) }));
    }
    render();
  });

  const input = (deg) => {
    const S = sim.current;
    S.manual = clamp(deg, -LIM, LIM);
    S.lastInput = S.t;
    setYaw(Math.round(S.manual));
    if (still) setKick((k) => k + 1);
  };
  const inputRef = useRef(input);
  inputRef.current = input;

  const onPlot = (e) => {
    if (e.pointerType === 'mouse' && e.buttons === 0 && e.type !== 'pointermove') return;
    const r = e.currentTarget.getBoundingClientRect();
    const plotBottom = r.height - ROWS_H - 22;
    const f = clamp((e.clientY - r.top - 30) / (plotBottom - 30), 0, 1);
    input(YMAX - f * 2 * YMAX);
  };

  // Phones: offer to steer by tilting. iOS asks for permission first.
  useEffect(() => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return;
    if (window.matchMedia('(pointer: coarse)').matches) setTilt(false);
  }, []);
  useEffect(() => {
    if (!tilt) return undefined;
    const on = (e) => {
      if (e.gamma == null) return;
      inputRef.current(e.gamma * 1.2);
    };
    window.addEventListener('deviceorientation', on);
    return () => window.removeEventListener('deviceorientation', on);
  }, [tilt]);
  const toggleTilt = async () => {
    if (tilt) {
      setTilt(false);
      return;
    }
    const D = window.DeviceOrientationEvent;
    try {
      if (D && typeof D.requestPermission === 'function') {
        const res = await D.requestPermission();
        if (res !== 'granted') return;
      }
      setTilt(true);
    } catch {
      setTilt(null);
    }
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
        <div className="trig__top">
          <div className="trig__dial">
            <Dial refs={dial} onAngle={input} />
          </div>
          <div className="trig__stands">
            <Stand label="Bare threshold" side={pages.b} />
            <Stand label="Flowsheet" side={pages.f} accent />
          </div>
        </div>
        <div className="trig__plot">
          <canvas
            ref={canvas}
            className="trig__canvas"
            role="img"
            aria-label={`Live plot of head yaw and its one-second mean, with page-turn thresholds at plus and minus ${TH} degrees. A bare threshold turns on every crossing; Flowsheet turns when the mean crosses, then ignores the head for ${LOCK} seconds.`}
            onPointerMove={onPlot}
            onPointerDown={onPlot}
          />
        </div>
        <div className="trig__controls">
          <label className="trig__slider">
            <span>Head yaw</span>
            <input
              type="range"
              min={-LIM}
              max={LIM}
              step="1"
              value={yaw}
              onChange={(e) => input(Number(e.target.value))}
              aria-valuetext={`${yaw} degrees`}
            />
            <span className="num">{yaw > 0 ? `+${yaw}` : yaw < 0 ? `−${-yaw}` : yaw}°</span>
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
            {tilt === null ? null : (
              <button type="button" className="btn btn--line btn--sm" aria-pressed={tilt} onClick={toggleTilt}>
                {tilt ? 'Stop tilt' : 'Steer by tilting'}
              </button>
            )}
          </div>
        </div>
      </div>
      <figcaption className="figcap">
        <b>Fig. 7</b> Drag the head on the dial, move over the plot or use the slider to turn it.
        Left alone, it plays an example: one deliberate turn, a sway near the threshold, then a quick
        glance. The rules are Flowsheet&rsquo;s own ({TH}°, a {flow.windowS}-second mean read{' '}
        {HZ} times a second, a {LOCK}-second lockout, drawn as the ring); the head motion is
        simulated.
      </figcaption>
    </figure>
  );
}
