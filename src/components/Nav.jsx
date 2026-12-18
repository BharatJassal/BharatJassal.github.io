import { useEffect, useRef, useState } from 'react';
import { person, routes, projects } from '../content.js';
import { addScene, viewportHeight } from '../lib/scroll.js';
import './nav.css';

// One bar for both pages. Links with `spy` light up while their section sits under the bar, and
// the current page's tab stays lit. Links marked `wide` give way on small screens.
const LINKS = {
  home: [
    { id: 'work', label: 'Work', href: '#work', spy: true, wide: true },
    { id: 'experience', label: 'Experience', href: routes.experience },
    { id: 'contact', label: 'Contact', href: '#contact', spy: true, wide: true },
  ],
  experience: [
    { id: 'work', label: 'Work', href: `${routes.home}#work`, wide: true },
    { id: 'experience', label: 'Experience', href: routes.experience, current: true },
    { id: 'contact', label: 'Contact', href: '#contact', spy: true, wide: true },
  ],
};

// The readout: which part of the page is in front of you, as a numbered section and a percentage.
// Sections missing from the page are skipped, so the list can run ahead of the markup.
const PROJECTS = projects.map((p) => [p.id, p.name]);
const SECTIONS = {
  home: [['top', 'Introduction'], ['work', 'Selected work'], ...PROJECTS, ['about', 'About'], ['contact', 'Contact']],
  experience: [
    ['top', 'Experience'],
    ...PROJECTS,
    ['experience', 'Teaching and work'],
    ['education', 'Education'],
    ['index', 'Skill index'],
    ['contact', 'Contact'],
  ],
};

// A section counts as current once its top passes this fraction of the screen.
const LINE = 0.4;

const pad = (n) => String(n).padStart(2, '0');

export default function Nav({ page = 'home' }) {
  const ref = useRef(null);
  const bar = useRef(null);
  const pct = useRef(null);
  const ticks = useRef(null);
  const links = LINKS[page];
  const home = page === 'home';
  const [sections, setSections] = useState([]);
  const [current, setCurrent] = useState(0);

  // Find which listed sections exist once the page has rendered.
  useEffect(() => {
    setSections(
      SECTIONS[page]
        .map(([id, label]) => ({ id, label, el: document.getElementById(id) }))
        .filter((s) => s.el),
    );
  }, [page]);

  useEffect(() => {
    const nav = ref.current;
    let half = nav.offsetHeight / 2;
    const removers = [];

    links
      .filter((l) => l.spy)
      .forEach((l) => {
        const el = document.getElementById(l.id);
        const a = nav.querySelector(`[data-link="${l.id}"]`);
        if (!el || !a) return;
        removers.push(
          addScene(el, (v) => a.toggleAttribute('data-active', v > 0 && v < 1), {
            range: (top, h) => [top - half - 1, top + h - half - 1],
          }),
        );
      });

    // Hairline once the page has moved.
    removers.push(
      addScene(document.body, (v) => nav.toggleAttribute('data-scrolled', v > 0), {
        range: (top) => [top, top + 8],
      }),
    );

    // Reading progress through the whole page: a bar along the bottom edge and a percentage.
    removers.push(
      addScene(
        document.body,
        (v) => {
          bar.current.style.transform = `scaleX(${v.toFixed(4)})`;
          if (pct.current) pct.current.textContent = pad(Math.round(v * 100));
        },
        { range: (top, h, vh) => [top, top + h - vh] },
      ),
    );

    // Current section: the last one whose top has crossed the reading line.
    const passed = sections.map(() => false);
    sections.forEach((s, i) => {
      removers.push(
        addScene(
          s.el,
          (v) => {
            passed[i] = v > 0;
            setCurrent(Math.max(0, passed.lastIndexOf(true)));
          },
          { range: (top, h, vh) => [top - vh * LINE - 1, top - vh * LINE] },
        ),
      );
    });

    // A tick on the progress rail where each section begins. Measured on resize only.
    const place = () => {
      half = nav.offsetHeight / 2;
      const box = ticks.current;
      if (!box) return;
      const vh = viewportHeight();
      const span = Math.max(1, document.body.scrollHeight - vh);
      sections.forEach((s, i) => {
        const t = box.children[i];
        if (!t) return;
        const top = s.el.getBoundingClientRect().top + window.scrollY;
        const x = Math.min(1, Math.max(0, (top - vh * LINE) / span));
        t.style.left = `${(x * 100).toFixed(3)}%`;
      });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(document.body);
    window.addEventListener('resize', place);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', place);
      removers.forEach((r) => r());
    };
  }, [links, sections]);

  const now = sections[current];

  return (
    <header className="nav" ref={ref}>
      <div className="wrap nav__inner">
        <a
          className="nav__name"
          href={home ? '#top' : routes.home}
          aria-label={home ? `${person.name}, back to top` : `${person.name}, home page`}
        >
          {person.name}
        </a>

        <p className="nav__readout" aria-hidden="true">
          {now ? (
            <>
              <span className="num nav__idx">
                {pad(current + 1)}
                <span className="nav__of">/{pad(sections.length)}</span>
              </span>
              <span className="nav__window">
                <span className="nav__sect" key={now.id}>
                  {now.label}
                </span>
              </span>
              <span className="num nav__pct">
                <span ref={pct}>00</span>%
              </span>
            </>
          ) : null}
        </p>

        <nav aria-label="Site">
          <ul className="nav__links">
            {links.map((l) => (
              <li key={l.id} className={l.wide ? 'nav__wide' : undefined}>
                <a
                  href={l.href}
                  data-link={l.id}
                  data-active={l.current || undefined}
                  aria-current={l.current ? 'page' : undefined}
                >
                  {l.label}
                </a>
              </li>
            ))}
            <li>
              <a className="nav__cv" href={routes.resume} target="_blank" rel="noopener">
                Resume
              </a>
            </li>
          </ul>
        </nav>
      </div>

      <div className="nav__rail" aria-hidden="true">
        <span className="nav__ticks" ref={ticks}>
          {sections.map((s) => (
            <span key={s.id} />
          ))}
        </span>
        <span className="nav__bar" ref={bar} />
      </div>
    </header>
  );
}
