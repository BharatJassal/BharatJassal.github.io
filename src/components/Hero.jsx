import { useRef } from 'react';
import { person, engine } from '../content.js';
import { useScrollScene } from '../lib/scroll.js';
import { useReducedMotion } from '../lib/hooks.js';
import { fx } from './Times.jsx';
import BookButton, { hasBooking } from './Booking.jsx';
import HeroRace from './HeroRace.jsx';
import './hero.css';

export default function Hero() {
  const ref = useRef(null);
  const booking = hasBooking();
  const name = useRef(null);
  const reduced = useReducedMotion();

  // As the hero leaves, the name drifts a little slower than the page and dims, so the work
  // below appears to rise over it. Off for reduced motion.
  useScrollScene(
    ref,
    (p) => {
      const el = name.current;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        el.style.transform = '';
        el.style.opacity = '';
        return;
      }
      el.style.transform = `translate3d(0, ${(p * 110).toFixed(2)}px, 0)`;
      el.style.opacity = (1 - p * 0.8).toFixed(3);
    },
    { range: 'leave', smooth: 90 },
  );

  return (
    <section className="hero" id="top" ref={ref} aria-label="Introduction">
      <div className="wrap hero__inner">
        <div className="hero__meta">
          <p data-intro style={{ '--d': 0 }}>
            Software Design at {person.school}
            <span className="sep" aria-hidden="true">
              /
            </span>
            {person.minor}
            <span className="sep" aria-hidden="true">
              /
            </span>
            Toronto
          </p>
          {person.availability ? (
            <p className="hero__status" data-intro style={{ '--d': 1 }}>
              <span className="hero__dot" aria-hidden="true" />
              {person.availability}
            </p>
          ) : null}
        </div>

        <h1 className="hero__name display" ref={name} data-motion={reduced ? 'off' : 'on'}>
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

        <div className="hero__fig-wrap" data-intro style={{ '--d': 3.2 }}>
          <HeroRace />
        </div>

        <div className="hero__row">
          <p className="hero__lede" data-intro style={{ '--d': 4 }}>
            I build machine learning systems from the CUDA kernel up. My inference engine runs
            Qwen2.5 at <span className="hero__fig">{engine.tokPerSec}&nbsp;tokens a second</span> on
            a GTX&nbsp;1080&nbsp;Ti, {fx(`${engine.vsLlamaCpp}×`)} faster than llama.cpp on the same card.
          </p>
          <div className="hero__actions" data-intro style={{ '--d': 5 }}>
            <div className="hero__buttons">
              <a className="btn" href="#work">
                See the work
              </a>
              {/* With Calendly set up, booking takes the second button and the resume moves to the links. */}
              {booking ? (
                <BookButton className="btn btn--line" />
              ) : (
                <a className="btn btn--line" href={person.resume}>
                  Resume
                </a>
              )}
            </div>
            <ul className="hero__links">
              <li>
                <a className="link" href={person.github} target="_blank" rel="noopener">
                  GitHub
                </a>
              </li>
              <li>
                <a className="link" href={person.linkedin} target="_blank" rel="noopener">
                  LinkedIn
                </a>
              </li>
              {booking ? (
                <li>
                  <a className="link" href={person.resume}>
                    Resume
                  </a>
                </li>
              ) : null}
              <li>
                <a className="link" href={`mailto:${person.email}`}>
                  {person.email}
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
