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
  ...projects.map((p) => ({ href: `#${p.id}`, n: p.n, label: p.name })),
  { href: '#experience', n: '04', label: 'Teaching and work' },
  { href: '#education', n: '05', label: 'Education' },
  { href: '#index', n: '06', label: 'Skill index' },
];

function Head() {
  return (
    <header className="wrap xhead" id="top">
      <p className="kicker xhead__kicker" data-intro style={{ '--d': 0 }}>
        {person.name}
        <span className="sep" aria-hidden="true">
          /
        </span>
        Experience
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
          Then teaching, work, education, and every skill on my résumé indexed to where I used it.
        </p>
        <nav className="xhead__toc" aria-label="On this page" data-intro style={{ '--d': 4 }}>
          <ol>
            {CONTENTS.map((c) => (
              <li key={c.href}>
                <a href={c.href}>
                  <span className="num">{c.n}</span>
                  {c.label}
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
