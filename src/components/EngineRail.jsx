import { useLayoutEffect, useRef } from 'react';
import { addScene } from '../lib/scroll.js';

// A thin index in the left margin while the engine section is on screen: one mark per chapter,
// placed where that chapter starts along the section's scroll, and a line that fills with progress.
// Wide screens only; narrower layouts have no margin to put it in.
export default function EngineRail({ chapters }) {
  const rail = useRef(null);
  const fill = useRef(null);
  const items = useRef([]);
  const stops = useRef([]);
  const active = useRef(-1);

  useLayoutEffect(() => {
    // The rail sits inside the section it tracks. (A ref from the parent is not attached yet
    // when a child's layout effect runs.)
    const el = rail.current && rail.current.parentElement;
    if (!el) return undefined;
    const measure = (top, h, vh) => {
      const a = top - vh * 0.5;
      const b = top + h - vh * 0.5;
      // Where each chapter begins, as a fraction of the section's scroll.
      stops.current = chapters.map(({ id }) => {
        const c = document.getElementById(id);
        if (!c) return 0;
        const ct = c.getBoundingClientRect().top + window.scrollY;
        return Math.min(1, Math.max(0, (ct - a) / Math.max(1, b - a)));
      });
      items.current.forEach((li, i) => {
        if (li) li.style.top = `${(stops.current[i] * 100).toFixed(3)}%`;
      });
      return [a, b];
    };
    let range = null;
    let key = '';
    return addScene(
      el,
      (p) => {
        if (fill.current) fill.current.style.transform = `scaleY(${p})`;
        rail.current.toggleAttribute('data-on', p > 0.002 && p < 0.998);
        let k = -1;
        stops.current.forEach((s, i) => {
          if (p >= s - 0.001) k = i;
        });
        if (k !== active.current) {
          active.current = k;
          items.current.forEach((li, i) => li && li.toggleAttribute('data-active', i === k));
        }
      },
      {
        // Re-measure chapter stops only when the section's geometry changes.
        range: (top, h, vh) => {
          const next = `${top}|${h}|${vh}`;
          if (next !== key) {
            key = next;
            range = measure(top, h, vh);
          }
          return range;
        },
      },
    );
  }, [chapters]);

  return (
    <nav className="erail" ref={rail} aria-label="Engine chapters">
      <span className="erail__line" aria-hidden="true">
        <i ref={fill} />
      </span>
      <ol>
        {chapters.map((c, i) => (
          <li key={c.id} ref={(el) => (items.current[i] = el)}>
            <a href={`#${c.id}`}>
              <span className="num">{c.n}</span>
              <span className="erail__label">{c.label}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
