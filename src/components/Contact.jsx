import { useRef, useState } from 'react';
import { person, booking } from '../content.js';
import BookButton, { hasBooking } from './Booking.jsx';
import { LocalTime } from './Times.jsx';
import { useScrollScene } from '../lib/scroll.js';
import './contact.css';

// The footer on both pages. The address itself is the headline: set as type across the full
// measure, local part in ink and domain in grey, each letter rising into place as the footer
// arrives. Then a call to book, the links as a ruled index, and the colophon.

const [LOCAL, DOMAIN] = (() => {
  const at = person.email.indexOf('@');
  return [person.email.slice(0, at), person.email.slice(at)];
})();

const LINKS = [
  { label: 'GitHub', note: person.githubLabel, href: person.github },
  { label: 'LinkedIn', note: person.linkedinLabel, href: person.linkedin },
  { label: 'Resume', note: 'One page, PDF', href: person.resume },
];

function Letters({ text, from = 0, className }) {
  return (
    <span className={className} aria-hidden="true">
      {Array.from(text).map((ch, i) => (
        <span className="contact__ch" key={i} style={{ '--i': from + i }}>
          {ch}
        </span>
      ))}
    </span>
  );
}

export default function Contact() {
  const [copied, setCopied] = useState(false);
  const ref = useRef(null);
  const mail = useRef(null);

  // 0 as the footer's top enters at the bottom of the screen, 1 once it is 60% of the way up.
  useScrollScene(
    ref,
    (p) => {
      if (mail.current) mail.current.style.setProperty('--p', p.toFixed(4));
    },
    { range: (top, h, vh) => [top - vh, top - vh * 0.4], smooth: 120 },
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(person.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      window.location.href = `mailto:${person.email}`;
    }
  };

  const total = person.email.length;

  return (
    <footer className="contact" id="contact" aria-label="Contact" ref={ref}>
      <div className="wrap">
        <div className="contact__top">
          <p className="kicker contact__kicker">Contact</p>
          <p className="contact__time">
            <span className="kicker contact__where">{person.location}</span>
            <LocalTime />
          </p>
        </div>

        <a
          className="contact__email"
          href={`mailto:${person.email}`}
          ref={mail}
          style={{ '--n': total }}
          aria-label={`Email ${person.email}`}
        >
          <Letters text={LOCAL} className="contact__local" />
          <Letters text={DOMAIN} from={LOCAL.length} className="contact__domain" />
        </a>

        <div className="contact__act">
          <button type="button" className="btn btn--line" onClick={copy}>
            <span aria-live="polite">{copied ? 'Copied to clipboard' : 'Copy address'}</span>
          </button>
          {hasBooking() ? (
            <>
              <BookButton className="btn">
                {booking.label}
                <span className="contact__len">{booking.length}</span>
              </BookButton>
              <p className="contact__blurb">{booking.blurb}</p>
            </>
          ) : null}
        </div>

        <ul className="contact__links">
          {LINKS.map((l, i) => (
            <li key={l.label}>
              <a href={l.href} target="_blank" rel="noopener">
                <span className="num contact__n">{String(i + 1).padStart(2, '0')}</span>
                <span className="contact__label">{l.label}</span>
                <span className="contact__note">{l.note}</span>
              </a>
            </li>
          ))}
        </ul>

        <div className="colophon">
          <p>
            Set in Newsreader, IBM Plex Sans and IBM Plex Mono. Built with React and Vite. The
            figures are drawn in code, and the scroll-linked motion runs on one shared
            requestAnimationFrame loop with no animation library.
          </p>
          <p className="colophon__end">
            {person.availability ? <span>{person.availability}</span> : null}
            <span>© 2026 {person.name}</span>
            <a className="link" href="#top">
              Back to top
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
