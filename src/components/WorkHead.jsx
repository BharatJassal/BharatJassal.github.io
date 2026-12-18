import { useRef, useState } from 'react';
import { projects, engine, engineDetail, nephro, flow } from '../content.js';
import { useScrollScene } from '../lib/scroll.js';
import { useReducedMotion } from '../lib/hooks.js';
import { span, easeOutCubic } from '../lib/math.js';

// The top of the work section: the three projects as an index, each row a jump link.
// A month ruler above it shows when each one ran, and every row carries a small figure drawn
// from that project's own measured numbers. Scrolling the index into view draws the rules in.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ym = (s) => {
  const [y, m] = s.split('-').map(Number);
  return y * 12 + (m - 1);
};

// The ruler runs from the first project's first month to the last one's last month.
const R0 = Math.min(...projects.map((p) => ym(p.start)));
const R1 = Math.max(...projects.map((p) => ym(p.end))) + 1;
const at = (m) => ((m - R0) / (R1 - R0)) * 100;
const TICKS = Array.from({ length: R1 - R0 + 1 }, (_, i) => R0 + i);
const firstYear = Math.floor(R0 / 12);
const lastYear = Math.floor((R1 - 1) / 12);

// Small figures, one per project. All numbers come from content.js.
function EngineSpark() {
  const vals = engineDetail.climb.map((r) => r[1]);
  const max = Math.max(...vals);
  const w = 112;
  const h = 30;
  const step = w / vals.length;
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <line className="spark__base" x1="0" x2={w} y1={h - 0.5} y2={h - 0.5} />
      {vals.map((v, i) => {
        const bh = Math.max(1, (v / max) * (h - 2));
        return (
          <rect
            key={i}
            className={i === vals.length - 1 ? 'spark__bar spark__bar--v spark__bar--hot' : 'spark__bar spark__bar--v'}
            x={i * step + 1}
            y={h - bh}
            width={step - 4}
            height={bh}
            style={{ '--i': i }}
          />
        );
      })}
    </svg>
  );
}

function NephroSpark() {
  const w = 112;
  const max = nephro.meanErrBefore;
  const a = (nephro.meanErrBefore / max) * w;
  const b = Math.max(1.5, (nephro.meanErrAfter / max) * w);
  return (
    <svg className="spark" viewBox={`0 0 ${w} 30`} aria-hidden="true">
      <rect className="spark__bar" x="0" y="7" width={a} height="6" style={{ '--i': 0 }} />
      <rect className="spark__bar spark__bar--hot" x="0" y="19" width={b} height="6" style={{ '--i': 1 }} />
    </svg>
  );
}

function FlowSpark() {
  // A head turn past the threshold, then a sway that stays under it. Shape only; the
  // threshold line sits at Flowsheet's real angle on a ±30° scale.
  const w = 112;
  const h = 30;
  const Y = (deg) => h / 2 - (deg / 30) * (h / 2 - 1);
  const pts = [];
  for (let i = 0; i <= 56; i++) {
    const t = i / 56;
    const turn = 26 * Math.exp(-(((t - 0.25) / 0.08) ** 2));
    const sway = t > 0.55 ? 9 * Math.sin((t - 0.55) * 30) * Math.exp(-((t - 0.75) ** 2) * 18) : 0;
    pts.push(`${(t * w).toFixed(1)},${Y(turn + sway).toFixed(1)}`);
  }
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <line className="spark__th" x1="0" x2={w} y1={Y(flow.thresholdDeg)} y2={Y(flow.thresholdDeg)} />
      <line className="spark__th" x1="0" x2={w} y1={Y(-flow.thresholdDeg)} y2={Y(-flow.thresholdDeg)} />
      <polyline className="spark__line" points={pts.join(' ')} pathLength="1" />
    </svg>
  );
}

const ROWS = {
  engine: { spark: <EngineSpark />, metric: `${engine.tokPerSec} tok/s` },
  nephrorx: { spark: <NephroSpark />, metric: `${nephro.meanErrAfter}% error` },
  flowsheet: { spark: <FlowSpark />, metric: `±${flow.thresholdDeg}° trigger` },
};

export default function WorkHead() {
  const root = useRef(null);
  const [hot, setHot] = useState(null);
  const reduced = useReducedMotion();

  // Scroll progress drives a CSS variable; the rules, bars and sparks read it.
  useScrollScene(
    root,
    (p) => {
      const el = root.current;
      if (!el) return;
      const v = reduced ? 1 : easeOutCubic(span(p, 0.12, 0.62));
      el.style.setProperty('--wh', v.toFixed(4));
      el.toggleAttribute('data-drawn', v > 0.98);
    },
    { range: 'through', smooth: 90 },
  );

  return (
    <nav
      className="wrap workhead"
      aria-label="Projects on this page"
      ref={root}
      data-hot={hot || undefined}
      onPointerLeave={() => setHot(null)}
    >
      <div className="workhead__top">
        <p className="kicker workhead__label">Selected work</p>
        <p className="workhead__count">
          Three projects, {firstYear} to {lastYear}
        </p>
      </div>

      <div className="ruler" aria-hidden="true">
        <div className="ruler__track">
          {TICKS.map((m) => (
            <span
              key={m}
              className={m % 12 === 0 || m === R0 ? 'ruler__tick ruler__tick--year' : 'ruler__tick'}
              style={{ left: `${at(m)}%` }}
            >
              {m % 12 === 0 || m === R0 ? (
                <span className="ruler__label num">
                  {MONTHS[m % 12]} {Math.floor(m / 12)}
                </span>
              ) : null}
            </span>
          ))}
          {projects.map((p, i) => (
            <span
              key={p.id}
              className="ruler__span"
              data-id={p.id}
              data-on={hot === p.id || undefined}
              style={{
                left: `${at(ym(p.start))}%`,
                width: `calc(${(at(ym(p.end) + 1) - at(ym(p.start))).toFixed(3)}% * var(--wh))`,
                top: `${10 + i * 9}px`,
                '--i': i,
              }}
            >
              <span className="ruler__n num">{p.n}</span>
            </span>
          ))}
        </div>
      </div>

      <ol className="workhead__list">
        {projects.map((p, i) => (
          <li key={p.id} style={{ '--i': i }}>
            <a
              className="workhead__row"
              href={`#${p.id}`}
              data-on={hot === p.id || undefined}
              onPointerEnter={() => setHot(p.id)}
              onFocus={() => setHot(p.id)}
              onBlur={() => setHot(null)}
            >
              <span className="num workhead__n">{p.n}</span>
              <span className="workhead__name">{p.name}</span>
              <span className="workhead__kind">{p.kind}</span>
              <span className="workhead__spark">{ROWS[p.id]?.spark}</span>
              <span className="num workhead__metric">{ROWS[p.id]?.metric}</span>
              <span className="num workhead__year">{p.year}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
