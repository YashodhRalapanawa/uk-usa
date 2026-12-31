import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import { SITE } from './src/config/site.ts';

export default defineConfig({
  site: SITE.url,
  output: 'static',
  trailingSlash: 'always',
  integrations: [sitemap()],
  // The default setting removes the space when a line of text ends just before a
  // link or a value, giving "over£100,000".
  compressHTML: true,
  build: { inlineStylesheets: 'never' },
  // Keep scripts in their own files so the security policy in public/_headers
  // can block all inline scripts.
  vite: { build: { assetsInlineLimit: 0 } },
});
