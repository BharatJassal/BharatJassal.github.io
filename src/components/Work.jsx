import { useRef } from 'react';
import { routes, nephro, flow, projects } from '../content.js';
import { useScrollScene } from '../lib/scroll.js';
import { useReducedMotion } from '../lib/hooks.js';
import { span, easeOutCubic } from '../lib/math.js';
import KidneyFigure from './figures/KidneyFigure.jsx';
import TriggerDemo from './figures/TriggerDemo.jsx';
import './work.css';

const when = (id) => projects.find((p) => p.id === id).when;
const pct = (n) => `${n}%`;

// Volume error on a log scale from 0.01% to 10%, so a 38-fold drop reads as a distance.
const LOG0 = -2;
const LOG1 = 1;
const lx = (v) => 6 + ((Math.log10(v) - LOG0) / (LOG1 - LOG0)) * 188;

function Drop({ before, after }) {
  const a = lx(before);
  const b = lx(after);
  return (
    <svg className="drop" viewBox="0 0 200 22" aria-hidden="true">
      {[0.01, 0.1, 1, 10].map((t) => (
        <line key={t} className="drop__tick" x1={lx(t)} x2={lx(t)} y1="15" y2="19" />
      ))}
      <line className="drop__axis" x1="6" x2="194" y1="19" y2="19" />
      <line className="drop__line" x1={a} x2={b} y1="9" y2="9" pathLength="1" />
      <circle className="drop__a" cx={a} cy="9" r="3.5" />
      <circle className="drop__b" cx={b} cy="9" r="4" />
    </svg>
  );
}

const factor = (a, b) => Math.round(a / b);

// The two smaller projects on the home page: a name, one line, the measured result and the figure.
// The full write-ups live on the experience page.
export default function Work() {
  const ledger = useRef(null);
  const reduced = useReducedMotion();

  useScrollScene(
    ledger,
    (p) => {
      if (!ledger.current) return;
      const v = reduced ? 1 : easeOutCubic(span(p, 0.08, 0.42));
      ledger.current.style.setProperty('--lg', v.toFixed(4));
    },
    { range: 'through', smooth: 110 },
  );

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
            <p className="project__role">I led the 3D viewer and the imaging pipeline.</p>
            <a className="link more" href={`${routes.experience}#nephrorx`}>
              Read the NephroRx write-up
            </a>
          </div>
        </div>

        {/* After the hackathon I benchmarked the volume against expert masks, found three errors, and fixed them. */}
        <table className="ledger" ref={ledger}>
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
              <th scope="col" className="ledger__chg">
                Change
              </th>
            </tr>
          </thead>
          <tbody>
            <tr data-changed>
              <th scope="row">Mean volume error</th>
              <td>{pct(nephro.meanErrBefore)}</td>
              <td>{pct(nephro.meanErrAfter)}</td>
              <td className="ledger__chg">
                <Drop before={nephro.meanErrBefore} after={nephro.meanErrAfter} />
                <span className="num">{factor(nephro.meanErrBefore, nephro.meanErrAfter)}× lower</span>
              </td>
            </tr>
            <tr data-changed>
              <th scope="row">Worst of {nephro.scans} scans</th>
              <td>{pct(nephro.maxErrBefore)}</td>
              <td>{pct(nephro.maxErrAfter)}</td>
              <td className="ledger__chg">
                <Drop before={nephro.maxErrBefore} after={nephro.maxErrAfter} />
                <span className="num">{factor(nephro.maxErrBefore, nephro.maxErrAfter)}× lower</span>
              </td>
            </tr>
            <tr>
              <th scope="row">Median time per scan, one CPU core</th>
              <td>{nephro.medianSecBefore.toFixed(2)} s</td>
              <td>{nephro.medianSec.toFixed(2)} s</td>
              <td className="ledger__chg">
                <span className="num">+{(nephro.medianSec - nephro.medianSecBefore).toFixed(2)} s</span>
              </td>
            </tr>
          </tbody>
        </table>
        <p className="stats__note">
          Measured after the hackathon on {nephro.scans} public {nephro.dataset} CT scans, against the
          volume of their expert ground-truth masks. Error on a log scale, 0.01% to 10%.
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
              {flow.cooldownS}&nbsp;seconds.
            </p>
            <dl className="project__facts">
              <div>
                <dt>Threshold</dt>
                <dd className="num">±{flow.thresholdDeg}°</dd>
              </div>
              <div>
                <dt>Readings</dt>
                <dd className="num">{flow.hz} a second</dd>
              </div>
              <div>
                <dt>Mean over</dt>
                <dd className="num">{flow.windowS} s</dd>
              </div>
              <div>
                <dt>Lockout</dt>
                <dd className="num">{flow.cooldownS} s</dd>
              </div>
            </dl>
            <p className="project__links">
              <a className="link more" href={`${routes.experience}#flowsheet`}>
                Read the Flowsheet write-up
              </a>
              <a className="link" href={flow.demo} target="_blank" rel="noopener">
                Try it with your camera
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
