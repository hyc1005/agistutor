import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.VITE_BASE ?? (process.env.GITHUB_ACTIONS ? '/agistutor/' : '/'),
});
