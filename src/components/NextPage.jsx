import { routes } from '../content.js';
import './nextpage.css';

// The end of the home page points on to the second page.
export default function NextPage() {
  return (
    <nav className="wrap nextpage" aria-label="Next page">
      <a className="nextpage__link" href={routes.experience}>
        <span className="kicker nextpage__label">Next page</span>
        <span className="nextpage__title display">Experience</span>
        <span className="nextpage__sub">
          Every project in full, then teaching, work, education and skills.
        </span>
      </a>
    </nav>
  );
}
