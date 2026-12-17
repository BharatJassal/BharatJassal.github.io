import { useState } from 'react';
import { person, booking } from '../content.js';
import BookButton, { hasBooking } from './Booking.jsx';
import './contact.css';

export default function Contact() {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(person.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      window.location.href = `mailto:${person.email}`;
    }
  };

  return (
    <footer className="contact" id="contact" aria-labelledby="contact-title">
      <div className="wrap">
        <p className="kicker contact__kicker">Contact</p>
        <h2 className="contact__title display" id="contact-title">
          If your team cares where the milliseconds go, I would like to hear from you.
        </h2>

        {hasBooking() ? (
          <div className="contact__book">
            <BookButton className="btn">
              {booking.label}
              <span className="contact__len">{booking.length}</span>
            </BookButton>
            <p>{booking.blurb} Or write to me below.</p>
          </div>
        ) : null}

        <div className="contact__row">
          <a className="contact__email" href={`mailto:${person.email}`}>
            {person.email}
          </a>
          <button type="button" className="btn btn--line" onClick={copy} aria-live="polite">
            {copied ? 'Copied' : 'Copy address'}
          </button>
        </div>

        <ul className="contact__links">
          <li>
            <a className="link" href={person.github} target="_blank" rel="noopener">
              GitHub
            </a>
            <span>{person.githubLabel}</span>
          </li>
          <li>
            <a className="link" href={person.linkedin} target="_blank" rel="noopener">
              LinkedIn
            </a>
            <span>{person.linkedinLabel}</span>
          </li>
          <li>
            <a className="link" href={person.resume}>
              Resume
            </a>
            <span>Read it here, or save it as a PDF</span>
          </li>
          <li>
            <span className="contact__plain">{person.location}</span>
            <span>{person.availability || 'Studying in Kingston'}</span>
          </li>
        </ul>

        <div className="colophon">
          <p>
            Set in Newsreader, IBM Plex Sans and IBM Plex Mono. Built with React and Vite. The
            figures are drawn in code, and the scroll-linked motion runs on one shared
            requestAnimationFrame loop with no animation library.
          </p>
          <p>© 2026 {person.name}</p>
        </div>
      </div>
    </footer>
  );
}
