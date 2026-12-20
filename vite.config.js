import { defineConfig } from 'vite';

const sha = (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7);
const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
const BUILD = sha ? `${stamp} ${sha}` : stamp;

export default defineConfig({
  define: { __BUILD__: JSON.stringify(BUILD) },
  plugins: [
    {
      name: 'build-stamp',
      transformIndexHtml: (html) => html.replace('%BUILD%', BUILD),
    },
  ],
  build: { target: 'es2020', chunkSizeWarningLimit: 1500 },
});
