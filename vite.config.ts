import { defineConfig } from 'vite';

// base: './' sorgt dafür, dass das Spiel unter jedem GitHub-Pages-Pfad läuft
// (z. B. https://<name>.github.io/wobblyIso/).
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 4000,
  },
  server: { host: true },
});
