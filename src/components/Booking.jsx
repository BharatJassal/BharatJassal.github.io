import { useEffect, useRef, useState } from 'react';
import { booking, person } from '../content.js';
import './booking.css';

// Calendly, embedded in a dialog on this site rather than sending visitors away.
// The iframe is only created the first time the dialog opens, so pages that never open it never
// load anything from Calendly. With no link in content.js the button renders nothing.

const CALENDLY = 'https://calendly.com';

function embedUrl() {
  const u = new URL(booking.url);
  u.searchParams.set('embed_domain', window.location.host);
  u.searchParams.set('embed_type', 'Inline');
  u.searchParams.set('hide_gdpr_banner', '1');
  // Calendly applies these on plans that allow colour changes and ignores them otherwise.
  u.searchParams.set('background_color', 'ebeae5');
  u.searchParams.set('text_color', '141413');
  u.searchParams.set('primary_color', 'ad3a10');
  return u.toString();
}

export function hasBooking() {
  return Boolean(booking.url);
}

export default function BookButton({ className = 'btn', children }) {
  const dialog = useRef(null);
  const [opened, setOpened] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [booked, setBooked] = useState(false);
  const [height, setHeight] = useState(null);

  // Calendly posts messages from its iframe: its content height, and a note once a time is booked.
  useEffect(() => {
    if (!opened) return undefined;
    const onMessage = (e) => {
      if (e.origin !== CALENDLY || !e.data || typeof e.data.event !== 'string') return;
      if (e.data.event === 'calendly.page_height') {
        const h = parseInt(e.data.payload && e.data.payload.height, 10);
        if (h > 0) setHeight(h);
      } else if (e.data.event === 'calendly.event_scheduled') {
        setBooked(true);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [opened]);

  if (!booking.url) return null;

  const open = () => {
    setOpened(true);
    dialog.current.showModal();
  };
  const close = () => dialog.current.close();
  // A click on the backdrop lands on the dialog element itself.
  const onDialogClick = (e) => {
    if (e.target === dialog.current) close();
  };

  return (
    <>
      <button type="button" className={className} onClick={open} aria-haspopup="dialog">
        {children || booking.label}
      </button>

      <dialog className="book" ref={dialog} onClick={onDialogClick} aria-labelledby="book-title">
        <div className="book__panel">
          <header className="book__head">
            <div>
              <p className="kicker book__kicker">{booking.length}</p>
              <h2 className="book__title" id="book-title">
                {booked ? 'Booked. Talk soon.' : `${booking.label} with ${person.name.split(' ')[0]}`}
              </h2>
            </div>
            <button type="button" className="book__close" onClick={close} aria-label="Close">
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M3 3l10 10M13 3L3 13" />
              </svg>
            </button>
          </header>

          <div className="book__body" data-loaded={loaded || undefined}>
            {opened ? (
              <iframe
                className="book__frame"
                src={embedUrl()}
                title={`Calendly: ${booking.label}`}
                style={height ? { height: `${Math.min(height, 1400)}px` } : undefined}
                onLoad={() => setLoaded(true)}
              />
            ) : null}
            {/* Until Calendly arrives: the shape of a month, so the dialog never sits empty. */}
            <div className="book__sk" aria-hidden={loaded}>
              <span className="book__sk-title" />
              <span className="book__sk-grid">
                {Array.from({ length: 35 }, (_, i) => (
                  <span key={i} />
                ))}
              </span>
              <span className="sr-only">Loading the calendar</span>
            </div>
          </div>

          <footer className="book__foot">
            <p>{booked ? 'The invite is on its way to your inbox.' : booking.blurb}</p>
            <p>
              <a className="link" href={booking.url} target="_blank" rel="noopener">
                Open in Calendly
              </a>
              <span className="sep" aria-hidden="true">
                /
              </span>
              <a className="link" href={`mailto:${person.email}`}>
                Email instead
              </a>
            </p>
          </footer>
        </div>
      </dialog>
    </>
  );
}
