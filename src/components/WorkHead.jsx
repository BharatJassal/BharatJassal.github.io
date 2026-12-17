import { projects } from '../content.js';

// The top of the work section: the three projects as an index, each row a jump link.
export default function WorkHead() {
  return (
    <nav className="wrap workhead" aria-label="Projects on this page">
      <div className="workhead__top">
        <p className="kicker workhead__label">Selected work</p>
        <p className="workhead__count">Three projects, 2025 to 2026</p>
      </div>
      <ol>
        {projects.map((p) => (
          <li key={p.id}>
            <a className="workhead__row" href={`#${p.id}`}>
              <span className="num workhead__n">{p.n}</span>
              <span className="workhead__name">{p.name}</span>
              <span className="workhead__kind">{p.kind}</span>
              <span className="num workhead__year">{p.year}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
