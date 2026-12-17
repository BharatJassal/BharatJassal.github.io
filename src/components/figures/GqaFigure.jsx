import { useRef } from 'react';
import { qwen } from '../../content.js';
import { useInView } from '../../lib/hooks.js';

// Grouped-query attention in Qwen2.5-0.5B: 14 query heads in two groups of seven,
// each group reading one shared key/value head. Geometry is computed, not hand-placed.
const Q = 14;
const GROUP = 7;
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

export default function GqaFigure() {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, rootMargin: '0px 0px -15% 0px' });

  return (
    <figure className="fig gqa" ref={ref} data-in={inView || undefined}>
      <svg
          className="gqa__svg"
          viewBox={`0 0 ${W} 230`}
          role="img"
          aria-label="Diagram: 14 query heads in two groups of seven. Each group shares one key and value head."
        >
          <text className="gqa__label" x={X0} y={18}>
            Query heads, 14
          </text>
          {Array.from({ length: Q }, (_, i) => {
            const g = Math.floor(i / GROUP);
            const x1 = qx(i) + SQ / 2;
            const x2 = kvx(g) + KVW / 2;
            return (
              <line
                key={`l${i}`}
                className="gqa__line"
                x1={x1}
                y1={QY + SQ}
                x2={x2}
                y2={KVY}
                pathLength="1"
                style={{ '--i': i }}
              />
            );
          })}
          {Array.from({ length: Q }, (_, i) => (
            <g key={`q${i}`}>
              <rect className="gqa__q" x={qx(i)} y={QY} width={SQ} height={SQ} />
              <text className="gqa__idx" x={qx(i) + SQ / 2} y={QY + SQ / 2 + 4} textAnchor="middle">
                {i}
              </text>
            </g>
          ))}
          {[0, 1].map((g) => (
            <g key={`kv${g}`}>
              <rect className="gqa__kv" x={kvx(g)} y={KVY} width={KVW} height={SQ} />
              <text
                className="gqa__kvtext"
                x={kvx(g) + KVW / 2}
                y={KVY + SQ / 2 + 4}
                textAnchor="middle"
              >
                K/V {g}
              </text>
            </g>
          ))}
          <text className="gqa__label" x={X0} y={226}>
            Key/value heads, 2, shared by groups of 7
          </text>
      </svg>
      <figcaption className="figcap">
        <b>Fig. 2</b> Qwen2.5-0.5B as implemented. With grouped-query attention, the KV cache stores
        keys and values for 2 heads per layer instead of 14, a 7× saving on every cached token.
      </figcaption>
    </figure>
  );
}
