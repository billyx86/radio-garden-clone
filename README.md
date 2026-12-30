# Radio Garden Clone

Mobile-first **3D globe** of live radio stations — a cosmic Radio Garden-style experience.

**Repo:** https://github.com/billyx86/radio-garden-clone

## Features

- Procedural 3D Earth with stars + atmosphere (Three.js / React Three Fiber)
- ~80 glowing green station markers worldwide
- Tap a station → camera flies in + live stream plays
- Sticky bottom player (play/pause, volume, favorites)
- Search by city / station / country (mobile bottom sheet)
- Genre + region filter chips that cross-filter each other
- Favorites, volume and the last selected station persisted in `localStorage`
- Bounded retry (with backoff) for transient stream errors before the error banner
- Restored station shows as the current selection on reload — no autoplay
- Auto-rotate when idle; respects `prefers-reduced-motion`
- Full-bleed mobile UI, 44px touch targets, safe-area insets
- HLS (`.m3u8`) + direct MP3/AAC streams via `hls.js`
- Media Session Now Playing metadata, artwork, and lock-screen play/pause controls

## How it works

- **Media Session & Now Playing**: `AudioEngine` publishes the active station's name, city/country, album, and cover artwork (optional per-station `Station.artwork` when provided, falling back to an inline `data:image/svg+xml` emblem) via `navigator.mediaSession`, keeps `playbackState` and `document.title` in sync, and binds OS/headset `play` and `pause` actions to independent store handlers (`play` no-ops when already playing so a duplicate Play never pauses; seek/stop actions are live-radio no-ops).

  `Station.artwork` is optional and falls back to the built-in inline SVG emblem when absent or blank; when `width` and `height` are both provided, `MediaImage.sizes` is derived as `"${width}x${height}"`:

  ```ts
  // Optional Station.artwork shape (src/data/stations.ts)
  {
    id: "example-fm",
    name: "Example FM",
    city: "Reykjavik",
    country: "Iceland",
    lat: 64.1466,
    lng: -21.9426,
    streamUrl: "https://example.com/live.mp3",
    artwork: {
      src: "https://example.com/artwork.png",
      width: 512,        // optional; combined with height -> sizes: "512x512"
      height: 512,       // optional
      type: "image/png", // optional
    },
  }
  ```

  **Missing & broken artwork behavior**:
  - Absent or blank `artwork.src` falls back to the built-in inline SVG emblem (`data:image/svg+xml`).
  - A malformed `artwork.src` (anything other than an absolute `http(s)://` URL or `data:image/...` URI) is rejected at metadata time and falls back to the same inline SVG emblem.
  - A valid-but-unloadable artwork URL (e.g. HTTP 404 or non-image response) is emitted as-is to `navigator.mediaSession` and the browser fails to load it silently — no error banner is shown and stream playback is unaffected (see [e2e/artwork-session.spec.ts](e2e/artwork-session.spec.ts)).
- **Bounded retry & error banner**: transient network failures run a bounded retry budget with backoff (`hls.startLoad()` for HLS, element reload for MP3/AAC) before surfacing the error banner. Once surfaced, the banner provides an inline **Retry** button that clears the error and re-attempts the current stream without switching stations.
- **Persistence contract**: favorites, volume/mute, and the last selected station ID are stored in `localStorage` (`radio-garden-v1`). On reload, the station ID is resolved against the static catalog and restored as selected-not-playing (`status: "idle"`) with no autoplay; stale IDs clear only the selection while preserving favorites and volume.

## Quick start

```bash
git clone https://github.com/billyx86/radio-garden-clone.git
cd radio-garden-clone
npm install
npm run dev
```

Then open the app (dev server binds all interfaces on port 8080).

```bash
npm run build    # production build → dist/
npm run typecheck
npm test         # vitest suite (110 tests over the store, components, retry decision, audio engine and media session)
E2E_PORT=8181 npm run test:e2e  # Playwright e2e suite (stubbed streams; e2e/artwork-session.spec.ts opts into ?artwork-fixture=1)
```

> The `?artwork-fixture=1` and `?artwork-broken=1` query parameters are test-only opt-in hooks (`getCatalogStations()` in `src/data/stations.ts`) used by `e2e/artwork-session.spec.ts` to exercise per-station Media Session artwork and unloadable-artwork handling; without them, the production catalog is unchanged.

## Stack

| Layer | Tech |
|-------|------|
| UI | React 19, Tailwind CSS v4, Outfit font |
| 3D | three, @react-three/fiber v9, @react-three/drei |
| State | zustand (persisted favorites/volume/last station) |
| Audio | HTMLAudioElement + hls.js |
| Build | Vite 6, TypeScript |

## Design

- Background: deep space blue-black
- Accent: radio green (living station dots)
- Glass player chrome floating over the globe
- One signature moment: green lights on a quiet Earth

## Project layout

```
src/
  components/
    Globe.tsx         # Earth, markers, orbit, camera fly-to
    Player.tsx        # Sticky bottom player
    Search.tsx        # Mobile search sheet
    StationList.tsx
    AudioEngine.tsx   # Stream attach (mp3/aac/HLS)
  data/stations.ts    # Curated worldwide stations + search/filter/facet logic
  store/radio.ts
  lib/geo.ts          # lat/lng → Vector3
  App.tsx
  styles.css          # Cosmic design tokens
```

## Notes

CI runs typecheck, tests, and a production build on every push and PR.

Some streams may be geo-restricted or temporarily offline — try another city.
Deploy `dist/` to any static host (Vercel, Netlify, Cloudflare Pages).
