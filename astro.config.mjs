// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://madisonbarryauthor.com',
  trailingSlash: 'ignore',
  integrations: [sitemap()],
  vite: {
    plugins: [tailwindcss()],
    // Prevents silent missing-CSS builds on Windows junctions/symlinks.
    resolve: { preserveSymlinks: true },
  },
});
