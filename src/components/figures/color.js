import { cssVar } from '../../lib/hooks.js';

// Canvas figures take their colours from the CSS tokens, so the palette lives in one place.
export function rgba(hex, a = 1) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

export function palette() {
  return {
    ink: cssVar('--ink'),
    ink2: cssVar('--ink-2'),
    ink3: cssVar('--ink-3'),
    paper: cssVar('--paper'),
    accent: cssVar('--accent'),
    accentInk: cssVar('--accent-ink'),
  };
}

export const MONO = (size, weight = 400) => `${weight} ${size}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;
