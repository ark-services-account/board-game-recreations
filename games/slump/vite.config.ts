import { defineConfig } from 'vite';

// Two pages: the game (index.html) and the read-only TV screen (tv.html, served at /tv/<code>).
export default defineConfig({
  build: {
    rolldownOptions: {
      input: { main: 'index.html', tv: 'tv.html' },
    },
  },
});
