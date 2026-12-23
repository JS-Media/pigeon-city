import { defineConfig } from 'vite';

export default defineConfig(({ isSsrBuild }) => ({
  base: './',
  // En développement et en aperçu, le serveur de salons tourne à côté.
  server: { proxy: { '/ws': { target: 'ws://127.0.0.1:8787', ws: true } } },
  preview: { proxy: { '/ws': { target: 'ws://127.0.0.1:8787', ws: true } } },
  // Le serveur tient dans un seul fichier, sans node_modules à installer.
  ssr: isSsrBuild ? { noExternal: true } : {},
}));
