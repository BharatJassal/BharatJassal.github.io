import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '@fontsource-variable/newsreader/opsz.css';
import '@fontsource-variable/ibm-plex-sans/index.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';

import './styles/base.css';

// Start-up shared by both pages.
export function mount(Page) {
  // Intro styles key off this class, so without the script nothing stays hidden.
  document.documentElement.classList.add('js');

  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <Page />
    </StrictMode>,
  );

  // The opening reveal waits for its fonts so it never animates a fallback face.
  // It never waits longer than 1.2 s.
  const fonts = document.fonts
    ? Promise.all([
        document.fonts.load('400 100px "Newsreader Variable"'),
        document.fonts.load('400 17px "IBM Plex Sans Variable"'),
      ])
    : Promise.resolve();

  const reveal = () =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() => document.documentElement.classList.add('is-ready')),
    );
  Promise.race([fonts, new Promise((r) => setTimeout(r, 1200))]).then(reveal, reveal);
  setTimeout(reveal, 2500);
}
