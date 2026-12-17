import { routes, nephro, flow, projects } from '../content.js';
import KidneyFigure from './figures/KidneyFigure.jsx';
import TriggerDemo from './figures/TriggerDemo.jsx';
import './work.css';

const when = (id) => projects.find((p) => p.id === id).when;
const pct = (n) => `${n}%`;

// The two smaller projects on the home page: a name, one line, the measured result and the figure.
// The full write-ups live on the experience page.
export default function Work() {
  return (
    <>
      <section className="wrap project project--nephro" id="nephrorx" aria-labelledby="nephro-title">
        <p className="kicker project__kicker">
          <span className="num">02</span> Hackathon, team of {nephro.team}
          <span className="sep" aria-hidden="true">
            /
          </span>
          {when('nephrorx')}
        </p>
        <div className="project__top">
          <h2 className="project__name display" id="nephro-title">
            NephroRx
          </h2>
          <div className="project__intro">
            <p className="project__sub">
              Total kidney volume from CT and MRI segmentations, measured in Python and rendered in
              the browser.
            </p>
            <a className="link more" href={`${routes.experience}#nephrorx`}>
              Read the NephroRx write-up
            </a>
          </div>
        </div>

        {/* After the hackathon I benchmarked the volume against expert masks, found three errors, and fixed them. */}
        <table className="ledger">
          <caption className="sr-only">
            Kidney volume accuracy on {nephro.scans} public {nephro.dataset} CT scans, before and after the fix
          </caption>
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Measure</span>
              </th>
              <th scope="col">At the hackathon</th>
              <th scope="col">After the fix</th>
            </tr>
          </thead>
          <tbody>
            <tr data-changed>
              <th scope="row">Mean volume error</th>
              <td>{pct(nephro.meanErrBefore)}</td>
              <td>{pct(nephro.meanErrAfter)}</td>
            </tr>
            <tr data-changed>
              <th scope="row">Worst of {nephro.scans} scans</th>
              <td>{pct(nephro.maxErrBefore)}</td>
              <td>{pct(nephro.maxErrAfter)}</td>
            </tr>
            <tr>
              <th scope="row">Median time per scan, one CPU core</th>
              <td>{nephro.medianSecBefore.toFixed(2)} s</td>
              <td>{nephro.medianSec.toFixed(2)} s</td>
            </tr>
          </tbody>
        </table>
        <p className="stats__note">
          Measured after the hackathon on {nephro.scans} public {nephro.dataset} CT scans, against the
          volume of their expert ground-truth masks.
        </p>

        <KidneyFigure />
      </section>

      <section className="wrap project project--flow" id="flowsheet" aria-labelledby="flow-title">
        <p className="kicker project__kicker">
          <span className="num">03</span> Web app
          <span className="sep" aria-hidden="true">
            /
          </span>
          {when('flowsheet')}
        </p>
        <div className="project__split">
          <div className="project__text">
            <h2 className="project__name display" id="flow-title">
              Flowsheet
            </h2>
            <p className="project__sub">Hands-free page turns for musicians.</p>
            <p className="project__line">
              A face model running in the browser tracks where the head is pointing. Turn one way for
              the next page, the other way to go back. The hard part is ignoring a glance or a sway,
              so the trigger acts on the mean of the last second and then ignores the head for{' '}
              {flow.cooldownS}&nbsp;seconds. Steer the head in the demo to compare it with a bare
              threshold, or try the real thing with your camera. No sign-up.
            </p>
            <p className="project__links">
              <a className="link more" href={`${routes.experience}#flowsheet`}>
                Read the Flowsheet write-up
              </a>
              <a className="link" href={flow.demo} target="_blank" rel="noopener">
                Try it live
              </a>
            </p>
          </div>
          <div className="project__demo">
            <TriggerDemo />
          </div>
        </div>
      </section>
    </>
  );
}
