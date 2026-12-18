/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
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
      if (!base) config.logger.warn('SITE_URL is not set: shared links will have no preview image. See docs/development.md → Deploying.');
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

/**
 * Cloudflare Web Analytics: page views and referrers, no cookies, nothing stored in the browser.
 * The snippet goes into production builds only, when SITE_ANALYTICS_TOKEN is set. The token
 * is public (every page carries it) and only lets the beacon report for this site's hostname.
 */
function webAnalytics(token: string | undefined): Plugin {
  if (token && !/^[0-9a-f]{32}$/.test(token)) throw new Error(`SITE_ANALYTICS_TOKEN must be 32 hex characters, got ${token}`);
  return {
    name: 'neurotype:web-analytics',
    apply: 'build',
    transformIndexHtml(): HtmlTagDescriptor[] {
      if (!token) return [];
      return [
        {
          tag: 'script',
          attrs: { defer: true, src: 'https://static.cloudflareinsights.com/beacon.min.js', 'data-cf-beacon': JSON.stringify({ token }) },
          injectTo: 'body',
        },
      ];
    },
  };
}

/**
 * The version sent with feedback: package.json's version plus the short git commit when the
 * build runs in a checkout ("1.0.0+4ca4d55"), so a report can be tied to the code it came from.
 */
function appVersion(): string {
  const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
  try {
    const sha = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    return /^[0-9a-f]{4,12}$/.test(sha) ? `${version}+${sha}` : version;
  } catch {
    return version;
  }
}

// Relative base so the static build works from any path (GitHub Pages, Netlify, S3, etc.).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'SITE_');
  return {
    base: './',
    define: { __APP_VERSION__: JSON.stringify(appVersion()) },
    plugins: [react(), tailwindcss(), linkPreview(env.SITE_URL || undefined), webAnalytics(env.SITE_ANALYTICS_TOKEN || undefined)],
    test: {
      include: ['src/**/*.test.ts', 'worker/**/*.test.ts', 'apps-script/**/*.test.ts'],
    },
  };
});
