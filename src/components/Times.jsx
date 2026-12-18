import { useEffect, useState } from 'react';

// Newsreader draws the multiplication sign small and low. Inside serif text, borrow the sans one.
export function fx(text) {
  const s = String(text);
  if (!s.includes('×')) return s;
  return s.split('×').flatMap((part, i, all) =>
    i < all.length - 1
      ? [
          part,
          <span className="x" key={i}>
            ×
          </span>,
        ]
      : [part],
  );
}

// Live wall-clock time in one IANA zone, plus how far that is from the visitor's own clock.
// Ticks once a second, aligned to the second boundary, and stops when unmounted.
const ZONE = 'America/Toronto';

function read(zone) {
  const now = new Date();
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
      timeZoneName: 'short',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  // Offset of the zone from UTC, in minutes, worked out from its wall clock.
  const wall = new Date(now.toLocaleString('en-US', { timeZone: zone }));
  const here = new Date(now.toLocaleString('en-US'));
  const diffH = Math.round((wall - here) / 360000) / 10;
  return { h: parts.hour, m: parts.minute, s: parts.second, tz: parts.timeZoneName, diffH };
}

function relation(diffH) {
  if (diffH === 0) return 'Same time as you';
  const n = Math.abs(diffH);
  const unit = n === 1 ? 'hour' : 'hours';
  return `${n} ${unit} ${diffH > 0 ? 'ahead of' : 'behind'} you`;
}

export function LocalTime({ zone = ZONE, className = '' }) {
  const [t, setT] = useState(() => read(zone));

  useEffect(() => {
    let id = 0;
    const tick = () => {
      setT(read(zone));
      id = setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    };
    id = setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    return () => clearTimeout(id);
  }, [zone]);

  return (
    <span className={`clock ${className}`}>
      <time className="clock__time num" aria-hidden="true">
        {t.h}
        <span className="clock__colon">:</span>
        {t.m}
        <span className="clock__sec">
          <span className="clock__colon">:</span>
          {t.s}
        </span>
      </time>
      <span className="clock__tz num" aria-hidden="true">
        {t.tz}
      </span>
      <span className="sr-only">
        Local time {t.h}:{t.m} {t.tz}
      </span>
      <span className="clock__rel">{relation(t.diffH)}</span>
    </span>
  );
}
