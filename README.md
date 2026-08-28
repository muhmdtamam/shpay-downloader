# shpayxz — cargo intake

All-in-one media downloader. Paste a link (TikTok, Instagram, YouTube, X,
Pinterest, Douyin, TeraBox, MediaFire, dll) and get back the direct files.

## Stack

- **Frontend**: React + TypeScript (`.tsx`), built with Vite. All UI lives in
  `src/` as components — `index.html` at the root is just the Vite bootstrap
  shell, not the app itself.
- **Backend**: Node.js serverless functions (`.js`) under `api/`, deployed as
  Vercel Functions. `api/dl/[token].js` runs on the Edge runtime to stream
  large files without buffering.

## Structure

```
src/
  components/
    Barcode.tsx        decorative barcode mark
    Stamp.tsx           success "stamp" seal (SVG)
    IntakeForm.tsx       url input + submit + scanning state
    ResultManifest.tsx   renders the result (file list or video/audio pair)
  App.tsx                page layout
  types.ts                shared API response types
  styles.css               design tokens + styles
api/
  downloader.js            routes each URL to a source, normalizes the result
  _ab.js                    wraps npm `ab-downloader` and normalizes its output
  _providers.js             direct-API fallback providers (used only if ab-downloader fails)
  _lib.js                   shared helpers (tokens, mime map, provider racing)
  version.js
  dl/[token].js             edge file streamer
```

## Source priority

For every platform except TeraBox, `api/downloader.js` tries **npm
`ab-downloader`** first (via `api/_ab.js`). Only if that throws, times out, or
comes back with nothing usable does it fall back to the direct-API providers
in `api/_providers.js`.

- **Spotify** has no direct-API provider in this project at all — it's
  ab-downloader only.
- **YouTube** fixes the MP3 problem specifically: it tries a **direct
  savefrom.net scrape** (`@bochilteam/scraper-savefrom`) first, since
  savefrom reliably returns a real audio-only track alongside video and
  doesn't depend on any third-party wrapper API that can die on its own. If
  that fails, it tries ab-downloader, then falls back to racing the older
  direct-API providers — and always runs a best-effort audio-enrichment step
  afterward (savefrom again) if the winning result has no audio track.
- **TeraBox** stays on the direct API only — not covered by ab-downloader.

## Develop

```
npm install
npm run dev       # frontend at :5173, proxies /api to :3000
vercel dev         # or run functions locally with the Vercel CLI
```

## Build

```
npm run build      # outputs static frontend to dist/
```

## Thanks To

- God
- Me [coder & developer]
- Claude Code [fix & debugger]
