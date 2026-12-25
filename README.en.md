<p align="center"><img src="public/icono.svg" width="112" alt="GymNotes icon"></p>

<h1 align="center">GymNotes</h1>

<p align="center">A minimalist gym log: your routines, your exercises, your sets and your rest.</p>

<p align="center"><a href="https://gymnotes-xi.vercel.app"><b>Open GymNotes</b></a> · <a href="README.md">Leer en español</a></p>

<p align="center"><img src="docs/screenshots/gymnotes.png" alt="GymNotes screenshots: home, workout, exercise progress and history"></p>

Installable web app (PWA) for iPhone, Android, Linux and Windows. It works **offline** and, once you sign in,
**syncs** across devices through the same [server](https://github.com/danieldiaz06/servidor) (Supabase)
as my Calendar, Reminders and Notes apps. No ads, no trackers. The interface is in Spanish.

## Features

- **Rotating routines**: the home screen suggests the next one, the routine you haven't done for longest.
- **Your own exercises**: no built-in catalogue. Each one is logged as weight × reps, reps only or time.
- **Colour-coded categories**: each exercise is strength, warm-up or isometric, and shows its colour
  (orange, teal or violet) in the workout and in routines, so each block stands out.
- **Guided workout on one screen**: every exercise with its set table, pre-filled from last time,
  plus a "Previous" column. Adjust and tick ✓.
- **Live PRs**: a set that beats your previous best is flagged as **PR**.
- **Warm-up sets**, excluded from records and volume.
- **Automatic rest timer** on each tick (per-exercise duration), ±15 s, vibration and a beep.
  It stores the end time, so closing the app doesn't lose it.
- **In-row stopwatch** for timed exercises.
- **Progress**: per-exercise chart (estimated 1RM, top weight or volume), rep records, weekly summary,
  week streak and an activity grid.
- **Undo** when deleting a set or removing an exercise, plus notes on each workout.
- Keeps the screen awake while training. Light / dark, kg / lb, JSON export and import.

## Install

Open [gymnotes-xi.vercel.app](https://gymnotes-xi.vercel.app). On iPhone (Safari): Share → **Add to Home Screen**.
On Android (Chrome): menu → **Install app**. On desktop (Chrome / Edge): the install icon in the address bar.

**Android app:** [download GymNotes.apk](https://github.com/danieldiaz06/gymnotes/releases/latest/download/GymNotes.apk) (Android 8 or later). It opens this same web app full screen with the phone's
Chrome, so it is tiny and shares the account and data with it.

**Linux:** [download GymNotes-linux.sh](https://github.com/danieldiaz06/gymnotes/releases/latest/download/GymNotes-linux.sh) and run `bash GymNotes-linux.sh`. It adds the app to the menu in its own window,
using Chrome, Chromium, Brave, Edge or Vivaldi; other browsers open it in a tab. Remove it with `bash GymNotes-linux.sh desinstalar`.

It updates itself everywhere: you always get the latest version of the web app.

## How it's built

- **Vite + TypeScript + Preact** (~110 kB gzipped).
- **IndexedDB (Dexie)**: the UI only reads and writes locally.
- **Offline-first sync** (`src/datos/sync.ts`): dirty rows are pushed when online, rows newer than the
  per-table cursor are pulled, last write to reach the server wins; Realtime triggers a pull.
- **Supabase** `gym_*` tables with row-level security, server-set `updated_at` and soft deletes.
- **Service worker** (vite-plugin-pwa) caches the whole app and auto-updates.
- **Android and Linux**: a Trusted Web Activity in [`android/`](android) and a script in [`linux/`](linux); the web app is not bundled.

## Development

```bash
cp .env.example .env   # your Supabase URL and publishable key
npm install
npm run dev
npm test
npm run build
```

## Known limits

On iPhone an installed web app can't play sound while the screen is locked: the rest timer keeps
counting, but the beep only plays with the app open.

## License

MIT
