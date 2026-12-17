// One requestAnimationFrame loop for the whole page.
// A job is called every frame with (now, dt) and returns true while it still needs frames.
// When every job is idle the loop stops, so a page at rest does no work at all.

const jobs = new Set();
let raf = 0;
let last = 0;

function frame(now) {
  raf = 0;
  const dt = last ? Math.min(now - last, 64) : 1000 / 60;
  last = now;
  let again = false;
  for (const job of jobs) {
    if (job(now, dt)) again = true;
  }
  if (again) {
    if (!raf) raf = requestAnimationFrame(frame);
  } else if (!raf) {
    last = 0;
  }
}

export function wake() {
  if (!raf) raf = requestAnimationFrame(frame);
}

export function addJob(job) {
  jobs.add(job);
  wake();
  return () => jobs.delete(job);
}
