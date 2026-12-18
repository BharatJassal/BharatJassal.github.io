import { skills, refs } from '../content.js';
import './index.css';

// A back-of-the-book index: every skill on the Resume, alphabetised, pointing at where it was used.
function groups() {
  const sorted = [...skills].sort((a, b) => a[0].localeCompare(b[0], 'en', { sensitivity: 'base' }));
  const out = [];
  sorted.forEach((entry) => {
    const letter = entry[0][0].toUpperCase();
    const last = out[out.length - 1];
    if (last && last.letter === letter) last.items.push(entry);
    else out.push({ letter, items: [entry] });
  });
  return out;
}

export default function SkillIndex() {
  const g = groups();
  const linked = skills.filter(([, where]) => where.length).length;
  return (
    <section className="skidx wrap" id="index" aria-labelledby="index-title">
      <header className="skidx__head">
        <h2 className="kicker skidx__label" id="index-title">
          Index
        </h2>
        <p className="skidx__note">
          Every skill on my Resume, and where on this page it was put to work. Entries without a
          reference are not tied to a project shown here.
          <span className="skidx__count num">
            {skills.length} entries, {linked} with a reference
          </span>
        </p>
      </header>
      <div className="skidx__cols">
        {g.map(({ letter, items }) => (
          <div className="skidx__group" key={letter}>
            <p className="skidx__letter" aria-hidden="true">
              {letter}
            </p>
            <ul>
              {items.map(([name, where]) => (
                <li key={name} className={where.length ? undefined : 'is-plain'}>
                  <span className="skidx__name">{name}</span>
                  {where.length ? (
                    <span className="skidx__refs">
                      {where.map((r, i) => (
                        <span key={r}>
                          <a className="link" href={refs[r].href}>
                            {refs[r].label}
                          </a>
                          {i < where.length - 1 ? ', ' : ''}
                        </span>
                      ))}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
