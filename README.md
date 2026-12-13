# ReelBoost for EmDash

**A video bubble for [EmDash](https://github.com/emdash-cms/emdash) sites.** A small round video plays
silently in a corner of the page. One tap opens it into a vertical player with sound and a button: "Book a
session", "Message me on WhatsApp", or any link you need. Editors manage the videos from the EmDash admin.

It's a messenger video note, on your own website.

## Features

- **Own video or YouTube.** Upload a file straight from the phone, or paste a YouTube link. Own videos are
  processed and hosted by Cloudflare Stream; ReelBoost cuts the bubble's loop and the poster by itself.
- **Different reels for different pages.** Whole site, chosen sections, or single pages.
- **Multilingual.** One video, its own caption, title and button text for every language of the site.
- **Fast.** Until the visitor taps, the page fetches nothing from YouTube or Stream. The 7 KB widget loads
  after the page's `load` event, draws in a closed shadow root and never shifts the layout.
- **Phone-first player.** Almost full screen, no scrolling underneath, Escape and focus handled.
- **Analytics events.** View, open, button click, close, half and full watch go straight to
  [EuroMetrics](https://eurometrics.eu), privacy-first EU analytics by the same author, with no extra setup.
  They are also a DOM event for your own code, and any Umami-compatible tracker receives them too.
- **Styling in the admin.** Corner, gaps, accent colour, radius, with a live preview.

## Requirements

- EmDash 1.6 or newer, on Cloudflare Workers (Astro).
- For own videos: a Cloudflare Stream subscription and an API token with Stream: Edit. YouTube reels need nothing.

## Install

```bash
pnpm add emdash-reelboost
```

Then register it as a native plugin in `astro.config.mjs`. The full guide, with the bindings, the CSP and a
checklist: **[docs/INSTALL.md](docs/INSTALL.md)**.

## Need it set up?

ReelBoost is free and open source. If you'd rather have it installed on your EmDash site, with Cloudflare
Stream connected and help shooting a first video that works in a bubble, my team does that:
**[nesmachny.com](https://nesmachny.com/products)**.

## Development

```bash
pnpm install
pnpm test        # node --test, no browser needed
pnpm typecheck
pnpm harness     # the widget on a test page with sample videos
```

The widget lives in `src/widget/widget.js`. After changing it run `pnpm widget`: it regenerates
`src/widget/source.ts` (the inline copy, the hashed file name and its integrity) and writes the hashed file to
`cdn/public/reelboost/`. Hashed files are never removed: sites on an older version still load their own.
The default copy at `navale.world/reelboost` is published by the maintainer after each release.

Issues and pull requests are welcome; support is best effort.

## License

[MIT](LICENSE) © Sergey Nesmachny
