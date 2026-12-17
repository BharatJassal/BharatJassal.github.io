import { engine, routes } from '../content.js';
import Counter from './Counter.jsx';
import SpeedBars from './figures/SpeedBars.jsx';
import GqaFigure from './figures/GqaFigure.jsx';
import GemvFigure from './figures/GemvFigure.jsx';
import ProfilerFigure from './figures/ProfilerFigure.jsx';
import ServingFigure from './figures/ServingFigure.jsx';
import './engine.css';
import './figures/figures.css';

// The engine on the home page: the result first, then one figure for each step that got there.
// Every step carries a title and a single line. The full write-up lives on the experience page.
function Step({ id, n, label, title, wide, figure, children }) {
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
      </div>
      <div className="chapter__fig">{figure}</div>
    </article>
  );
}

export default function Engine() {
  const caseStudy = `${routes.experience}#engine`;

  return (
    <section id="engine" className="engine" aria-labelledby="engine-title">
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
            <a className="link more engine__more" href={caseStudy}>
              Read the case study
            </a>
          </div>
        </div>

        <SpeedBars />
      </div>

      <Step id="correctness" n="01" label="Correctness" title="Correct before fast." figure={<GqaFigure />}>
        Qwen2.5-0.5B, built from its published configuration. Its logits match Hugging Face to
        within {engine.logitTolerance}.
      </Step>

      <Step
        id="quantization"
        wide
        n="02"
        label="Quantization"
        title="My first INT8 version was slower than FP32."
        figure={<GemvFigure />}
      >
        PyTorch dequantized the weights back to floating point first. A CUDA kernel that reads INT8
        directly runs up to {engine.gemvVsCublas}× faster than cuBLAS FP32.
      </Step>

      <ProfilerFigure />

      <Step id="serving" n="04" label="Serving" title="Eight requests at once." figure={<ServingFigure />}>
        Continuous batching admits new requests between decode steps. Eight sent together all finish
        in {engine.lastDoneBatched} s, against {engine.lastDoneSerial} s through a serial queue.
      </Step>

      <div className="wrap engine__end">
        <p>Everything above runs on one consumer GPU from 2017.</p>
        <a className="btn btn--line" href={caseStudy}>
          Read the case study
        </a>
      </div>
    </section>
  );
}
