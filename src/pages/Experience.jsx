import { useLayoutEffect, useState } from 'react';
import Nav from '../components/Nav.jsx';
import Timeline from '../components/Timeline.jsx';
import { CaseEngine, CaseNephro, CaseFlow } from '../components/CaseStudies.jsx';
import Record from '../components/Record.jsx';
import SkillIndex from '../components/SkillIndex.jsx';
import Contact from '../components/Contact.jsx';
import BookButton, { hasBooking } from '../components/Booking.jsx';
import { person, projects } from '../content.js';
import '../components/experience.css';

// The second page: every project in full, then roles, education and the skill index.
// The home page carries the figures and the motion; this page is for reading.

const CONTENTS = [
  ...projects.map((p) => ({ id: p.id, n: p.n, label: p.name, sub: p.kind, read: true })),
  { id: 'experience', n: '04', label: 'Teaching and work', sub: 'Two roles' },
  { id: 'education', n: '05', label: 'Education', sub: "Queen's University" },
  { id: 'index', n: '06', label: 'Skill index', sub: 'Every skill, where it was used' },
];

// Reading time, counted from the words actually on the page once it has rendered, so it follows
// the copy as it changes. Figures and tables count too: they are read.
const WPM = 230;
const words = (el) => (el ? (el.textContent.match(/[A-Za-z0-9][\w.,%'-]*/g) || []).length : 0);

function useReadingTimes() {
  const [t, setT] = useState(null);
  useLayoutEffect(() => {
    const out = {};
    CONTENTS.filter((c) => c.read).forEach((c) => {
      out[c.id] = Math.max(1, Math.round(words(document.getElementById(c.id)) / WPM));
    });
    out.total = Math.max(1, Math.round(words(document.getElementById('main')) / WPM));
    setT(out);
  }, []);
  return t;
}

function Head() {
  const t = useReadingTimes();
  return (
    <header className="wrap xhead" id="top">
      <p className="kicker xhead__kicker" data-intro style={{ '--d': 0 }}>
        {person.name}
        <span className="sep" aria-hidden="true">
          /
        </span>
        Experience
        {t ? (
          <>
            <span className="sep" aria-hidden="true">
              /
            </span>
            <span className="num">{t.total}</span> min read
          </>
        ) : null}
      </p>
      <h1 className="xhead__title display">
        <span className="mask">
          <span data-intro style={{ '--d': 1 }}>
            The work,
          </span>
        </span>{' '}
        <span className="mask">
          <span data-intro style={{ '--d': 2 }}>
            in full.
          </span>
        </span>
      </h1>

      <div className="xhead__row">
        <p className="lede xhead__lede" data-intro style={{ '--d': 3 }}>
          Three projects, each with what I built, how I measured it and what changed along the way.
          Then teaching, work, education, and every skill on my Resume indexed to where I used it.
        </p>
        <nav className="xhead__toc" aria-label="On this page" data-intro style={{ '--d': 4 }}>
          <p className="xhead__tock">Contents</p>
          <ol>
            {CONTENTS.map((c) => (
              <li key={c.id}>
                <a href={`#${c.id}`}>
                  <span className="num xhead__n">{c.n}</span>
                  <span className="xhead__entry">
                    <span className="xhead__label">{c.label}</span>
                    <span className="xhead__sub">{c.sub}</span>
                  </span>
                  <span className="num xhead__min">{t && t[c.id] ? `${t[c.id]} min` : ''}</span>
                </a>
              </li>
            ))}
          </ol>
          <div className="xhead__actions">
            <a className="btn btn--line btn--sm" href={person.resume}>
              Resume
            </a>
            {hasBooking() ? <BookButton className="btn btn--sm" /> : null}
          </div>
        </nav>
      </div>

      <div data-intro style={{ '--d': 5 }}>
        <Timeline />
      </div>
    </header>
  );
}

export default function Experience() {
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Nav page="experience" />
      <main id="main">
        <Head />
        <div className="cases">
          <CaseEngine />
          <CaseNephro />
          <CaseFlow />
        </div>
        <Record />
        <SkillIndex />
      </main>
      <Contact />
    </>
  );
}
