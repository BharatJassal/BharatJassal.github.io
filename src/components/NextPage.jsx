import { useRef } from 'react';
import { routes, projects } from '../content.js';
import { useScrollScene } from '../lib/scroll.js';
import './nextpage.css';

// The end of the home page hands over to the second page.
// As the block rises, a rule draws across, the word's letters climb out of a mask one after
// another and the contents of the next page count up beside it. On hover each letter rolls over
// to a copy of itself, in a ripple from the left.

const WORD = 'Experience';

const CONTENTS = [
  ...projects.map((p) => p.name),
  'Teaching and work',
  'Education',
  'Skill index',
];

export default function NextPage() {
  const ref = useRef(null);

  useScrollScene(
    ref,
    (p) => {
      ref.current.style.setProperty('--p', p.toFixed(4));
    },
    { range: (top, h, vh) => [top - vh * 0.95, top - vh * 0.35], smooth: 120 },
  );

  return (
    <nav className="wrap nextpage" aria-label="Next page" ref={ref}>
      <a className="nextpage__link" href={routes.experience}>
        <span className="nextpage__rule" aria-hidden="true" />
        <span className="nextpage__top">
          <span className="kicker nextpage__label">Next page</span>
          <span className="num nextpage__page">02 / 02</span>
        </span>

        <span className="nextpage__title display" style={{ '--n': WORD.length }}>
          <span className="sr-only">{WORD}</span>
          {Array.from(WORD).map((ch, i) => (
            <span className="nextpage__ch" key={i} style={{ '--i': i }} aria-hidden="true">
              <span className="nextpage__rise">
                <span className="nextpage__roll">
                  <span className="nextpage__a">{ch}</span>
                  <span className="nextpage__b">{ch}</span>
                </span>
              </span>
            </span>
          ))}
        </span>

        <span className="nextpage__foot">
          <span className="nextpage__sub">
            Every project in full, then teaching, work, education and skills.
          </span>
          <span className="nextpage__toc" aria-hidden="true">
            {CONTENTS.map((c, i) => (
              <span key={c} style={{ '--i': i }}>
                <span className="num">{String(i + 1).padStart(2, '0')}</span>
                {c}
              </span>
            ))}
          </span>
        </span>
      </a>
    </nav>
  );
}
