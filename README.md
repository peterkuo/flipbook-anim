# Flipbook Studio

A calm, minimalist hand-drawn flipbook animation studio that runs 100% locally in your browser — **no subscriptions, no ads, no account, and zero watermarks on exports**.

Live site (pending initial GitHub Pages publication): `https://peterkuo.github.io/flipbook-anim/`

## Features

- **Ready in 1 second with a preloaded demo**: Opens with a 12-frame hand-drawn bouncing ball (squash & stretch, motion arcs, dust puffs, and swaying background sketch across 2 layers) so you can hit **Play** or scrub immediately.
- **Classic hand-drawn tools**: Pen, Pencil, Marker (smooth translucent glazing), Eraser (real per-layer erase), and Scanline Paint Bucket Fill — with Pointer Events stylus/Apple Pencil pressure sensitivity and smooth quadratic Bézier strokes.
- **Onion skin preview**: Red previous-frame and blue next-frame ghost overlays with configurable frame counts (0–3) and opacity, plus optional light-table grid guide and paper tints (White, Cream, Newsprint, Transparent).
- **Unlocked multi-layer support (up to 6 layers)**: Visibility toggle, lock toggle, opacity slider, duplicate, reorder up/down, merge down, double-click rename, and miniature layer thumbnails.
- **Minimalist timeline**: Play / Pause (`Space`), loop toggle, 2–24 FPS selector, add/duplicate/reorder/delete frames, live filmstrip thumbnails, and 30-step Undo/Redo.
- **Watermark-free local exports**:
  - **Animated GIF (`.gif`)**: Built-in zero-dependency pure JS GIF89a encoder with adaptive median-cut palette quantization, loop setting, scale options (100% / 75% / 50%), and transparent background support. Works completely offline and inside the standalone HTML file.
  - **Video (`.mp4` / `.webm`)**: Uses your browser's native `MediaRecorder` and `canvas.captureStream(fps)` (no 40MB FFmpeg.wasm download, no COOP/COEP headers required). Automatically detects and labels supported format, or gracefully falls back to GIF/PNG.
  - **PNG / Sprite Sheet (`.png`)**: Export the active frame or a grid sprite sheet of all frames with optional transparency.
- **Auto-save & JSON backup**: Auto-saves locally in the browser and supports one-click `.flipbook.json` project backup and restore.
- **Keyboard shortcuts**: `Space` play/pause, `←`/`→` or `,`/`.` frame step, `B`/`P`/`M`/`E`/`G` tools, `O` onion skin, `[`/`]` brush size, `Ctrl/⌘+Z` undo, `Ctrl/⌘+Shift+Z` redo, `Ctrl/⌘+S` download offline HTML.

## Platforms & Offline Use

- Works on desktop, tablet, and phone browsers (Safari on iOS/iPadOS, Chrome on Android/desktop, Edge, Firefox).
- Responsive layout: single-screen light-table studio on desktop (`1280×800`), thumb-friendly strip + slide-up Layers/Onion drawer on mobile (`390×844`).
- **Add to Home Screen**:
  - iPhone / iPad (Safari): Share → Add to Home Screen → Add.
  - Android (Chrome): ⋮ menu → Install or Add to Home screen.
- **Standalone offline HTML**: Open **?** → **Download offline HTML** (or press `Ctrl+S` / `⌘S`). The downloaded file stays pinned to that release and works offline with zero network calls.
- **Updates**: Opening from a browser checks for updates automatically; an installed home-screen icon only updates when you tap **Check for updates and install** inside **?**.

## Languages

- **Beta (`v001 · Beta`)**: Full English (`en`) and Traditional Chinese (`zh-TW`) tool UI. Shared Help, install instructions, version history, and public directory names cover all 18 languages (`en`, `zh-TW`, `zh-CN`, `ja`, `ko`, `es`, `pt`, `fr`, `de`, `it`, `ru`, `tr`, `ar`, `hi`, `bn`, `id`, `vi`, `th`). Other locales fall back cleanly to English during Beta.

## Privacy & Analytics

- All drawings, layers, frames, and exports stay strictly on your device. There are no accounts, no ads, and no uploads.
- On the official public site (`https://peterkuo.github.io/flipbook-anim/`), an anonymous page-view count is sent once per visible load to [GoatCounter](https://www.goatcounter.com/) with only the fixed path `/flipbook-anim/`, fixed title `flipbook-anim`, and a random cache-buster. No cookies, query parameters, or drawing data are ever sent. Local preview, offline HTML, and archived versions never send analytics.

## Known Limitations (v001 · Beta)

- Browser `localStorage` auto-save has limited quota (typically ~5 MB). For large multi-layer animations with many frames, export a `.flipbook.json` backup regularly.
- Native `MediaRecorder` video format varies by browser (MP4/H.264 on modern Safari & Chrome; WebM on some browsers; unsupported environments fall back to GIF or PNG Sprite Sheet).
- Full 18-language tool UI translation is deferred until graduation from Beta.

## Local Development

```sh
node tools/icons.mjs          # generate icons once (--force to overwrite)
node tools/prepare-preview.mjs # prepare version & build offline.html
node --test tools/verify.mjs  # run automated checks
node tools/preview.mjs        # start local preview server on http://127.0.0.1:4173
```

## Author & License

I write under the pen name **TaiOne**, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

Licensed under the [MIT License](LICENSE).
