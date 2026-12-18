import { useEffect, useMemo, useRef, useState } from 'react';
import { useCanvas, useFrame, useReducedMotion } from '../../lib/hooks.js';
import { useScrollScene, scrollForProgress, viewportHeight } from '../../lib/scroll.js';
import { lerp, span, easeInOutCubic, fmt } from '../../lib/math.js';
import { engine } from '../../content.js';
import { buildModel, KIND, T_BEFORE, T_AFTER, BUSY_BEFORE_PCT, BUSY_AFTER_PCT } from './profilerModel.js';
import { rgba, palette, MONO } from './color.js';

const WINDOW_MS = 20; // main timeline window
const ZOOM_MS = 0.3; // magnified slice
const ZOOM_LAYER = 5;

// Where each state sits along the pinned scroll (0..1).
const FUSE = [0.16, 0.4];
const GRAPH = [0.5, 0.82];
const STEP_AT = [0.06, 0.45, 0.93];

const STEPS = [
  {
    key: 'before',
    title: 'Before',
    text: (
      <>
        nvprof showed about <b>1,100 kernel launches</b> for every decoded token. Each kernel is
        tiny and the CPU issues them one at a time, so the GPU spends most of the token waiting:{' '}
        <b>idle 80% of the time</b>.
      </>
    ),
  },
  {
    key: 'fuse',
    title: 'Fuse',
    text: (
      <>
        RMSNorm, RoPE and SiLU each ran as a string of small elementwise kernels. Fusing each into
        one kernel takes a token from about 1,100 kernels down to <b>393</b>.
      </>
    ),
  },
  {
    key: 'graph',
    title: 'Graph',
    text: (
      <>
        Each token is captured once as a <b>CUDA graph</b> and replayed: the CPU submits all 393
        kernels with one launch and the GPU runs them back to back. With both changes, INT8 decode
        went from <b>53 to 285 tok/s</b>, 5.3× faster.
      </>
    ),
  },
];

// What each state reports, as a function of the two transitions. The end states are measured.
// Fusion on its own was never benchmarked, so its speed is not shown; the GPU-busy figure only
// moves once the graph replaces the launches.
function readout(a, eb) {
  const kernels = Math.round(lerp(engine.kernelsBefore, engine.kernelsAfter, a));
  const launches = eb > 0 ? Math.max(1, Math.round(Math.exp(lerp(Math.log(engine.kernelsAfter), 0, eb)))) : kernels;
  const approx = kernels === engine.kernelsBefore ? '\u2248' : '';
  let tok;
  let note = false;
  if (eb > 0) tok = String(Math.round(lerp(engine.tokPerSecBefore, engine.tokPerSec, eb)));
  else if (a > 0.02) {
    tok = 'not measured alone';
    note = true;
  } else tok = String(engine.tokPerSecBefore);
  const busy = Math.round(lerp(BUSY_BEFORE_PCT, BUSY_AFTER_PCT, eb));
  return {
    k: approx + fmt(kernels),
    l: (launches === kernels ? approx : '') + fmt(launches),
    t: tok,
    note,
    busy,
  };
}
const READ0 = readout(0, 0);

function stepFor(p) {
  if (p < FUSE[0]) return 0;
  if (p < GRAPH[0]) return 1;
  return 2;
}

function lanes(ctx, m, st, o, c) {
  const { a, eb } = st;
  const T = lerp(T_BEFORE, T_AFTER, eb);
  const ppm = o.w / o.span;
  const X = (ms) => o.x + (ms - o.t0) * ppm;
  const end = o.t0 + o.span;
  const cpuY = o.y;
  const gpuY = o.y + o.cpuH + o.gap;

  ctx.fillStyle = rgba(c.ink, 0.04);
  ctx.fillRect(o.x, cpuY, o.w, o.cpuH);
  ctx.fillRect(o.x, gpuY, o.w, o.gpuH);

  const gemv = rgba(c.ink, 0.92);
  const small = rgba(c.ink, 0.5);
  const launch = rgba(c.ink2, 0.6);

  ctx.save();
  ctx.beginPath();
  ctx.rect(o.x, o.y - 2, o.w, o.cpuH + o.gap + o.gpuH + 4);
  ctx.clip();

  for (let tok = 0; tok < 16; tok++) {
    const base = tok * T;
    if (base > end) break;

    if (o.tokenLabels && base >= o.t0) {
      const tx = X(base);
      ctx.fillStyle = rgba(c.ink, 0.28);
      ctx.fillRect(tx, cpuY - 6, 1, o.cpuH + o.gap + o.gpuH + 6);
    }

    // Host lane: one tick per launch, collapsing into a single graph launch.
    if (eb < 0.99) {
      ctx.fillStyle = launch;
      for (let i = 0; i < m.nK; i++) {
        const gi = m.kGroup[i];
        let x0 = m.kStart[i];
        let alpha = 1 - eb;
        if (m.gFused[gi] && !m.kLead[i]) {
          alpha *= 1 - a;
          if (alpha < 0.02) continue;
          x0 = lerp(x0, m.kStart[m.gFirst[gi]], a);
        }
        x0 *= 1 - eb;
        const ms = base + x0 - 0.004;
        if (ms < o.t0) continue;
        if (ms > end) break;
        ctx.globalAlpha = alpha;
        ctx.fillRect(X(ms), cpuY + 2, o.tickW, o.cpuH - 4);
      }
      ctx.globalAlpha = 1;
    }
    if (eb > 0.01 && base >= o.t0) {
      ctx.fillStyle = rgba(c.accent, eb);
      ctx.fillRect(X(base), cpuY, 2, o.cpuH);
    }

    // GPU lane.
    for (let i = 0; i < m.nK; i++) {
      const gi = m.kGroup[i];
      const kind = m.kKind[i];
      let x0 = m.kStart[i];
      let d = m.kDur[i];
      let alpha = 1;
      const fusable = m.gFused[gi] === 1;
      if (fusable) {
        if (m.kLead[i]) {
          d = lerp(d, m.gDur[gi], a);
        } else {
          alpha = 1 - a;
          if (alpha < 0.02) continue;
          x0 = lerp(x0, m.kStart[m.gFirst[gi]], a);
          d *= 1 - a;
        }
      }
      if (eb > 0) {
        x0 = lerp(x0, m.gAfter[gi], eb);
        d = lerp(d, m.gDurAfter[gi], eb);
      }
      const ms = base + x0;
      if (ms + d < o.t0) continue;
      if (ms > end) break;
      const px = X(ms);
      const pw = Math.max(d * ppm, o.minW);
      if (kind === KIND.GEMV || kind === KIND.HEAD) {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = gemv;
        ctx.fillRect(px, gpuY, pw, o.gpuH);
      } else if (!fusable) {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = small;
        ctx.fillRect(px, gpuY + o.gpuH * 0.3, pw, o.gpuH * 0.7);
      } else {
        const hy = gpuY + o.gpuH * lerp(0.3, 0.12, a);
        const hh = o.gpuH - (hy - gpuY);
        if (a < 1) {
          ctx.globalAlpha = alpha * (1 - a);
          ctx.fillStyle = small;
          ctx.fillRect(px, hy, pw, hh);
        }
        if (a > 0) {
          ctx.globalAlpha = alpha * a;
          ctx.fillStyle = c.accent;
          ctx.fillRect(px, hy, pw, hh);
        }
      }
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // Token labels above the lanes.
  if (o.tokenLabels) {
    ctx.font = MONO(10);
    ctx.fillStyle = c.ink3;
    ctx.textBaseline = 'alphabetic';
    for (let tok = 0; tok < 16; tok++) {
      const base = tok * T;
      if (base > end - 0.6) break;
      const label = `token ${tok + 1}`;
      if (X(base) + 4 + ctx.measureText(label).width > o.x + o.w) break;
      ctx.fillText(label, X(base) + 4, cpuY - 9);
    }
  }
  return { X, cpuY, gpuY };
}

function draw(ctx, size, m, st, c, narrow) {
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const labelW = narrow ? 34 : 46;
  const x = labelW;
  const tw = w - labelW;
  const mainY = 24;
  const cpuH = narrow ? 14 : 18;
  const gpuH = Math.round(Math.max(36, h * 0.2));
  const gap = 5;
  const mainBottom = mainY + cpuH + gap + gpuH;

  const zoomY = mainBottom + Math.round(Math.max(52, h * 0.22)) + 16;
  const zCpuH = narrow ? 12 : 14;
  const zGpuH = Math.max(32, h - zoomY - zCpuH - gap - 26);

  const eb = easeInOutCubic(st.b);
  const s = { a: st.a, eb };

  ctx.font = MONO(10);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = c.ink3;
  ctx.fillText('host', 0, mainY + cpuH / 2);
  ctx.fillText('GPU', 0, mainY + cpuH + gap + gpuH / 2);

  lanes(ctx, m, s, { x, y: mainY, w: tw, cpuH, gpuH, gap, t0: 0, span: WINDOW_MS, tokenLabels: true, tickW: 0.75, minW: 0 }, c);

  // Time axis.
  ctx.fillStyle = c.ink3;
  ctx.font = MONO(10);
  ctx.textBaseline = 'top';
  for (let ms = 0; ms <= WINDOW_MS; ms += 5) {
    const tx = x + (ms / WINDOW_MS) * tw;
    ctx.fillStyle = rgba(c.ink, 0.35);
    ctx.fillRect(Math.min(tx, x + tw - 1), mainBottom + 3, 1, 5);
    ctx.fillStyle = c.ink3;
    ctx.textAlign = ms === 0 ? 'left' : ms === WINDOW_MS ? 'right' : 'center';
    ctx.fillText(ms === WINDOW_MS ? `${ms} ms` : String(ms), tx, mainBottom + 11);
  }
  ctx.textAlign = 'left';

  // Zoom lens over layer 6 of the first token.
  const lk = m.layerKernel[ZOOM_LAYER];
  const lg = m.layerGroup[ZOOM_LAYER];
  const z0 = lerp(m.kStart[lk], m.gAfter[lg], eb) - 0.006;
  const lx0 = x + (z0 / WINDOW_MS) * tw;
  const lx1 = x + ((z0 + ZOOM_MS) / WINDOW_MS) * tw;
  ctx.strokeStyle = rgba(c.ink, 0.75);
  ctx.lineWidth = 1;
  ctx.strokeRect(Math.round(lx0) + 0.5, mainY - 3.5, Math.max(3, Math.round(lx1 - lx0)), cpuH + gap + gpuH + 7);
  ctx.strokeStyle = rgba(c.ink, 0.25);
  ctx.beginPath();
  ctx.moveTo(Math.round(lx0) + 0.5, mainBottom + 4);
  ctx.lineTo(x + 0.5, zoomY - 16);
  ctx.moveTo(Math.round(lx0) + Math.max(3, Math.round(lx1 - lx0)) + 0.5, mainBottom + 4);
  ctx.lineTo(x + tw - 0.5, zoomY - 16);
  ctx.stroke();

  ctx.font = MONO(10);
  ctx.fillStyle = c.ink3;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`${ZOOM_MS} ms of layer ${ZOOM_LAYER + 1}, magnified`, x, zoomY - 5);

  ctx.textBaseline = 'middle';
  ctx.fillText('host', 0, zoomY + zCpuH / 2);
  ctx.fillText('GPU', 0, zoomY + zCpuH + gap + zGpuH / 2);
  lanes(ctx, m, s, { x, y: zoomY, w: tw, cpuH: zCpuH, gpuH: zGpuH, gap, t0: z0, span: ZOOM_MS, tokenLabels: false, tickW: 1, minW: 1 }, c);

  // Scale bar under the zoom.
  const sb = (0.05 / ZOOM_MS) * tw;
  const sy = zoomY + zCpuH + gap + zGpuH + 10;
  ctx.fillStyle = rgba(c.ink, 0.6);
  ctx.fillRect(x, sy, sb, 1);
  ctx.fillRect(x, sy - 3, 1, 7);
  ctx.fillRect(x + sb - 1, sy - 3, 1, 7);
  ctx.fillStyle = c.ink3;
  ctx.textBaseline = 'middle';
  ctx.fillText('50 µs', x + sb + 8, sy);
}

export default function ProfilerFigure() {
  const pin = useRef(null);
  const canvas = useRef(null);
  const stepsRef = useRef(null);
  const outK = useRef(null);
  const outL = useRef(null);
  const outT = useRef(null);
  const outB = useRef(null);
  const meter = useRef(null);
  const bar = useRef(null);
  const colors = useRef(null);
  const innerRef = useRef(null);
  const st = useRef({ a: 0, b: 0, p: 0 });
  const last = useRef({ step: -1 });
  const reduced = useReducedMotion();
  const model = useMemo(buildModel, []);

  const render = () => {
    const s = size.current;
    if (!s.ctx) return;
    colors.current = colors.current || palette();
    draw(s.ctx, s, model, st.current, colors.current, s.w < 560);

    const r = readout(st.current.a, easeInOutCubic(st.current.b));
    const L = last.current;
    if (r.k !== L.k) outK.current.textContent = L.k = r.k;
    if (r.l !== L.l) outL.current.textContent = L.l = r.l;
    if (r.t !== L.t) {
      outT.current.textContent = L.t = r.t;
      outT.current.toggleAttribute('data-note', r.note);
    }
    if (r.busy !== L.busy) {
      L.busy = r.busy;
      outB.current.textContent = `${r.busy}%`;
      meter.current.style.transform = `scaleX(${r.busy / 100})`;
    }
    if (bar.current) bar.current.style.transform = `scaleX(${st.current.p})`;

    const step = stepFor(st.current.p);
    if (step !== L.step) {
      L.step = step;
      stepsRef.current.querySelectorAll('[data-step]').forEach((el) => {
        const on = Number(el.dataset.step) === step;
        el.toggleAttribute('data-active', on);
        if (el.tagName === 'BUTTON') el.setAttribute('aria-pressed', String(on));
      });
    }
  };

  const setP = (p) => {
    st.current = { p, a: easeInOutCubic(span(p, ...FUSE)), b: span(p, ...GRAPH) };
    render();
  };

  const size = useCanvas(canvas, render);

  // Pinned mode: scroll drives the state. Flow mode (stage too short, or zoomed in): the buttons do.
  const [flow, setFlow] = useState(false);
  const flowRef = useRef(false);
  const scrollP = useRef(0);
  const tween = useRef(null);

  useScrollScene(
    pin,
    (p) => {
      scrollP.current = p;
      if (!flowRef.current) setP(p);
    },
    { range: 'pinNav', smooth: 150 },
  );

  useEffect(() => {
    const check = () => {
      const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 0;
      const need = innerRef.current.scrollHeight + 24;
      const vh = viewportHeight();
      const next = vh < 520 || need > vh - navH;
      if (next !== flowRef.current) {
        flowRef.current = next;
        tween.current = null;
        setFlow(next);
        setP(next ? STEP_AT[0] : scrollP.current);
      }
    };
    const ro = new ResizeObserver(check);
    ro.observe(innerRef.current);
    window.addEventListener('resize', check);
    check();
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', check);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Flow mode: animate between states when a button is pressed.
  useFrame(tween.current ? tween.current.id : 0, (now, dt, elapsed) => {
    const t = tween.current;
    if (!t || !flowRef.current) return false;
    const k = reduced ? 1 : Math.min(1, elapsed / 900);
    setP(lerp(t.from, t.to, easeInOutCubic(k)));
    if (k >= 1) {
      tween.current = null;
      return false;
    }
    return true;
  });
  const [, bump] = useState(0);

  const jump = (i) => {
    if (flowRef.current) {
      tween.current = { id: Date.now(), from: st.current.p, to: STEP_AT[i] };
      bump((n) => n + 1);
      return;
    }
    window.scrollTo({ top: scrollForProgress(pin.current, STEP_AT[i]), behavior: reduced ? 'auto' : 'smooth' });
  };

  return (
    <div className="prof" ref={pin} id="profiling" data-flow={flow || undefined}>
      <div className="prof__stage">
        <div
          className="wrap prof__inner"
          ref={(el) => {
            stepsRef.current = el;
            innerRef.current = el;
          }}
        >
          <div className="scene__bar prof__bar" aria-hidden="true">
            <i ref={bar} />
          </div>
          <header className="prof__head">
            <p className="kicker chapter__kicker">
              <span className="num">03</span> Profiling
            </p>
            <h3 className="h3">The GPU was idle 80% of every token.</h3>
          </header>

          <div className="prof__copy">
            {STEPS.map((s, i) => (
              <p key={s.key} className="prof__step" data-step={i} data-active={i === 0 || undefined}>
                {s.text}
              </p>
            ))}
          </div>

          <dl className="prof__out" aria-live="off">
            <div>
              <dt>Kernels per token</dt>
              <dd className="num" ref={outK}>
                {READ0.k}
              </dd>
            </div>
            <div>
              <dt>Host launches per token</dt>
              <dd className="num" ref={outL}>
                {READ0.l}
              </dd>
            </div>
            <div>
              <dt>Decode speed, tok/s</dt>
              <dd className="num" ref={outT}>
                {READ0.t}
              </dd>
            </div>
            <div className="prof__busy">
              <dt>GPU busy</dt>
              <dd className="num">
                <span ref={outB}>{READ0.busy}%</span>
                <span className="prof__meter" aria-hidden="true">
                  <i ref={meter} style={{ transform: `scaleX(${READ0.busy / 100})` }} />
                </span>
              </dd>
            </div>
          </dl>

          <figure className="fig prof__fig">
            <canvas
              ref={canvas}
              className="prof__canvas"
              role="img"
              aria-label="Timeline of one decoded token. Before: about 1,100 separately launched kernels with the GPU idle 80% of the time, 53 tokens per second. After fusing RMSNorm, RoPE and SiLU and replaying each token as one CUDA graph: 393 kernels from a single launch, the GPU idle 11% of the time, 285 tokens per second."
            />
            <div className="prof__foot">
              <div className="prof__controls" role="group" aria-label="Jump to a state">
                {STEPS.map((s, i) => (
                  <button
                    key={s.key}
                    type="button"
                    className="prof__btn"
                    data-step={i}
                    data-active={i === 0 || undefined}
                    aria-pressed={i === 0}
                    onClick={() => jump(i)}
                  >
                    <span className="num">{i + 1}</span> {s.title}
                  </button>
                ))}
              </div>
              <ul className="prof__legend" aria-hidden="true">
                <li>
                  <i className="lg lg--gemv" /> INT8 GEMV
                </li>
                <li>
                  <i className="lg lg--small" /> other kernels
                </li>
                <li>
                  <i className="lg lg--fused" /> fused RMSNorm, RoPE, SiLU
                </li>
                <li>
                  <i className="lg lg--launch" /> host launch
                </li>
              </ul>
            </div>
            <p className="prof__note">
              Illustrative layout, measured totals.
            </p>
            <figcaption className="figcap">
              <b>Fig. 4</b> One decode step on a 20 ms window, then 0.3 ms of it magnified. Kernel
              counts, idle time and tokens per second match the measurements; where each kernel
              sits is illustrative. The two changes are applied one after the other for clarity,
              and the speedup was measured with both.
            </figcaption>
          </figure>
        </div>
      </div>
    </div>
  );
}
