import { useRef } from 'react';
import { person, education, experience } from '../content.js';
import { useScrollScene } from '../lib/scroll.js';
import './about.css';

// About, kept short for the home page: the working loop in three lines, lit one at a time as the
// section moves up the screen, then the facts as a ruled spec sheet.

const LOOP = ['Find where the time goes.', 'Change one thing.', 'Measure again.'];

const teaching = experience.find((e) => e.id === 'teaching');

const SPEC = [
  ['Program', person.program],
  ['Minor', person.minor.replace(/^Minor in /, '')],
  ['CGPA', `${education.gpa} / ${education.gpaScale}`, true],
  ['Standing', education.honours],
  ['Teaching', teaching ? `TA, ${teaching.detail}` : null],
].filter((r) => r[1]);

export default function About() {
  const ref = useRef(null);
  const loop = useRef(null);

  useScrollScene(
    ref,
    (p) => {
      loop.current.style.setProperty('--p', p.toFixed(4));
    },
    { range: (top, h, vh) => [top - vh * 0.7, top + h * 0.55 - vh * 0.5], smooth: 110 },
  );

  return (
    <section className="about" id="about" ref={ref} aria-labelledby="about-title">
      <div className="wrap about__inner">
        <h2 className="kicker about__label" id="about-title">
          About
        </h2>

        <div className="about__body">
          <ol className="about__loop" ref={loop} aria-label="How I work">
            {LOOP.map((line, i) => (
              <li key={line} style={{ '--k': i }}>
                <span className="num about__n" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className="about__line">{line}</span>
              </li>
            ))}
          </ol>

          <p className="about__note">
            Third year of Software Design at Queen's. I also teach discrete structures, and the
            habit carries over: make every step easy to check.
          </p>

          <dl className="about__spec">
            {SPEC.map(([k, v, num]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd className={num ? 'num' : undefined}>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
