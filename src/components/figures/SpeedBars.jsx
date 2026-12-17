import { useRef } from 'react';
import { engine } from '../../content.js';
import { useInView } from '../../lib/hooks.js';
import { fmt } from '../../lib/math.js';

// Relative decode speed on the same GPU. Only 285 tok/s is a direct measurement;
// the other two rows are that number divided by the measured ratios, and say so.
const rows = [
  {
    name: 'This engine',
    note: 'INT8 weights',
    rate: engine.tokPerSec,
    label: `${engine.tokPerSec} tok/s`,
    ratio: 'measured',
    mine: true,
  },
  {
    name: 'llama.cpp',
    note: 'Q8_0',
    rate: engine.tokPerSec / engine.vsLlamaCpp,
    label: `≈ ${fmt(engine.tokPerSec / engine.vsLlamaCpp)} tok/s`,
    ratio: `${engine.vsLlamaCpp}× slower`,
  },
  {
    name: 'Hugging Face',
    note: 'Transformers',
    rate: engine.tokPerSec / engine.vsHuggingFace,
    label: `≈ ${fmt(engine.tokPerSec / engine.vsHuggingFace)} tok/s`,
    ratio: `${engine.vsHuggingFace}× slower`,
  },
];

export default function SpeedBars() {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, rootMargin: '0px 0px -18% 0px' });

  return (
    <figure className="fig speed" ref={ref} data-in={inView || undefined}>
      <div className="speed__head">
        <span className="kicker">Decode speed, batch 1, same GTX 1080 Ti</span>
      </div>
      <ol className="speed__rows">
        {rows.map((r, i) => (
          <li key={r.name} className={r.mine ? 'speed__row is-mine' : 'speed__row'}>
            <span className="speed__name">
              {r.name} <span className="speed__note">{r.note}</span>
            </span>
            <span className="speed__track" aria-hidden="true">
              <span
                className="speed__bar"
                style={{ '--w': r.rate / engine.tokPerSec, '--i': i }}
              />
            </span>
            <span className="speed__val num">{r.label}</span>
            <span className="speed__ratio">{r.ratio}</span>
          </li>
        ))}
      </ol>
      <figcaption className="figcap">
        <b>Fig. 1</b> Tokens per second while decoding. 285 tok/s is measured; the llama.cpp and
        Hugging Face rows are 285 divided by the measured 1.4× and 4× ratios, so read them as
        approximate.
      </figcaption>
    </figure>
  );
}
