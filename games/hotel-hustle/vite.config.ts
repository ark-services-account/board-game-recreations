import { defineConfig } from 'vite';

export default defineConfig({
  // Build-time sub-path, for example BASE_PATH=/hotel-hustle. Defaults to the site root.
  base: (process.env.BASE_PATH ?? '/').replace(/\/?$/, '/'),
});
