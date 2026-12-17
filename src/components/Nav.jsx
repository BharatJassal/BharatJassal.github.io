import { useEffect, useRef } from 'react';
import { person, routes } from '../content.js';
import { addScene } from '../lib/scroll.js';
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
  resume: [
    { id: 'work', label: 'Work', href: `${routes.home}#work`, wide: true },
    { id: 'experience', label: 'Experience', href: routes.experience },
    { id: 'contact', label: 'Contact', href: '#contact', spy: true, wide: true },
  ],
};

export default function Nav({ page = 'home' }) {
  const ref = useRef(null);
  const links = LINKS[page];
  const home = page === 'home';

  useEffect(() => {
    const nav = ref.current;
    let half = nav.offsetHeight / 2;
    const onResize = () => (half = nav.offsetHeight / 2);
    window.addEventListener('resize', onResize);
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

    return () => {
      window.removeEventListener('resize', onResize);
      removers.forEach((r) => r());
    };
  }, [links]);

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
              <a
                className="nav__cv"
                href={routes.resume}
                aria-current={page === 'resume' ? 'page' : undefined}
                data-current={page === 'resume' || undefined}
              >
                Resume
              </a>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
