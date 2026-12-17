import { useEffect, useRef } from 'react';
import Nav from '../components/Nav.jsx';
import Contact from '../components/Contact.jsx';
import Counter from '../components/Counter.jsx';
import BookButton, { hasBooking } from '../components/Booking.jsx';
import { person, routes, engine, nephro, flow, projects, experience, education, resumeSkills } from '../content.js';
import { addScene } from '../lib/scroll.js';
import { useInView, useReducedMotion } from '../lib/hooks.js';
import '../components/resume.css';

// The resume as a page. Same facts as the rest of the site, read from content.js, laid out the way
// a printed resume is. It prints cleanly too, so "save as PDF" replaces a downloadable file, and it
// carries no phone number: visitors book a call or write instead.

const P = Object.fromEntries(projects.map((p) => [p.id, p]));
const [teaching, primetime] = experience;

// A figure inside a bullet. It counts up the first time it scrolls into view.
function N({ v, d = 0, pre = '', post = '' }) {
  return (
    <b className="rnum">
      {pre}
      <Counter value={v} digits={d} duration={1400} />
      {post}
    </b>
  );
}

// A section of the resume. Its top rule draws in when it arrives. With `rail`, a line beside the
// entries fills as you read down, and each entry is marked once the reading line passes it.
function Section({ id, label, rail, children }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, rootMargin: '0px 0px -12% 0px' });
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!rail || reduced) return undefined;
    const el = ref.current;
    const line = (top, vh) => top - vh * 0.62;
    const removers = [
      addScene(el, (v) => el.style.setProperty('--fill', v.toFixed(4)), {
        range: (top, h, vh) => [line(top, vh), line(top + h, vh)],
      }),
    ];
    el.querySelectorAll('.rentry').forEach((entry) => {
      removers.push(
        addScene(entry, (v) => entry.toggleAttribute('data-reached', v > 0), {
          range: (top, h, vh) => [line(top, vh) + 40, line(top, vh) + 41],
        }),
      );
    });
    return () => removers.forEach((r) => r());
  }, [rail, reduced]);

  return (
    <section
      className="rsec"
      id={id}
      ref={ref}
      data-in={inView || reduced || undefined}
      data-rail={rail || undefined}
      data-still={reduced || undefined}
      aria-labelledby={`${id}-h`}
    >
      <h2 className="kicker rsec__label" id={`${id}-h`}>
        {label}
      </h2>
      <div className="rsec__body">{children}</div>
    </section>
  );
}

function Entry({ title, sub, when, links, children }) {
  return (
    <article className="rentry">
      <p className="rentry__when">{when}</p>
      <div className="rentry__main">
        <h3 className="rentry__title">
          <span className="rentry__name">{title}</span>
        </h3>
        <p className="rentry__sub">{sub}</p>
        <ul className="rentry__points">{children}</ul>
        {links ? (
          <p className="rentry__links">
            {links.map(([text, href, print]) => (
              <a key={href} className="link" href={href} data-print={print || undefined}>
                {text}
              </a>
            ))}
          </p>
        ) : null}
      </div>
    </article>
  );
}

export default function Resume() {
  const print = () => window.print();

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Nav page="resume" />
      <main id="main" className="resume">
        <header className="wrap rhead" id="top">
          <p className="kicker rhead__kicker" data-intro style={{ '--d': 0 }}>
            Resume
            <span className="sep" aria-hidden="true">
              /
            </span>
            December 2026
          </p>
          <h1 className="rhead__name display">
            <span className="mask">
              <span data-intro style={{ '--d': 1 }}>
                Bharat
              </span>
            </span>{' '}
            <span className="mask">
              <span data-intro style={{ '--d': 2.2 }}>
                Jassal
              </span>
            </span>
          </h1>

          <div className="rhead__row">
            <p className="lede rhead__lede" data-intro style={{ '--d': 3.5 }}>
              Software Design at {person.school}, with a minor in mathematics. I build machine
              learning systems from the CUDA kernel up.
            </p>
            <div className="rhead__side" data-intro style={{ '--d': 4.5 }}>
              <ul className="rhead__contact">
                <li>{person.location}</li>
                <li>
                  <a className="link" href={`mailto:${person.email}`}>
                    {person.email}
                  </a>
                </li>
                <li>
                  <a className="link" href={person.github} target="_blank" rel="noopener">
                    {person.githubLabel}
                  </a>
                </li>
                <li>
                  <a className="link" href={person.linkedin} target="_blank" rel="noopener">
                    {person.linkedinLabel}
                  </a>
                </li>
              </ul>
              <div className="rhead__actions">
                {hasBooking() ? <BookButton className="btn" /> : null}
                <button type="button" className="btn btn--line" onClick={print}>
                  Print or save as PDF
                </button>
              </div>
              {person.availability ? (
                <p className="rhead__status">
                  <span className="rhead__dot" aria-hidden="true" />
                  {person.availability}
                </p>
              ) : null}
            </div>
          </div>
        </header>

        <div className="wrap rbody">
          <Section id="r-education" label="Education">
            <Entry
              title={education.school}
              sub={`${education.degree}, ${education.minor.toLowerCase()}. ${education.place}`}
              when={education.when}
            >
              <li>
                <N v={Number(education.gpa)} d={2} /> cumulative GPA out of {education.gpaScale},{' '}
                {education.honours}.
              </li>
              <li>Coursework: {education.coursework.join(', ')}.</li>
            </Entry>
          </Section>

          <Section id="r-skills" label="Skills">
            <dl className="rskills">
              {resumeSkills.map(([group, items]) => (
                <div key={group}>
                  <dt>{group}</dt>
                  <dd>{items.join(', ')}</dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section id="r-projects" label="Projects" rail>
            <Entry
              title="LLM inference engine"
              sub="CUDA, C++, Python, PyTorch, FastAPI, Docker"
              when={P.engine.when}
              links={[
                ['Case study', `${routes.experience}#engine`],
                ['Source', engine.repo, 'github.com/BharatJassal/Qwen_LLM_Inference'],
              ]}
            >
              <li>
                Implemented Qwen2.5-0.5B inference from scratch in PyTorch and CUDA (RoPE,
                grouped-query attention, SwiGLU, KV cache), matching Hugging Face logits to within{' '}
                {engine.logitTolerance}. Decodes <N v={engine.tokPerSec} /> tokens a second with INT8
                weights at batch 1 on a GTX 1080 Ti: <N v={engine.vsLlamaCpp} d={1} post="×" />{' '}
                llama.cpp (Q8_0) and <N v={engine.vsHuggingFace} post="×" /> Hugging Face on the same
                card.
              </li>
              <li>
                Wrote a CUDA INT8 matrix-vector kernel (a warp per row, vector loads, batch 1 to 8)
                after PyTorch&rsquo;s dequantization made INT8 slower than FP32. It runs up to{' '}
                <N v={engine.gemvVsCublas} d={1} post="×" /> faster than cuBLAS FP32, with the model{' '}
                {engine.sizeReduction}× smaller at under {engine.perplexityDelta} higher perplexity.
              </li>
              <li>
                Profiled with nvprof and found the GPU idle <N v={engine.idleBefore} post="%" /> of
                each token across about <N v={engine.kernelsBefore} /> kernel launches. Replaying each
                token as one CUDA graph and fusing RMSNorm, RoPE and SiLU (
                <N v={engine.kernelsAfter} /> kernels a token) took INT8 decode from{' '}
                {engine.tokPerSecBefore} to {engine.tokPerSec} tokens a second.
              </li>
              <li>
                Served it through FastAPI with token streaming and continuous batching over a slotted
                KV cache: <N v={engine.batchedTokPerSec} /> tokens a second across {engine.concurrent}{' '}
                concurrent requests. The last of {engine.concurrent} simultaneous requests finishes in{' '}
                {engine.lastDoneBatched} s, against {engine.lastDoneSerial} s through a serial queue.
              </li>
            </Entry>

            <Entry
              title="NephroRx"
              sub={`Python, NumPy, scikit-image, React, Three.js, Docker. ${nephro.days}-day hackathon, team of ${nephro.team}`}
              when={P.nephrorx.when}
              links={[
                ['Write-up', `${routes.experience}#nephrorx`],
                ['Source', nephro.repo, 'github.com/NephroRx/NephroRx'],
              ]}
            >
              <li>
                Led the imaging pipeline and 3D viewer: DICOM and NIfTI processing, marching-cubes
                meshing, total kidney volume from the mesh, and a React and Three.js kidney viewer.
              </li>
              <li>
                Benchmarked the volume against expert masks on <N v={nephro.scans} /> public{' '}
                {nephro.dataset} CT scans, traced three geometry errors to one marching-cubes call, and
                cut mean error from {nephro.meanErrBefore}% to <N v={nephro.meanErrAfter} d={3} post="%" />{' '}
                (worst case {nephro.maxErrBefore}% to {nephro.maxErrAfter}%) at {nephro.medianSec} s a
                scan.
              </li>
            </Entry>

            <Entry
              title="Flowsheet"
              sub="React, TensorFlow.js with BlazeFace, pdf.js. Web app"
              when={P.flowsheet.when}
              links={[
                ['Try it live', flow.demo, 'flowsheet-qafn.vercel.app'],
                ['Source', flow.repo, 'github.com/BharatJassal/Flowsheet'],
              ]}
            >
              <li>
                Built a browser app that turns sheet-music pages when the player turns their head,
                running BlazeFace through TensorFlow.js so the camera feed stays on the device.
              </li>
              <li>
                Designed the page-turn trigger: yaw from the eyes and nose tip, a one-second mean read{' '}
                <N v={flow.hz} /> times a second against a ±{flow.thresholdDeg}° threshold, then a{' '}
                {flow.cooldownS}-second lockout, so glances and sways leave the page alone. Tested with
                30+ musicians in live playing sessions.
              </li>
              <li>
                Rebuilt it in December 2026 to open with no account: scores load into memory with
                pdf.js, and a live gauge shows the head angle.
              </li>
            </Entry>
          </Section>

          <Section id="r-experience" label="Experience" rail>
            <Entry
              title={teaching.role}
              sub={`${teaching.detail}. ${teaching.org}, ${teaching.place}`}
              when={teaching.when}
            >
              <li>
                Lead weekly tutorials for <N v={20} post="+" /> students on proof techniques,
                combinatorics and graph theory, and grade <N v={200} post="+" /> problem sets for
                correctness and rigor.
              </li>
              <li>
                Wrote solution walkthroughs for induction and recurrence problems after office hours
                surfaced the same gaps again and again, and shared them with the whole section.
              </li>
            </Entry>
            <Entry
              title={primetime.role}
              sub={`${primetime.org}, ${primetime.place}`}
              when={primetime.when}
            >
              <li>
                Shipped <N v={3} /> production pages for a live events business, including a
                responsive booking flow, from designer mockups in HTML, CSS and JavaScript.
              </li>
            </Entry>
          </Section>
        </div>
      </main>
      <Contact />
    </>
  );
}
