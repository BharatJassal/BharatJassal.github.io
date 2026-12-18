import { useRef } from 'react';
import { engine, qwen } from '../../content.js';
import { span, easeOutCubic, fmt } from '../../lib/math.js';
import { useProgress } from '../EngineScene.jsx';

// Grouped-query attention in Qwen2.5-0.5B: 14 query heads in two groups of seven,
// each group reading one shared key/value head. Geometry is computed, not hand-placed.
// The cache figures below are arithmetic on the published configuration.
const cfg = Object.fromEntries(qwen.map(([k, v]) => [k, Number(v.replace(/,/g, ''))]));
const Q = cfg['Query heads'];
const KV = cfg['Key/value heads'];
const GROUP = Q / KV;
const LAYERS = cfg.Layers;
const HEAD_DIM = cfg['Head dimension'];
// Keys and values, every layer, for one cached token.
const perToken = (heads) => heads * HEAD_DIM * 2 * LAYERS;
const CACHE_MHA = perToken(Q);
const CACHE_GQA = perToken(KV);

const SQ = 26;
const GAP = 8;
const GROUP_GAP = 44;
const X0 = 20;
const groupW = GROUP * SQ + (GROUP - 1) * GAP;
const W = X0 * 2 + groupW * 2 + GROUP_GAP;
const QY = 34;
const KVY = 168;
const KVW = 64;

const qx = (i) => {
  const g = Math.floor(i / GROUP);
  const j = i % GROUP;
  return X0 + g * (groupW + GROUP_GAP) + j * (SQ + GAP);
};
const kvx = (g) => X0 + g * (groupW + GROUP_GAP) + groupW / 2 - KVW / 2;

// Qwen2.5-0.5B's configuration as a two-column table. The experience page shows it in full.
export function SpecTable() {
  return (
    <dl className="spec">
      {qwen.map(([k, v]) => (
        <div className="spec__row" key={k}>
          <dt>{k}</dt>
          <dd className="num">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function GqaFigure({ chan }) {
  const ref = useRef(null);
  const lines = useRef([]);
  const heads = useRef([]);
  const kvs = useRef([]);
  const barA = useRef(null);
  const barB = useRef(null);
  const numA = useRef(null);
  const numB = useRef(null);
  const ratio = useRef(null);
  const logit = useRef(null);

  useProgress(chan, ref, (p) => {
    // 0 to 0.45: each query head lights and draws its line to the shared K/V head.
    for (let i = 0; i < Q; i++) {
      const u = easeOutCubic(span(p, 0.02 + i * 0.022, 0.16 + i * 0.022));
      const l = lines.current[i];
      if (l) l.style.strokeDashoffset = String(1 - u);
      const h = heads.current[i];
      if (h) h.toggleAttribute('data-on', u > 0.02);
    }
    for (let g = 0; g < KV; g++) {
      const k = kvs.current[g];
      if (k) k.style.opacity = String(0.25 + 0.75 * span(p, 0.1 + g * 0.15, 0.24 + g * 0.15));
    }
    // 0.45 to 0.8: the cache, with and without sharing.
    const a = easeOutCubic(span(p, 0.42, 0.66));
    const b = easeOutCubic(span(p, 0.52, 0.74));
    if (barA.current) barA.current.style.transform = `scaleX(${a})`;
    if (barB.current) barB.current.style.transform = `scaleX(${b / GROUP})`;
    if (numA.current) numA.current.textContent = fmt(Math.round(CACHE_MHA * a));
    if (numB.current) numB.current.textContent = fmt(Math.round(CACHE_GQA * b));
    if (ratio.current) ratio.current.style.opacity = String(span(p, 0.72, 0.8));
    if (logit.current) logit.current.style.opacity = String(span(p, 0.8, 0.9));
  });

  return (
    <figure className="fig gqa" ref={ref}>
      <svg
        className="gqa__svg"
        viewBox={`0 0 ${W} 230`}
        role="img"
        aria-label={`Diagram: ${Q} query heads in two groups of ${GROUP}. Each group shares one key and value head.`}
      >
        <text className="gqa__label" x={X0} y={18}>
          Query heads, {Q}
        </text>
        {Array.from({ length: Q }, (_, i) => {
          const g = Math.floor(i / GROUP);
          return (
            <line
              key={`l${i}`}
              ref={(el) => (lines.current[i] = el)}
              className="gqa__line"
              x1={qx(i) + SQ / 2}
              y1={QY + SQ}
              x2={kvx(g) + KVW / 2}
              y2={KVY}
              pathLength="1"
            />
          );
        })}
        {Array.from({ length: Q }, (_, i) => (
          <g key={`q${i}`} className="gqa__head" ref={(el) => (heads.current[i] = el)}>
            <rect className="gqa__q" x={qx(i)} y={QY} width={SQ} height={SQ} />
            <text className="gqa__idx" x={qx(i) + SQ / 2} y={QY + SQ / 2 + 4} textAnchor="middle">
              {i}
            </text>
          </g>
        ))}
        {Array.from({ length: KV }, (_, g) => (
          <g key={`kv${g}`} ref={(el) => (kvs.current[g] = el)}>
            <rect className="gqa__kv" x={kvx(g)} y={KVY} width={KVW} height={SQ} />
            <text className="gqa__kvtext" x={kvx(g) + KVW / 2} y={KVY + SQ / 2 + 4} textAnchor="middle">
              K/V {g}
            </text>
          </g>
        ))}
        <text className="gqa__label" x={X0} y={226}>
          Key/value heads, {KV}, shared by groups of {GROUP}
        </text>
      </svg>

      <div className="cache" aria-label="Values cached per token across all layers">
        <p className="cache__head">
          <span>Values cached per token, all {LAYERS} layers</span>
          <span className="cache__ratio num" ref={ratio}>
            {GROUP}× smaller
          </span>
        </p>
        <div className="cache__row">
          <span className="cache__name">One K/V head per query head</span>
          <span className="cache__track">
            <i className="cache__bar" ref={barA} />
          </span>
          <span className="cache__num num" ref={numA}>
            {fmt(CACHE_MHA)}
          </span>
        </div>
        <div className="cache__row is-mine">
          <span className="cache__name">Grouped, as in Qwen2.5</span>
          <span className="cache__track">
            <i className="cache__bar" ref={barB} />
          </span>
          <span className="cache__num num" ref={numB}>
            {fmt(CACHE_GQA)}
          </span>
        </div>
        <p className="cache__logit" ref={logit}>
          Logits match Hugging Face to within <span className="num">{engine.logitTolerance}</span>
        </p>
      </div>

      <figcaption className="figcap">
        <b>Fig. 2</b> Qwen2.5-0.5B as implemented. Cached values per token are {KV} heads × {HEAD_DIM}{' '}
        dimensions × keys and values × {LAYERS} layers, against {Q} heads without sharing.
      </figcaption>
    </figure>
  );
}
