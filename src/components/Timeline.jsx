import { projects, experience, education } from '../content.js';

// Everything on the experience page on one time axis, one row each, as a Gantt chart.
// Bars are placed from the 'YYYY-MM' dates in content.js. Each name links to its write-up.

const FIRST_YEAR = 2023;
const LAST_YEAR = 2028;
const SPAN = (LAST_YEAR - FIRST_YEAR) * 12 + 7; // through July 2028

const month = (s) => {
  const [y, m] = s.split('-').map(Number);
  return (y - FIRST_YEAR) * 12 + (m - 1);
};

function today() {
  const d = new Date();
  return (d.getFullYear() - FIRST_YEAR) * 12 + d.getMonth();
}

// Position along the track, as a fraction of its width.
const frac = (m) => Math.max(0, Math.min(SPAN, m)) / SPAN;

function rows() {
  const now = today();
  return [
    {
      group: 'Projects',
      items: projects.map((p) => ({ id: p.id, label: p.name, when: p.when, start: p.start, end: p.end })),
    },
    {
      group: 'Work',
      items: experience.map((e) => ({
        id: e.id,
        label: e.role,
        when: e.when,
        start: e.start,
        end: e.end,
      })),
    },
    {
      group: 'Study',
      items: [
        {
          id: 'education',
          label: education.school,
          when: education.when,
          start: education.start,
          end: education.end,
        },
      ],
    },
  ].map((g) => ({
    ...g,
    items: g.items.map((it) => {
      const a = month(it.start);
      const ongoing = it.end === null;
      const b = (ongoing ? now : month(it.end)) + 1;
      // The part of a bar that lies in the future is drawn hatched.
      const done = Math.min(b, Math.max(a, now + 1));
      return { ...it, a, b, done, ongoing };
    }),
  }));
}

export default function Timeline() {
  const now = today();
  const years = [];
  for (let y = FIRST_YEAR; y <= LAST_YEAR; y++) years.push(y);
  const gridlines = years.map((y) => (
    <span key={y} className="tl__grid" style={{ '--x': frac((y - FIRST_YEAR) * 12) }} />
  ));

  return (
    <figure className="tl" aria-labelledby="tl-cap">
      <div className="tl__chart">
        <div className="tl__axis" aria-hidden="true">
          {years.map((y) => (
            <span key={y} className="tl__year num" style={{ '--x': frac((y - FIRST_YEAR) * 12) }}>
              {y}
            </span>
          ))}
        </div>

        {rows().map((g) => (
          <div className="tl__group" key={g.group}>
            <p className="tl__glabel kicker">{g.group}</p>
            <ol>
              {g.items.map((it) => (
                <li key={it.id} className="tl__row">
                  <a className="tl__name" href={`#${it.id}`}>
                    <span className="tl__label">{it.label}</span>
                    <span className="tl__when">{it.when}</span>
                  </a>
                  <div className="tl__track" aria-hidden="true">
                    {gridlines}
                    <span
                      className="tl__bar"
                      style={{ '--x': frac(it.a), '--w': frac(it.done) - frac(it.a) }}
                      data-ongoing={it.ongoing || undefined}
                    />
                    {it.b > it.done ? (
                      <span
                        className="tl__bar tl__bar--future"
                        style={{ '--x': frac(it.done), '--w': frac(it.b) - frac(it.done) }}
                      />
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        ))}

        <div className="tl__now" style={{ '--x': frac(now + 0.5) }} aria-hidden="true">
          <span className="num">now</span>
        </div>
      </div>
      <figcaption className="figcap" id="tl-cap">
        <b>Fig. 1</b> Everything on this page on one axis, {FIRST_YEAR} to {LAST_YEAR}. Each name jumps
        to its write-up. The hatched part of the degree is still to come.
      </figcaption>
    </figure>
  );
}
