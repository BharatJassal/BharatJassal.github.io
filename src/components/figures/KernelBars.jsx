import { useRef } from 'react';
import { engineDetail } from '../../content.js';
import { useReducedMotion } from '../../lib/hooks.js';
import { useScrollScene } from '../../lib/scroll.js';
import { span, easeOutCubic } from '../../lib/math.js';

// Microseconds per call on the 4864 x 896 gate/up projection, as measured for each kernel version.
// Bars grow as the figure scrolls up the screen; the values count with them.
const rows = engineDetail.kernel.map(([name, us, tag]) => {
  const [v, how] = name.includes(': ') ? name.split(': ') : [name, ''];
  return { v, how, us, ref: tag === 'ref' };
});
const MAX = Math.max(...rows.map((r) => r.us));
const cublas = rows.find((r) => r.ref).us;
const fastest = Math.min(...rows.filter((r) => !r.ref).map((r) => r.us));

export default function KernelBars() {
  const wrap = useRef(null);
  const bars = useRef([]);
  const vals = useRef([]);
  const note = useRef(null);
  const reduced = useReducedMotion();

  useScrollScene(
    wrap,
    (p) => {
      const q = reduced ? 1 : p;
      rows.forEach((r, i) => {
        const u = easeOutCubic(span(q, 0.14 + i * 0.05, 0.4 + i * 0.05));
        if (bars.current[i]) bars.current[i].style.transform = `scaleX(${(u * r.us) / MAX})`;
        if (vals.current[i]) vals.current[i].textContent = (r.us * u).toFixed(2);
      });
      if (note.current) note.current.style.opacity = String(span(q, 0.5, 0.6));
    },
    { range: 'through', smooth: 120 },
  );

  return (
    <figure className="fig kbars" ref={wrap}>
      <p className="kbars__head">
        <span className="kicker">Time per call, 4,864 × 896 INT8 GEMV</span>
        <span className="kbars__unit num">µs, lower is faster</span>
      </p>
      <ol className="kbars__rows">
        {rows.map((r, i) => (
          <li key={r.v} className={r.ref ? 'kbars__row is-ref' : r.us === fastest ? 'kbars__row is-best' : 'kbars__row'}>
            <span className="kbars__name">
              <span className="num">{r.v}</span> {r.how}
            </span>
            <span className="kbars__track" aria-hidden="true">
              <i ref={(el) => (bars.current[i] = el)} />
            </span>
            <span className="kbars__val num">
              <span aria-hidden="true" ref={(el) => (vals.current[i] = el)}>
                {r.us.toFixed(2)}
              </span>
              <span className="sr-only">{r.us.toFixed(2)} microseconds</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="kbars__note" ref={note}>
        v3 runs this matrix in <span className="num">{fastest}</span> µs against cuBLAS FP32&apos;s{' '}
        <span className="num">{cublas}</span>: <b className="num">{(cublas / fastest).toFixed(1)}×</b>{' '}
        faster.
      </p>
    </figure>
  );
}
