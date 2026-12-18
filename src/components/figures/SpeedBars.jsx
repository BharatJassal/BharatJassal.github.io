import { useRef } from 'react';
import { engineDetail } from '../../content.js';
import { useCanvas } from '../../lib/hooks.js';
import { span, fmt } from '../../lib/math.js';
import { useProgress } from '../EngineScene.jsx';
import { rgba, palette } from './color.js';

// One second of decoding on the same GTX 1080 Ti, drawn one mark per generated token.
// Every rate is a measurement from the engine's README: same chat prompt, 300 greedy tokens,
// batch 1, median of 3 runs. Scroll scrubs the clock from 0 to 1 s, so the density of each
// strip is the speed.
const rows = engineDetail.baselines.map(([name, rate, mine]) => {
  const [who, how] = name.split(', ');
  return { who, how, rate, mine: Boolean(mine) };
});
const best = rows[0].rate;

// Scroll window inside the scene where the clock runs.
const T0 = 0.06;
const T1 = 0.88;

function drawTrack(ctx, size, t, rate, mine, c) {
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = rgba(c.ink, 0.055);
  ctx.fillRect(0, 0, w, h);

  const n = Math.floor(t * rate + 1e-6);
  const pitch = w / rate;
  const mw = Math.max(1, Math.min(2, pitch * 0.42));
  const snap = (x) => Math.round(x * dpr) / dpr;
  ctx.fillStyle = mine ? c.accent : rgba(c.ink, 0.62);
  for (let k = 1; k <= n; k++) {
    ctx.fillRect(snap(k * pitch - mw), 0, mw, h);
  }
  // The clock hand, shared by every row.
  if (t > 0 && t < 1) {
    ctx.fillStyle = rgba(c.ink, 0.9);
    ctx.fillRect(snap(t * w), -1, 1, h + 2);
  }
}

function Track({ chan, row, onCount }) {
  const canvas = useRef(null);
  const colors = useRef(null);
  const t = useRef(0);
  const render = () => {
    const s = size.current;
    if (!s.ctx) return;
    colors.current = colors.current || palette();
    drawTrack(s.ctx, s, t.current, row.rate, row.mine, colors.current);
  };
  const size = useCanvas(canvas, render);
  useProgress(chan, canvas, (p) => {
    t.current = span(p, T0, T1);
    render();
    onCount(Math.floor(t.current * row.rate + 1e-6), t.current);
  }, 2600);
  return <canvas ref={canvas} className="race__canvas" />;
}

export default function SpeedBars({ chan }) {
  const counts = useRef([]);
  const clock = useRef(null);
  const lastT = useRef(-1);

  const onCount = (i) => (nTok, t) => {
    const el = counts.current[i];
    if (el) el.textContent = String(nTok);
    if (i === 0 && clock.current && t !== lastT.current) {
      lastT.current = t;
      clock.current.textContent = t.toFixed(3);
    }
  };

  return (
    <figure className="fig race">
      <div className="race__head">
        <span className="kicker">Tokens generated, batch 1, one GTX 1080 Ti</span>
        <span className="race__clock num" aria-hidden="true">
          t = <b ref={clock}>0.000</b> s
        </span>
      </div>
      <ol className="race__rows">
        {rows.map((r, i) => (
          <li key={`${r.who}${r.how}`} className={r.mine ? 'race__row is-mine' : 'race__row'}>
            <span className="race__name">
              {r.who} <span className="race__note">{r.how}</span>
            </span>
            <span className="race__track" aria-hidden="true">
              <Track chan={chan} row={r} onCount={onCount(i)} />
            </span>
            <span className="race__count num" aria-hidden="true">
              <b ref={(el) => (counts.current[i] = el)}>0</b>
            </span>
            <span className="race__rate num">
              {fmt(r.rate, 1)}
              <span className="race__unit"> tok/s</span>
            </span>
            <span className="race__x num">{r.mine ? 'measured' : `${(best / r.rate).toFixed(2)}× slower`}</span>
          </li>
        ))}
      </ol>
      <figcaption className="figcap">
        <b>Fig. 1</b> One mark per generated token across one second of wall time. All five rates
        are measured on the same GPU with the same chat prompt: 300 greedy tokens, one request,
        median of 3 runs.
      </figcaption>
    </figure>
  );
}
