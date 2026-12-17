import { engine, engineDetail as ed, nephro, flow, projects, qwen } from '../content.js';
import { fmt } from '../lib/math.js';
import { fx } from './Times.jsx';
import { BarTable, DataTable } from './Tables.jsx';

// The three projects in full. Every number is read from content.js, which takes them from each
// project's README and benchmark files.

const P = Object.fromEntries(projects.map((p) => [p.id, p]));

function Case({ id, label, title, dek, facts, links, children }) {
  const p = P[id];
  return (
    <article className="case wrap" id={id} aria-labelledby={`${id}-case-title`}>
      <header className="case__head">
        <p className="kicker case__kicker">
          <span className="num">{p.n}</span> {label}
          <span className="sep" aria-hidden="true">
            /
          </span>
          {p.when}
        </p>
        <h2 className="case__title display" id={`${id}-case-title`}>
          {title}
        </h2>
        <p className="case__dek">{dek}</p>
      </header>

      <div className="case__grid">
        <aside className="case__meta" aria-label={`${title} at a glance`}>
          <dl>
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <ul className="case__links">
            {links.map(([text, href]) => (
              <li key={href}>
                <a className="link" href={href} target="_blank" rel="noopener">
                  {text}
                </a>
              </li>
            ))}
          </ul>
        </aside>
        <div className="case__body">{children}</div>
      </div>
    </article>
  );
}

function Sec({ title, children }) {
  return (
    <section className="case__sec">
      <h3 className="case__h">{title}</h3>
      {children}
    </section>
  );
}

/* 01 · The inference engine -------------------------------------------------------------------- */

export function CaseEngine() {
  return (
    <Case
      id="engine"
      label="Case study"
      title="LLM inference engine"
      dek={fx(
        `Qwen2.5-0.5B, written from scratch in PyTorch and CUDA. ${engine.tokPerSec} tokens a second on one GTX 1080 Ti, ${engine.vsLlamaCpp}× llama.cpp on the same card.`,
      )}
      facts={[
        ['Role', 'Solo project'],
        ['Stack', 'CUDA, C++, Python, PyTorch, FastAPI, Docker'],
        ['Hardware', 'GTX 1080 Ti, Pascal, 2017'],
        ['Result', `${engine.tokPerSec} tok/s at batch 1, ${engine.batchedTokPerSec} tok/s across ${engine.concurrent} requests`],
      ]}
      links={[['Source on GitHub', engine.repo]]}
    >
      <Sec title="What it is">
        <div className="prose">
          <p>
            An inference engine for Qwen2.5-0.5B-Instruct. It loads the raw safetensors weights and
            runs the model in PyTorch plus my own CUDA kernels, with no Hugging Face code in the model
            path. A FastAPI server streams tokens to a browser chat UI and batches requests that
            arrive together.
          </p>
        </div>
        <dl className="spec spec--light">
          {qwen.map(([k, v]) => (
            <div className="spec__row" key={k}>
              <dt>{k}</dt>
              <dd className="num">{v}</dd>
            </div>
          ))}
        </dl>
      </Sec>

      <Sec title="Correct before fast">
        <div className="prose">
          <p>
            I built the model one piece at a time from its published configuration: embeddings and
            RMSNorm, then rotary position embeddings, grouped-query attention with Qwen&rsquo;s
            biases on q, k and v, the SwiGLU MLP and a KV cache. Each piece was checked against Hugging
            Face with forward hooks before the next one started. The final logits match to within{' '}
            {engine.logitTolerance}.
          </p>
          <p>
            That set the rule for everything after: a speedup only counts if it decodes exactly the
            same tokens as the plain PyTorch path. The tests check this for the INT8 kernel, the fused
            kernels, CUDA graphs and batching.
          </p>
        </div>
        <DataTable
          caption="Correctness checks"
          head={['Check', 'Result']}
          rows={[
            ['Logits vs Hugging Face, FP32', 'max diff 6.1e-5'],
            ['KV cache vs no cache, 300 tokens', 'identical tokens'],
            ['INT8 kernel vs dequantize + matmul', 'rel. error 2.4e-7'],
            ['CUDA graph decode vs cached', 'identical tokens'],
            ['Batched requests vs one at a time', 'identical tokens'],
          ]}
        />
      </Sec>

      <Sec title="My first INT8 version was slower than FP32">
        <div className="prose">
          <p>
            Each weight row is stored as 8-bit integers with one FP32 scale. That took the model from{' '}
            {fmt(ed.modelMbFp32)} MB to {fmt(ed.modelMbInt8)} MB, and perplexity on 1,024 tokens of{' '}
            <i>Pride and Prejudice</i> moved from {ed.pplFp32} to {ed.pplInt8}, under 1%.
          </p>
          <p>
            It also made decoding slower. PyTorch has no INT8 matrix-vector product, so every call
            converted the weights back to FP32 first. Decoding one token is memory-bound, one
            matrix-vector product per projection, so the fix was a kernel that reads the INT8 weights
            directly and moves four times fewer bytes. Three versions got it there.
          </p>
        </div>
        <BarTable
          label="INT8 GEMV on the 4864×896 gate/up projection"
          unit="µs per call"
          lower
          digits={2}
          rows={ed.kernel.map(([n, v, m]) => [n, v, m === 'ref' ? 'ref' : n.startsWith('v3')])}
          caption={`The final kernel is up to ${engine.gemvVsCublas}× faster than cuBLAS FP32 across the model's shapes.`}
        />
      </Sec>

      <Sec title="Where the time actually went">
        <div className="prose">
          <p>
            A three-times-faster kernel barely moved end-to-end speed. Under nvprof the reason was
            plain: each token launched about {fmt(engine.kernelsBefore)} small kernels, and the GPU sat
            idle {engine.idleBefore}% of every step waiting for Python to launch the next one.
          </p>
          <p>
            I recorded one decode step as a CUDA graph and replayed it for every token. Graphs need
            fixed shapes and addresses, so the cache became a preallocated buffer written in place, the
            position and RoPE tables moved onto the GPU, and picking the token moved outside the
            graph. Idle time fell to {engine.idleAfter}%.
          </p>
          <p>
            The next profile showed small operations costing more than the matrix products. RMSNorm
            alone was about 294 kernels a step. I merged q, k, v into one matrix and gate, up into
            another, and wrote fused kernels for residual add with RMSNorm, for RoPE and for SiLU. A
            step went from {fmt(engine.kernelsBefore)} kernels to {engine.kernelsAfter}, and from{' '}
            {ed.stepMsBefore} ms to {ed.stepMsAfter} ms under the profiler.
          </p>
        </div>
        <BarTable
          label="Decode speed, one step at a time"
          unit="tok/s"
          rows={ed.climb.map(([n, v], i) => [n, v, i === ed.climb.length - 1])}
          caption="300 generated tokens, one request. Rows come from different sessions and can differ by a few percent, so the head-to-head below is the cleaner comparison."
        />
      </Sec>

      <Sec title="Against the baselines">
        <div className="prose">
          <p>
            Same chat prompt, 300 greedy tokens, one request, median of three, all on the same card.
            llama.cpp is far more general and faster at reading prompts; this is decode speed at batch
            one, where this engine is {engine.vsLlamaCpp}× faster. Hugging Face runs at the same speed
            in FP16 and FP32: its time goes to launching kernels, so halving the bytes it reads
            changes nothing.
          </p>
        </div>
        <BarTable
          label="Decode speed on a GTX 1080 Ti"
          unit="tok/s"
          rows={ed.baselines}
          caption="llama.cpp used its official CUDA build, Qwen's Q8_0 GGUF and flash attention."
        />
      </Sec>

      <Sec title="Serving several people at once">
        <div className="prose">
          <p>
            One background thread owns the GPU. Each request gets a slot in a preallocated KV cache,
            eight slots of 2,048 tokens, is prefilled alone, then joins the running batch at the next
            step. A step is one graph replay, captured at startup for 1, 2, 4 and 8 requests, and each
            request keeps its own temperature and top-p. The INT8 kernel reads each weight row once
            for up to eight inputs.
          </p>
          <p>
            At eight requests, INT8 throughput rises from {ed.serialAt8} tokens a second one at a time
            to {engine.batchedTokPerSec} batched. In an HTTP load test with eight clients firing at
            once, the last one finished in {engine.lastDoneBatched} s instead of {engine.lastDoneSerial}{' '}
            s through a serial queue.
          </p>
        </div>
      </Sec>

      <Sec title="What is left">
        <ul className="case__list">
          <li>
            Attention is now about a quarter of each step and runs over the whole preallocated cache.
            A fused decode-attention kernel would fix that, and with it the slow lone request in the
            batch engine.
          </li>
          <li>Picking the token on the CPU leaves 0.3 to 0.5 ms between steps.</li>
          <li>Speculative decoding with prompt lookup.</li>
        </ul>
      </Sec>
    </Case>
  );
}

/* 02 · NephroRx ---------------------------------------------------------------------------------- */

export function CaseNephro() {
  const p = (n) => `${n}%`;
  return (
    <Case
      id="nephrorx"
      label={`Hackathon, team of ${nephro.team}`}
      title="NephroRx"
      dek={`Total kidney volume from a CT or MRI segmentation, and the kidney as a 3D mesh you can turn in the browser. Built in ${nephro.days} days, then benchmarked and fixed.`}
      facts={[
        ['My part', 'Imaging pipeline and 3D viewer'],
        ['Team', 'Bharat Jassal, Ben Probert, Jasjeet Singh Soor'],
        ['Stack', 'Python, NumPy, scikit-image, trimesh, Flask, React, Three.js, Docker'],
        ['Result', `${p(nephro.meanErrAfter)} mean volume error on ${nephro.scans} public CT scans`],
      ]}
      links={[
        ['Source on GitHub', nephro.repo],
        ['Benchmark method', `${nephro.repo}/tree/main/bench`],
      ]}
    >
      <Sec title="What it does">
        <div className="prose">
          <p>
            You upload a kidney segmentation mask or a DICOM series. A Flask API converts DICOM to
            NIfTI, checks whether the input is already a label mask, meshes the kidney with marching
            cubes and computes its volume from the mesh. It also scores surface roughness, the surface
            area over that of a sphere of the same volume, and curvature variability. A React and
            Three.js viewer renders the mesh to rotate and inspect.
          </p>
          <p>
            I led the imaging pipeline and the 3D view: DICOM and NIfTI processing, marching-cubes
            meshing, the volume calculation and the Three.js kidney viewer. Ben built the surface
            metrics, the API and the results pages. Jasjeet built the landing page, the upload flow
            and the deployment.
          </p>
        </div>
      </Sec>

      <Sec title="Checking the number">
        <div className="prose">
          <p>
            A hackathon demo shows a volume. It does not show that the volume is right. So I measured
            it against the first {nephro.scans} cases of {nephro.dataset}, a public kidney-tumor CT
            dataset, using their expert masks. The reference is the standard one: voxel count times
            voxel volume. The benchmark imports the same function the API calls, so it tests the exact
            code that serves requests.
          </p>
          <p>
            The hackathon code was off by {p(nephro.meanErrBefore)} on average and{' '}
            {p(nephro.maxErrBefore)} at worst. One line was responsible for most of it.
          </p>
        </div>
        <DataTable
          caption={`Volume error on ${nephro.scans} ${nephro.dataset} scans`}
          head={['', 'Mean error', 'Median', 'Worst', 'Median time']}
          mark={1}
          rows={[
            ['Hackathon code', p(nephro.meanErrBefore), p(nephro.medianErrBefore), p(nephro.maxErrBefore), '0.50 s'],
            ['After the fix', p(nephro.meanErrAfter), p(nephro.medianErrAfter), p(nephro.maxErrAfter), `${nephro.medianSec} s`],
          ]}
        />
      </Sec>

      <Sec title="Three errors in one call">
        <ol className="case__list case__list--num">
          <li>
            <b>Skipped slices.</b> Marching cubes ran with a step of 2, which drops every other slice.
            On CT with 3 to 5 mm slices that loses up to 4.5% of the volume; five of the six worst
            cases had slices that thick.
          </li>
          <li>
            <b>Label values moved the surface.</b> The mask marks tumor as 2 and cyst as 3, so at those
            boundaries the 0.5 iso-surface sat closer to the background. That alone added 0.41% on
            average.
          </li>
          <li>
            <b>Open meshes.</b> A kidney touching the edge of the scan gives an open surface, which has
            no well-defined volume.
          </li>
        </ol>
        <div className="prose">
          <p>
            The fix binarizes the mask, pads it by one voxel and computes volume from a full-resolution
            mesh. The browser still gets the coarser mesh, so the viewer&rsquo;s payload stayed the
            same size. CI now reruns the check on a bundled scan and fails above 1%.
          </p>
        </div>
      </Sec>

      <Sec title="Limits">
        <div className="prose">
          <p>
            NephroRx is a hackathon prototype with no clinical approval. Only the kidney volume is
            benchmarked; the roughness and curvature scores and the filtration index the app shows are
            hackathon heuristics with no clinical validation. The benchmark starts from expert masks,
            so it measures only the geometry. How well a model finds the kidney in a raw scan is untested.
          </p>
        </div>
      </Sec>
    </Case>
  );
}

/* 03 · Flowsheet --------------------------------------------------------------------------------- */

export function CaseFlow() {
  return (
    <Case
      id="flowsheet"
      label="Web app"
      title="Flowsheet"
      dek="A sheet-music reader that turns the page when you turn your head, so your hands stay on the instrument."
      facts={[
        ['Stack', 'React, Vite, TensorFlow.js with BlazeFace, pdf.js'],
        ['Runs', 'In the browser, with no account; video and scores never leave the device'],
        ['Trigger', `${flow.windowS} s mean past ±${flow.thresholdDeg}°, then a ${flow.cooldownS} s lockout`],
      ]}
      links={[
        ['Try it live', flow.demo],
        ['Source on GitHub', flow.repo],
      ]}
    >
      <Sec title="Reading the head">
        <div className="prose">
          <p>
            Flowsheet opens the webcam at 640 by 480 and runs BlazeFace through TensorFlow.js on the
            WebGL backend. BlazeFace finds {flow.landmarks} facial landmarks; Flowsheet uses three, the
            two eyes and the tip of the nose.
          </p>
          <p>
            Yaw, how far the head is turned, comes from how far the nose sits from the midpoint between
            the eyes, divided by the distance between the eyes. Dividing keeps the number the same
            whether a player leans toward the camera or sits back.
          </p>
        </div>
      </Sec>

      <Sec title="Deciding when to turn">
        <div className="prose">
          <p>
            A bare threshold on that signal turns the page whenever a player glances at the conductor
            or sways with the music, and turns it again and again while the head is held.
          </p>
          <p>
            Flowsheet adds a reading to a one-second window {flow.hz} times a second. Once the
            window is full and its mean passes {flow.thresholdDeg}° one way, the page goes forward;
            the other way, it goes back. Then the trigger ignores the head for {flow.cooldownS}{' '}
            seconds. A glance too short to move a one-second mean past {flow.thresholdDeg}° does
            nothing, and a face that appears already turned has to hold it for a full second.
          </p>
          <p>
            The rules have costs, and the demo on the home page shows them: a turn lands about half a
            second after the head gets there, and two turns inside {flow.cooldownS} seconds need a hand.
          </p>
        </div>
      </Sec>

      <Sec title="Rebuilt to be tried in seconds">
        <div className="prose">
          <p>
            The first version made visitors create an account before they could see anything, and
            stored scores in a database nobody needed. In December 2026 I rebuilt it around the part
            worth showing. It opens on a built-in score drawn in SVG, so the camera is one press away.
            A PDF you open is read into the tab&rsquo;s memory with pdf.js; nothing is uploaded, and a
            refresh clears it.
          </p>
          <p>
            Beside the music, a metronome&rsquo;s pendulum follows the one-second mean, a faint needle
            follows the live reading, and a mirrored camera view marks the eyes, the nose and the
            offset that becomes the angle. TensorFlow.js and pdf.js load only when first needed, and
            the model&rsquo;s first, slow run happens while the app still says it is loading.
          </p>
        </div>
      </Sec>
    </Case>
  );
}
