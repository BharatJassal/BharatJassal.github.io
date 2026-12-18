import { engine, engineDetail, routes } from '../content.js';
import { fmt } from '../lib/math.js';
import Counter from './Counter.jsx';
import EngineScene from './EngineScene.jsx';
import EngineRail from './EngineRail.jsx';
import SpeedBars from './figures/SpeedBars.jsx';
import GqaFigure from './figures/GqaFigure.jsx';
import GemvFigure from './figures/GemvFigure.jsx';
import KernelBars from './figures/KernelBars.jsx';
import ProfilerFigure from './figures/ProfilerFigure.jsx';
import ServingFigure from './figures/ServingFigure.jsx';
import './engine.css';
import './figures/figures.css';

// The engine on the home page: the result first, then one chapter for each step that got there.
// Most chapters pin under the nav while the reader scrolls, and the scroll drives the figure.
// The full write-up lives on the experience page.

const CHAPTERS = [
  { id: 'speed', n: '00', label: 'Speed' },
  { id: 'correctness', n: '01', label: 'Correctness' },
  { id: 'quantization', n: '02', label: 'Quantization' },
  { id: 'profiling', n: '03', label: 'Profiling' },
  { id: 'serving', n: '04', label: 'Serving' },
];

const pplDelta = ((engineDetail.pplInt8 / engineDetail.pplFp32 - 1) * 100).toFixed(2);

function Step({ id, n, label, title, wide, figure, extra, children }) {
  return (
    <article
      className={wide ? 'chapter chapter--wide wrap' : 'chapter wrap'}
      id={id}
      aria-labelledby={`${id}-title`}
    >
      <div className="chapter__text">
        <p className="kicker chapter__kicker">
          <span className="num">{n}</span> {label}
        </p>
        <h3 className="h3" id={`${id}-title`}>
          {title}
        </h3>
        <p className="chapter__line">{children}</p>
        {extra}
      </div>
      <div className="chapter__fig">{figure}</div>
    </article>
  );
}

export default function Engine() {
  const caseStudy = `${routes.experience}#engine`;

  return (
    <section id="engine" className="engine" aria-labelledby="engine-title">
      <EngineRail chapters={CHAPTERS} />

      <div className="wrap engine__open">
        <p className="kicker engine__kicker">
          <span className="num">01</span> Case study
          <span className="sep" aria-hidden="true">
            /
          </span>
          June to November 2026
        </p>

        <div className="engine__hero">
          <div className="engine__big">
            <Counter value={engine.tokPerSec} className="engine__num display" />
            <p className="engine__unit">tokens per second</p>
            <p className="engine__ctx">
              Qwen2.5-0.5B
              <br />
              INT8 weights, batch 1
              <br />
              one GTX 1080 Ti
            </p>
          </div>
          <div className="engine__intro">
            <h2 className="h2" id="engine-title">
              An LLM inference engine, written from scratch.
            </h2>
            <p className="lede engine__lede">
              Model code in PyTorch, the hot paths in CUDA, served over HTTP with FastAPI.
            </p>
            <dl className="engine__facts">
              <div>
                <dt>Faster than llama.cpp Q8_0</dt>
                <dd className="num">{engine.vsLlamaCpp}×</dd>
              </div>
              <div>
                <dt>Faster than Hugging Face</dt>
                <dd className="num">{engine.vsHuggingFace}×</dd>
              </div>
              <div>
                <dt>Smaller weights, INT8</dt>
                <dd className="num">{engine.sizeReduction}×</dd>
              </div>
            </dl>
            <a className="link more engine__more" href={caseStudy}>
              Read the case study
            </a>
          </div>
        </div>
      </div>

      <EngineScene
        id="speed"
        n="00"
        label="Decode speed"
        title="One second on one GPU."
        line="Each mark is one generated token. The clock runs as you scroll."
        layout="stack"
        len={2.1}
        figure={(chan) => <SpeedBars chan={chan} />}
      />

      <EngineScene
        id="correctness"
        n="01"
        label="Correctness"
        title="Correct before fast."
        line={`Qwen2.5-0.5B, built from its published configuration. Its logits match Hugging Face to within ${engine.logitTolerance}.`}
        len={2}
        figure={(chan) => <GqaFigure chan={chan} />}
      />

      <Step
        id="quantization"
        wide
        n="02"
        label="Quantization"
        title="My first INT8 version was slower than FP32."
        extra={
          <dl className="qstats">
            <div>
              <dt>Weights</dt>
              <dd className="num">
                {fmt(engineDetail.modelMbFp32)} <span className="qstats__to">to</span>{' '}
                {fmt(engineDetail.modelMbInt8)} MB
              </dd>
            </div>
            <div>
              <dt>Perplexity</dt>
              <dd className="num">
                {engineDetail.pplFp32.toFixed(2)} <span className="qstats__to">to</span>{' '}
                {engineDetail.pplInt8.toFixed(2)}, +{pplDelta}%
              </dd>
            </div>
            <div>
              <dt>Best case vs cuBLAS FP32</dt>
              <dd className="num">{engine.gemvVsCublas}× faster</dd>
            </div>
          </dl>
        }
        figure={
          <>
            <GemvFigure />
            <KernelBars />
          </>
        }
      >
        PyTorch dequantized the weights back to floating point first. A CUDA kernel that reads INT8
        directly runs up to {engine.gemvVsCublas}× faster than cuBLAS FP32.
      </Step>

      <ProfilerFigure />

      <EngineScene
        id="serving"
        n="04"
        label="Serving"
        title="Eight requests at once."
        line={`Continuous batching admits new requests between decode steps. Eight sent together all finish in ${engine.lastDoneBatched} s, against ${engine.lastDoneSerial} s through a serial queue.`}
        len={2.2}
        figure={(chan) => <ServingFigure chan={chan} />}
      />

      <div className="wrap engine__end">
        <p>Everything above runs on one consumer GPU from 2017.</p>
        <a className="btn btn--line" href={caseStudy}>
          Read the case study
        </a>
      </div>
    </section>
  );
}
