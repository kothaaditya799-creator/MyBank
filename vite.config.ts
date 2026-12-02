import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// base './' keeps every path relative, so the app works at
// https://<username>.github.io/<repository-name>/ without changes.
export default defineConfig({
  base: './',
  plugins: [preact()],
  build: { target: 'es2020', assetsInlineLimit: 0, sourcemap: false },
});
