/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type HtmlTagDescriptor, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Link previews. Scrapers need absolute URLs for the page and its image, and the build can't
 * know where it will be hosted, so these tags are added only when SITE_URL is set:
 *
 *   SITE_URL=https://example.com/neurotype/ npm run build
 *
 * Without it the build still works; shared links just show no image.
 */
function linkPreview(siteUrl: string | undefined): Plugin {
  let base: string | null = null;
  if (siteUrl) {
    const url = new URL(siteUrl); // throws on a malformed SITE_URL
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error(`SITE_URL must be an http(s) URL, got ${siteUrl}`);
    base = url.href.endsWith('/') ? url.href : `${url.href}/`;
  }
  return {
    name: 'neurotype:link-preview',
    apply: 'build',
    configResolved(config) {
      if (!base) config.logger.warn('SITE_URL is not set: shared links will have no preview image. See README → Deploying.');
    },
    transformIndexHtml(): HtmlTagDescriptor[] {
      if (!base) return [];
      const image = new URL('og.png', base).href;
      const meta = (attrs: Record<string, string>): HtmlTagDescriptor => ({ tag: 'meta', attrs, injectTo: 'head' });
      return [
        { tag: 'link', attrs: { rel: 'canonical', href: base }, injectTo: 'head' },
        meta({ property: 'og:url', content: base }),
        meta({ property: 'og:image', content: image }),
        meta({ property: 'og:image:width', content: '1200' }),
        meta({ property: 'og:image:height', content: '630' }),
        meta({ property: 'og:image:alt', content: 'The neurotype wordmark beside a brain outline with the precentral gyrus highlighted' }),
        meta({ name: 'twitter:image', content: image }),
      ];
    },
  };
}

// Relative base so the static build works from any path (GitHub Pages, Netlify, S3, etc.).
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), tailwindcss(), linkPreview(loadEnv(mode, '.', 'SITE_').SITE_URL || undefined)],
  test: {
    include: ['src/**/*.test.ts'],
  },
}));
