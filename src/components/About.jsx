import { useRef } from 'react';
import { useScrollScene } from '../lib/scroll.js';
import './about.css';

const TEXT =
  "I'm in my third year of Software Design at Queen's, with a minor in mathematics. The work I like most starts with a profiler and ends with a number that moved: find where the time goes, change one thing, measure again. I also teach discrete structures, and the habit carries over. Make every step easy to check.";

const WORDS = TEXT.split(' ');

// Words brighten in reading order as the paragraph moves up the screen. One CSS variable per frame;
// each word works out its own opacity from its index in CSS.
export default function About() {
  const ref = useRef(null);
  const para = useRef(null);
  useScrollScene(
    ref,
    (p) => {
      para.current.style.setProperty('--p', p.toFixed(4));
    },
    { range: (top, h, vh) => [top - vh * 0.75, top + h - vh * 0.55], smooth: 110 },
  );

  return (
    <section className="about" id="about" ref={ref} aria-labelledby="about-title">
      <div className="wrap about__inner">
        <h2 className="kicker about__label" id="about-title">
          About
        </h2>
        <p className="about__text" ref={para} style={{ '--n': WORDS.length }}>
          {WORDS.map((w, i) => (
            <span key={i} style={{ '--i': i }}>
              {w}{' '}
            </span>
          ))}
        </p>
      </div>
    </section>
  );
}
