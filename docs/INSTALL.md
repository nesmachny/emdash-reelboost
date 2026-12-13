# Installing ReelBoost on an EmDash site

ReelBoost is a **native** EmDash plugin (EmDash ≥ 1.6, Astro, Cloudflare Workers). It adds an admin page
("ReelBoost") and writes the video bubble into the head of public pages through the `page:fragments` hook.
Native plugins are not installed from the EmDash plugin registry: you add the package and a few lines of config.

## 1. The package

```bash
pnpm add emdash-reelboost
```

Or straight from GitHub, pinned to a release: `pnpm add github:nesmachny/emdash-reelboost#v0.1.5`.

## 2. The plugin file

`src/plugins/reelboost/index.ts`:

```ts
import { createReelBoost } from "emdash-reelboost";

export const createPlugin = () => createReelBoost();
export default createPlugin;
```

## 3. `astro.config.mjs`

```js
import { fileURLToPath } from "node:url";

const reelBoostPlugin = {
	id: "reelboost",
	version: "0.1.5", // the installed package's version
	format: "native",
	entrypoint: fileURLToPath(new URL("./src/plugins/reelboost/index.ts", import.meta.url)),
	adminEntry: fileURLToPath(import.meta.resolve("emdash-reelboost/admin")),
	adminPages: [{ path: "/", label: "ReelBoost", icon: "play-circle" }],
};
// …
emdash({ /* … */ plugins: [/* … */ reelBoostPlugin] }),
```

`@astrojs/react` must be registered (the admin page is React). Nothing else in the site's Vite config is
needed: the package has no `?raw` imports and no CommonJS dependencies.

## 4. What the host layout must render

The layout of public pages must render EmDash's head contributions: `<EmDashHead page={…} />` from
`emdash/ui`. Only pages a live reel is meant for get the bubble: a small inline script with the reel's
configuration (about 1 KB) and the widget's file,
`<script defer src="https://navale.world/reelboost/widget.<hash>.js" integrity="sha384-…" crossorigin>`
(7 KB brotli, cached for a year, pinned by its hash and integrity). The widget waits for the page's `load`
event and draws in its own closed shadow root.

The widget's address is an option:

```ts
createReelBoost({ widgetBase: "https://cdn.example.com/reelboost" }); // your own copy of cdn/public/reelboost/
createReelBoost({ widgetBase: null });                                 // the widget inline in every page
```

### Content-Security-Policy

If the site's public pages send a CSP, allow `script-src https://navale.world` (or your `widgetBase`) and the
inline configuration script (or nonce it), `frame-src https://www.youtube-nocookie.com` for YouTube reels and
`media-src https://*.cloudflarestream.com` for own videos. `astro dev` sends no CSP: check production headers.

EmDash's admin pages always send `connect-src 'self'`. Own-file uploads therefore go through the plugin's own
routes in 5 MiB pieces, and the admin needs nothing more.

## 5. Own videos (Cloudflare Stream)

YouTube reels need nothing. Own videos need a Cloudflare Stream subscription on some account:

```jsonc
// wrangler.jsonc
"media": { "binding": "REELBOOST_CLIPS", "remote": true },
"vars": { "REELBOOST_CF_ACCOUNT_ID": "<the Stream account id>" }
```

- The binding name is `REELBOOST_CLIPS` on purpose: `MEDIA` is often the site's R2 bucket. It cuts the
  bubble's 5-second silent loop; `remote: true` because the Media binding has no local emulation.
- Secret `REELBOOST_STREAM_TOKEN`, an API token with **Stream: Edit**:
  `npx wrangler secret put REELBOOST_STREAM_TOKEN`, and in `.dev.vars` locally (keep it out of git).
- Without the token YouTube reels still work; uploads answer "Stream is not connected".
- One Stream account may serve several sites: every upload is tagged with the site's host.
- Reels are vertical, own videos up to 5 minutes. Shoot 9:16, 1080×1920, and keep the face in the centre of
  the first five seconds: that is what the bubble shows.

## 6. Running it locally

```bash
rm -rf node_modules/.vite
npx astro dev
open "http://localhost:4321/_emdash/api/setup/dev-bypass?redirect=/_emdash/admin/plugins/reelboost/"
```

With remote bindings and a Wrangler login that sees several accounts, start it with
`CLOUDFLARE_ACCOUNT_ID=<account> npx astro dev`. After updating the package, stop the dev server and delete
`node_modules/.vite`.

## 7. First-run checklist

- [ ] The admin menu shows "ReelBoost" and the page opens (admin texts in English and Russian).
- [ ] Settings (administrators only): corner, gaps, accent colour. One floating widget per corner: raise the
      bottom gap above any bottom bar the site has, and keep other chat or WhatsApp buttons out of that corner.
- [ ] Add a YouTube reel and switch it on; within a minute the bubble is on the pages it is meant for and on no
      others (check one page per language).
- [ ] Before a click the page asks only its own host and the widget's host for anything; YouTube and Stream
      load after the click.
- [ ] Player: Escape closes it and focus returns to the bubble; the button opens its link.
- [ ] Phone (390×844): the card fits the screen.

## Analytics

The widget fires `reelboost-view`, `reelboost-open`, `reelboost-cta`, `reelboost-close`, `reelboost-half` and
`reelboost-complete` as a `reelboost` CustomEvent on `window`.

With [EuroMetrics](https://eurometrics.eu) on the page (privacy-first EU analytics by the same author) the events
arrive there on their own, with no setup and no cookies. The widget sends them through
`window.umami.track`, so any other Umami-compatible tracker receives them too.
