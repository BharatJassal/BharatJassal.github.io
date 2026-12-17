import { useRef } from 'react';
import { useInView } from '../lib/hooks.js';
import { fmt } from '../lib/math.js';

// Tables for the write-ups. Numbers are set in mono; the row that is mine is in the accent.

// One value per row, with a bar for its size. `mark`: true for my result, 'ref' for a reference.
export function BarTable({ label, unit, rows, digits = 1, lower = false, caption }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, rootMargin: '0px 0px -10% 0px' });
  const max = Math.max(...rows.map((r) => r[1]));
  return (
    <figure className="bt" ref={ref} data-in={inView || undefined}>
      <table>
        <caption className="sr-only">{caption || label}</caption>
        <thead>
          <tr>
            <th scope="col">{label}</th>
            <th scope="col" className="bt__unit">
              {unit}
              {lower ? ', lower is better' : ''}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, v, mark], i) => (
            <tr key={name} data-mine={mark === true || undefined} data-ref={mark === 'ref' || undefined}>
              <th scope="row">{name}</th>
              <td>
                <span className="bt__cell">
                  <span className="bt__bar" aria-hidden="true">
                    <i style={{ '--w': v / max, '--i': i }} />
                  </span>
                  <span className="bt__v num">{fmt(v, digits)}</span>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {caption ? <figcaption className="figcap">{caption}</figcaption> : null}
    </figure>
  );
}

// A plain grid of values. `head` is the column titles; the first cell of each row is its label.
// `mark` is the index of the row to set in the accent.
export function DataTable({ head, rows, mark, caption }) {
  return (
    <figure className="dt">
      <table>
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={h} scope="col" className={i ? 'dt__n' : undefined}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r[0]} data-mine={i === mark || undefined}>
              <th scope="row">{r[0]}</th>
              {r.slice(1).map((c, j) => (
                <td key={j} className="dt__n num">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {caption ? <figcaption className="figcap">{caption}</figcaption> : null}
    </figure>
  );
}
