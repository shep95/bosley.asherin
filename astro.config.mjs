// @ts-check
import { defineConfig } from "astro/config";
import vercel from "@astrojs/vercel";
import sitemap from "@astrojs/sitemap";
import react from "@astrojs/react";

export const SITE = "https://bosley.asherin.com";

export default defineConfig({
  site: SITE,
  trailingSlash: "never",
  // pages are static html; only /api/* runs as serverless functions.
  output: "static",
  adapter: vercel({
    // no analytics, no speed insights: nothing third-party runs in a visitor's browser.
    webAnalytics: { enabled: false },
    // src/middleware.ts runs inside the server function, in front of the apis
    // and visitor pages. edge mode let vercel's cache hand one route's answer
    // to another (an api returned the wallpaper), so it stays classic.
    middlewareMode: "classic",
    imageService: false,
    // /api/feed waits on slow public indexes (GDELT) before falling back.
    maxDuration: 30,
  }),
  integrations: [
    // react renders only the global desk. it is mounted by an ordinary bundled
    // script (src/desk/mount.tsx), not an astro island, because islands ship an
    // inline loader that the csp (script-src 'self') would block.
    react(),
    sitemap({
      filter: (page) => !/\/(styleguide|api|watch|status|admin)(\/|$)/.test(page),
    }),
  ],
  build: {
    // every stylesheet ships as a file so the csp can stay `style-src 'self'`.
    inlineStylesheets: "never",
    format: "directory",
  },
  image: {
    // sharp re-encodes every post image at build. it never copies exif, gps,
    // xmp, iptc or icc data into the output, so published images carry no metadata.
    service: { entrypoint: "astro/assets/services/sharp" },
  },
  markdown: {
    // syntax highlighters write inline style="" attributes, which the csp forbids.
    // code blocks are styled from the site stylesheet instead.
    syntaxHighlight: false,
  },
  vite: {
    resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
    build: {
      // images under 4 kb are written into the page as data: urls ("images as code").
      // scripts and stylesheets are never inlined: the csp is script-src/style-src 'self'.
      assetsInlineLimit: (file, content) => (/\.(m?js|css)$/.test(file) ? false : content.length < 4096),
    },
  },
  devToolbar: { enabled: false },
  prefetch: { prefetchAll: false, defaultStrategy: "hover" },
});
