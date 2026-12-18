import { useLayoutEffect, useRef, useState } from 'react';
import { engine, engineDetail as ed, flow } from '../content.js';
import { useInView } from '../lib/hooks.js';
import { fmt } from '../lib/math.js';

// Inline figures for the write-ups on the experience page. They are light on purpose: SVG and
// CSS, no canvas, and the only motion is a short settle when a figure first comes into view.
// Every value is read from content.js; anything drawn rather than measured says so in its caption.

function Cap({ n, children }) {
  return (
    <figcaption className="figcap">
      <b>Fig. {n}</b> {children}
    </figcaption>
  );
}

function useWidth(ref) {
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    setW(Math.round(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

/* Before and after ------------------------------------------------------------------------------
   One row per measurement: a hollow mark where it started, a filled mark where it ended, and the
   distance between them. Rows use their own scale from zero unless `log` gives a shared one. */

const log10 = Math.log10;

export function Shift({ n, title, rows, log, caption }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, rootMargin: '0px 0px -12% 0px' });

  const pos = (v, row) => {
    if (log) {
      const [a, b] = log.range;
      return Math.min(1, Math.max(0, (log10(v) - log10(a)) / (log10(b) - log10(a))));
    }
    return v / (Math.max(row.before, row.after) * 1.06);
  };

  return (
    <figure className="shift" ref={ref} data-in={inView || undefined}>
      {title ? <p className="shift__title">{title}</p> : null}
      <div className="shift__rows">
        {rows.map((r) => {
          const xb = pos(r.before, r);
          const xa = pos(r.after, r);
          const f = r.format || ((v) => fmt(v));
          return (
            <div className="shift__row" key={r.label}>
              <p className="shift__label">{r.label}</p>
              <div className="shift__track" aria-hidden="true">
                {log
                  ? log.ticks.map((t) => (
                      <span key={t} className="shift__grid" style={{ '--x': pos(t) }} />
                    ))
                  : null}
                {log && log.ref ? (
                  <span className="shift__ref" style={{ '--x': pos(log.ref.at) }} />
                ) : null}
                <span
                  className="shift__line"
                  style={{ '--a': Math.min(xa, xb), '--b': Math.max(xa, xb) }}
                  data-dir={xa < xb ? 'down' : 'up'}
                />
                <span className="shift__dot shift__dot--before" style={{ '--x': xb }} />
                <span className="shift__dot shift__dot--after" style={{ '--x': xa, '--x0': xb }} />
              </div>
              <p className="shift__vals num">
                <span>{f(r.before)}</span>
                <span className="shift__to">to</span>
                <b>{f(r.after)}</b>
              </p>
            </div>
          );
        })}
        {log ? (
          <div className="shift__row shift__row--axis" aria-hidden="true">
            <span />
            <div className="shift__axis">
              {log.ticks.map((t) => (
                <span key={t} className="num" style={{ '--x': pos(t) }}>
                  {log.tick(t)}
                </span>
              ))}
              {log.ref ? (
                <span className="shift__reflabel" style={{ '--x': pos(log.ref.at) }}>
                  {log.ref.label}
                </span>
              ) : null}
            </div>
            <span />
          </div>
        ) : null}
      </div>
      <p className="shift__key" aria-hidden="true">
        <span className="shift__k shift__k--before" />
        before
        <span className="shift__k shift__k--after" />
        after
        {log ? null : <span className="shift__keynote">each row on its own scale, from zero</span>}
      </p>
      <Cap n={n}>{caption}</Cap>
    </figure>
  );
}

/* The weights, drawn to area -------------------------------------------------------------------- */

export function FigBytes({ n }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, rootMargin: '0px 0px -12% 0px' });
  const side = Math.sqrt(ed.modelMbInt8 / ed.modelMbFp32);
  return (
    <figure className="bytes" ref={ref} data-in={inView || undefined}>
      <div className="bytes__plot">
        <div className="bytes__sq bytes__sq--fp32" role="img" aria-label={`FP32 weights, ${fmt(ed.modelMbFp32, 2)} MB, against INT8 weights, ${fmt(ed.modelMbInt8, 2)} MB, drawn to area`}>
          <span className="bytes__tag" aria-hidden="true">
            FP32
            <span className="num">{fmt(ed.modelMbFp32, 2)} MB</span>
          </span>
          <span className="bytes__sq bytes__sq--int8" style={{ '--s': side }} aria-hidden="true">
            <span className="bytes__tag">
              INT8
              <span className="num">{fmt(ed.modelMbInt8, 2)} MB</span>
            </span>
          </span>
        </div>
      </div>
      <dl className="bytes__notes">
        <div>
          <dt>Weights on disk</dt>
          <dd className="num">
            {engine.sizeReduction}
            <span className="x">×</span> smaller
          </dd>
        </div>
        <div>
          <dt>Perplexity, FP32</dt>
          <dd className="num">{ed.pplFp32}</dd>
        </div>
        <div>
          <dt>Perplexity, INT8</dt>
          <dd className="num">{ed.pplInt8}</dd>
        </div>
        <div>
          <dt>Change</dt>
          <dd className="num">{engine.perplexityDelta}</dd>
        </div>
      </dl>
      <Cap n={n}>
        The model&rsquo;s weights in FP32 and in INT8 with one FP32 scale per row, drawn to area.
        Perplexity is measured on 1,024 tokens of <i>Pride and Prejudice</i>.
      </Cap>
    </figure>
  );
}

/* Flowsheet's trigger, as a schematic ------------------------------------------------------------
   The head movement is drawn, not recorded. The rule applied to it is Flowsheet's: readings at
   flow.hz, a flow.windowS mean, a flow.thresholdDeg threshold and a flow.cooldownS lockout. */

const T_END = 10;
const Y_MAX = 30;
const smooth = (x) => x * x * (3 - 2 * x);
function bump(t, a, b, c, d, peak) {
  if (t <= a || t >= d) return 0;
  if (t < b) return peak * smooth((t - a) / (b - a));
  if (t <= c) return peak;
  return peak * (1 - smooth((t - c) / (d - c)));
}
// A deliberate turn held for two seconds, then a quick glance well after the lockout.
const yaw = (t) => bump(t, 1.0, 1.25, 3.0, 3.25, 25) + bump(t, 7.9, 8.0, 8.2, 8.3, 25);

function simulate() {
  const per = Math.round(flow.windowS * flow.hz);
  const pts = [];
  for (let k = 0; k <= T_END * flow.hz; k++) {
    const t = k / flow.hz;
    pts.push({ t, y: yaw(t) });
  }
  const mean = [];
  let turn = null;
  for (let k = per - 1; k < pts.length; k++) {
    let s = 0;
    for (let j = k - per + 1; j <= k; j++) s += pts[j].y;
    const m = s / per;
    mean.push({ t: pts[k].t, y: m });
    if (turn === null && m >= flow.thresholdDeg) turn = pts[k].t;
  }
  // The bare-threshold crossing during the glance, which Flowsheet ignores.
  const glance = pts.find((p) => p.t > 7 && p.y >= flow.thresholdDeg);
  const glancePeak = Math.max(...mean.filter((p) => p.t > 7).map((p) => p.y));
  return { pts, mean, turn, glance, glancePeak };
}
const SIM = simulate();

export function FigTrigger({ n }) {
  const box = useRef(null);
  const w = useWidth(box);
  const narrow = w < 560;
  const H = narrow ? 230 : 270;
  const m = { l: narrow ? 34 : 44, r: 8, t: 40, b: 30 };
  const iw = Math.max(1, w - m.l - m.r);
  const ih = H - m.t - m.b;
  const x = (t) => m.l + (t / T_END) * iw;
  const y = (v) => m.t + ih - (v / Y_MAX) * ih;
  const th = flow.thresholdDeg;
  const path = SIM.mean.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.y).toFixed(1)}`).join('');
  const lockA = SIM.turn;
  const lockB = Math.min(T_END, SIM.turn + flow.cooldownS);
  const ticks = [];
  for (let t = 0; t <= T_END; t += narrow ? 2 : 1) ticks.push(t);

  return (
    <figure className="trig">
      <p className="trig__key" aria-hidden="true">
        <span className="trig__k trig__k--dot" />
        head yaw, {flow.hz} readings a second
        <span className="trig__k trig__k--line" />
        {flow.windowS} s mean
        <span className="trig__k trig__k--lock" />
        lockout
      </p>
      <div className="trig__plot" ref={box}>
        {w ? (
          <svg
            width={w}
            height={H}
            viewBox={`0 0 ${w} ${H}`}
            role="img"
            aria-label={`Schematic: a head turn past ${th} degrees held for two seconds turns the page once the one-second mean passes ${th} degrees, about ${fmt(SIM.turn - 1.25, 2)} seconds after the head arrives. A ${flow.cooldownS} second lockout follows. A later quick glance also passes ${th} degrees, but its one-second mean peaks near ${Math.round(SIM.glancePeak)} degrees, so nothing happens.`}
          >
            <defs>
              <pattern id="trig-hatch" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(-45)">
                <line x1="0" y1="0" x2="0" y2="6" className="trig__hatch" />
              </pattern>
            </defs>

            <rect x={x(lockA)} y={m.t} width={x(lockB) - x(lockA)} height={ih} fill="url(#trig-hatch)" className="trig__lock" />
            <text x={x(lockA) + 6} y={m.t + 14} className="trig__t trig__t--muted">
              {narrow ? `${flow.cooldownS} s lockout` : `${flow.cooldownS} s lockout: the head is ignored`}
            </text>

            {[0, 10, 20, 30].map((v) => (
              <g key={v}>
                <line x1={m.l} x2={m.l + iw} y1={y(v)} y2={y(v)} className={v ? 'trig__grid' : 'trig__base'} />
                <text x={m.l - 8} y={y(v) + 4} textAnchor="end" className="trig__t trig__t--axis">
                  {v}°
                </text>
              </g>
            ))}
            <line x1={m.l} x2={m.l + iw} y1={y(th)} y2={y(th)} className="trig__th" />
            <text x={m.l + iw} y={y(th) - 6} textAnchor="end" className="trig__t trig__t--muted">
              threshold {th}°
            </text>

            {SIM.pts.map((p) => (
              <rect
                key={p.t}
                x={x(p.t) - (narrow ? 1.5 : 1.75)}
                y={y(p.y) - (narrow ? 1.5 : 1.75)}
                width={narrow ? 3 : 3.5}
                height={narrow ? 3 : 3.5}
                className="trig__dot"
              />
            ))}
            <path d={path} className="trig__mean" />

            <line x1={x(SIM.turn)} x2={x(SIM.turn)} y1={m.t - 18} y2={m.t + ih} className="trig__turn" />
            <text x={x(SIM.turn) - 6} y={m.t - 24} textAnchor="end" className="trig__t trig__t--accent">
              page turns
            </text>

            {SIM.glance ? (
              <g>
                <rect x={x(SIM.glance.t) - 3.5} y={y(SIM.glance.y) - 3.5} width="7" height="7" className="trig__bare" />
                <text x={x(SIM.glance.t) - 10} y={y(SIM.glance.y) + 2} textAnchor="end" className="trig__t trig__t--muted">
                  {narrow ? 'bare threshold' : 'a bare threshold turns here'}
                </text>
              </g>
            ) : null}

            {ticks.map((t) => (
              <text key={t} x={x(t)} y={H - 8} textAnchor="middle" className="trig__t trig__t--axis">
                {t === 0 ? '0 s' : t}
              </text>
            ))}
          </svg>
        ) : null}
      </div>
      <Cap n={n}>
        A schematic: the head movement is drawn, not recorded. The rule is Flowsheet&rsquo;s. The
        page turns once the {flow.windowS} s mean passes {th}°, about {fmt(SIM.turn - 1.25, 2)} s
        after the head gets there. The glance at 8 s crosses {th}° too, but its mean peaks near{' '}
        {Math.round(SIM.glancePeak)}°, so the page stays.
      </Cap>
    </figure>
  );
}
