import { defineConfig } from 'vite';

// Two pages: the game (index.html) and the read-only TV screen (tv.html, served at /tv/<code>).
export default defineConfig({
  // Build-time sub-path, for example BASE_PATH=/flutter. Defaults to the site root.
  base: (process.env.BASE_PATH ?? '/').replace(/\/?$/, '/'),
  build: {
    rolldownOptions: {
      input: { main: 'index.html', tv: 'tv.html' },
    },
  },
});
