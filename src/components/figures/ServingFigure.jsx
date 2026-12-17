import { useRef, useState } from 'react';
import { engine } from '../../content.js';
import { useFrame, useInView, useReducedMotion } from '../../lib/hooks.js';
import { clamp } from '../../lib/math.js';

// Schematic: eight identical requests arriving together. Only the two finish times are measured
// (6.8 s through a serial queue, 2.9 s with continuous batching); the caption says so.
const N = engine.concurrent;
const SERIAL = engine.lastDoneSerial;
const BATCH = engine.lastDoneBatched;
const TMAX = 7.2;
const EACH = SERIAL / N;
const PLAY_MS = 3600;

const VW = 640;
const X0 = 132;
const X1 = 624;
const X = (t) => X0 + (t / TMAX) * (X1 - X0);
const ROW = 13;
const BAR = 7;
const GA = 40;
const GB = 178;
const AXIS = 296;

export default function ServingFigure() {
  const wrap = useRef(null);
  const serial = useRef([]);
  const batched = useRef([]);
  const head = useRef(null);
  const headLabel = useRef(null);
  const endA = useRef(null);
  const endB = useRef(null);
  const [run, setRun] = useState(0);
  const seen = useInView(wrap, { once: true, rootMargin: '0px 0px -20% 0px' });
  const visible = useInView(wrap);
  const reduced = useReducedMotion();
  // Playback clock in ms; it only advances while the figure is on screen.
  const clock = useRef(0);
  const done = useRef(false);

  const paint = (t) => {
    for (let i = 0; i < N; i++) {
      const s = i * EACH;
      serial.current[i].setAttribute('width', Math.max(0, X(clamp(t - s, 0, EACH)) - X0).toFixed(2));
      batched.current[i].setAttribute('width', Math.max(0, X(clamp(t, 0, BATCH)) - X0).toFixed(2));
    }
    head.current.setAttribute('transform', `translate(${X(Math.min(t, TMAX)).toFixed(2)} 0)`);
    headLabel.current.textContent = `${Math.min(t, TMAX).toFixed(1)} s`;
    const late = t > TMAX * 0.82;
    headLabel.current.setAttribute('x', late ? '-5' : '5');
    headLabel.current.setAttribute('text-anchor', late ? 'end' : 'start');
    head.current.style.opacity = t >= TMAX ? 0 : 1;
    endA.current.style.opacity = t >= SERIAL ? 1 : 0;
    endB.current.style.opacity = t >= BATCH ? 1 : 0;
  };

  // `run` restarts playback: useFrame restarts whenever its first argument changes.
  useFrame(seen && visible ? run + 1 : 0, (now, dt) => {
    if (done.current) return false;
    clock.current += dt;
    const t = reduced ? TMAX : (clock.current / PLAY_MS) * TMAX;
    paint(t);
    if (t >= TMAX) {
      done.current = true;
      return false;
    }
    return true;
  });

  const replay = () => {
    clock.current = 0;
    done.current = false;
    setRun((r) => r + 1);
  };

  return (
    <figure className="fig serving" ref={wrap}>
      <svg
        className="serving__svg"
        viewBox={`0 0 ${VW} 318`}
        role="img"
        aria-label={`Schematic timeline of ${N} requests sent at once. Through a serial queue each waits for the one before it and the last finishes at ${SERIAL} seconds. With continuous batching they decode together and the last finishes at ${BATCH} seconds.`}
      >
        <text className="sv-title" x="0" y={GA - 18}>
          Serial queue
        </text>
        <text className="sv-title" x="0" y={GB - 18}>
          Continuous batching
        </text>

        {Array.from({ length: N }, (_, i) => {
          const y = GA + i * ROW;
          const s = i * EACH;
          return (
            <g key={`a${i}`}>
              <text className="sv-idx" x={X0 - 12} y={y + BAR - 0.5} textAnchor="end">
                {i + 1}
              </text>
              <line className="sv-wait" x1={X0} x2={X(s)} y1={y + BAR / 2} y2={y + BAR / 2} />
              <rect className="sv-slot" x={X(s)} y={y} width={X(s + EACH) - X(s)} height={BAR} />
              <rect
                className="sv-bar"
                ref={(el) => (serial.current[i] = el)}
                x={X(s)}
                y={y}
                width="0"
                height={BAR}
              />
            </g>
          );
        })}

        {Array.from({ length: N }, (_, i) => {
          const y = GB + i * ROW;
          return (
            <g key={`b${i}`}>
              <text className="sv-idx" x={X0 - 12} y={y + BAR - 0.5} textAnchor="end">
                {i + 1}
              </text>
              <rect className="sv-slot" x={X0} y={y} width={X(BATCH) - X0} height={BAR} />
              <rect
                className="sv-bar sv-bar--b"
                ref={(el) => (batched.current[i] = el)}
                x={X0}
                y={y}
                width="0"
                height={BAR}
              />
            </g>
          );
        })}

        <g ref={endA} className="sv-end" style={{ opacity: 0 }}>
          <line x1={X(SERIAL)} x2={X(SERIAL)} y1={GA - 8} y2={GA + N * ROW + 2} />
          <text x={X(SERIAL) - 6} y={GA - 8} textAnchor="end">
            last done {SERIAL} s
          </text>
        </g>
        <g ref={endB} className="sv-end sv-end--b" style={{ opacity: 0 }}>
          <line x1={X(BATCH)} x2={X(BATCH)} y1={GB - 8} y2={GB + N * ROW + 2} />
          <text x={X(BATCH) + 6} y={GB - 8}>
            last done {BATCH} s
          </text>
        </g>

        {Array.from({ length: 8 }, (_, s) => (
          <g key={`t${s}`} className="sv-axis">
            <line x1={X(s)} x2={X(s)} y1={AXIS - 4} y2={AXIS} />
            <text x={X(s)} y={AXIS + 14} textAnchor="middle">
              {s}
            </text>
          </g>
        ))}
        <line className="sv-axisline" x1={X0} x2={X1} y1={AXIS - 4} y2={AXIS - 4} />
        <g className="sv-axis">
          <text x={X1 + 5} y={AXIS + 14}>
            s
          </text>
        </g>

        <g ref={head} className="sv-head" transform={`translate(${X0} 0)`}>
          <line x1="0" x2="0" y1={GA - 30} y2={AXIS - 4} />
          <text ref={headLabel} x="5" y={GA - 30}>
            0.0 s
          </text>
        </g>
      </svg>
      <div className="serving__foot">
        <button type="button" className="btn btn--line btn--sm" onClick={replay}>
          Replay
        </button>
        <figcaption className="figcap">
          <b>Fig. 5</b> A schematic of the load test: eight requests sent at once, drawn with equal
          lengths for simplicity. Only the two finish times are measured: the last request done at{' '}
          {BATCH} s with continuous batching, against {SERIAL} s through a serial queue. Shown at 2×
          speed.
        </figcaption>
      </div>
    </figure>
  );
}
