import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// Preload the two faces each page opens with, so its intro can start without waiting on CSS discovery.
// Only the Latin subsets are preloaded; other subsets still load on demand through unicode-range.
function preloadHeroFonts() {
  const wanted = [/newsreader-latin-opsz-normal-.*\.woff2$/, /ibm-plex-sans-latin-wght-normal-.*\.woff2$/];
  let base = '/';
  return {
    name: 'preload-hero-fonts',
    enforce: 'post',
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml(html, ctx) {
      if (!ctx.bundle) return html;
      // A relative base needs one '../' per folder level of the page being written.
      const prefix =
        base === './' || base === ''
          ? `./${'../'.repeat(Math.max(0, ctx.path.split('/').length - 2))}`
          : base;
      const files = Object.keys(ctx.bundle).filter((f) => wanted.some((re) => re.test(f)));
      return {
        html,
        tags: files.map((f) => ({
          tag: 'link',
          attrs: { rel: 'preload', href: `${prefix}${f}`, as: 'font', type: 'font/woff2', crossorigin: '' },
          injectTo: 'head',
        })),
      };
    },
  };
}

// Three pages: the home page with the figures, /experience/ with the full write-ups, and /resume/.
// Real HTML files keep both URLs working on any static host, with no rewrite rules.
export default defineConfig({
  plugins: [react(), preloadHeroFonts()],
  build: {
    rollupOptions: {
      input: {
        home: fileURLToPath(new URL('./index.html', import.meta.url)),
        experience: fileURLToPath(new URL('./experience/index.html', import.meta.url)),
        resume: fileURLToPath(new URL('./resume/index.html', import.meta.url)),
      },
    },
  },
});
