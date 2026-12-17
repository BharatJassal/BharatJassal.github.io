import { experience, education } from '../content.js';
import './record.css';

// Length of a role in months, counted from its 'YYYY-MM' dates. An open role runs to this month.
function months(start, end) {
  const [y0, m0] = start.split('-').map(Number);
  const d = new Date();
  const [y1, m1] = end ? end.split('-').map(Number) : [d.getFullYear(), d.getMonth() + 1];
  return Math.max(1, (y1 - y0) * 12 + (m1 - m0) + 1);
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function Record() {
  return (
    <section className="record wrap" id="experience" aria-label="Experience and education">
      <div className="record__block">
        <h2 className="kicker record__label">Experience</h2>
        <ol className="record__list">
          {experience.map((e) => (
            <li key={e.id} id={e.id} className="entry">
              <div className="entry__when">
                {e.when}
                <span className="entry__len">
                  {plural(months(e.start, e.end), 'month')}
                  {e.end ? '' : ' so far'}
                </span>
              </div>
              <div className="entry__main">
                <h3 className="entry__role">{e.role}</h3>
                <p className="entry__org">
                  {e.detail}
                  <span className="sep" aria-hidden="true">
                    /
                  </span>
                  {e.org}, {e.place}
                </p>
                {e.figures ? (
                  <dl className="entry__figs">
                    {e.figures.map(([n, label]) => (
                      <div key={label}>
                        <dt className="display">{n}</dt>
                        <dd>{label}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
                <ul className="entry__points">
                  {e.points.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
                {e.tags ? (
                  <ul className="entry__tags" aria-label="Skills">
                    {e.tags.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="record__block" id="education">
        <h2 className="kicker record__label">Education</h2>
        <div className="entry entry--edu">
          <div className="entry__when">{education.when}</div>
          <div className="entry__main">
            <h3 className="entry__role">{education.school}</h3>
            <p className="entry__org">
              {education.degree}
              <span className="sep" aria-hidden="true">
                /
              </span>
              {education.minor}
            </p>
            <div className="edu">
              <p className="edu__gpa">
                <span className="display">{education.gpa}</span>
                <span className="edu__scale">
                  out of {education.gpaScale} cumulative
                  <br />
                  {education.honours}
                </span>
              </p>
              <div className="edu__courses">
                <p className="edu__k">Coursework</p>
                <ul>
                  {education.coursework.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
