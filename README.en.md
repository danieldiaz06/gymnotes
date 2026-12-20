<p align="center"><img src="public/icono.svg" width="112" alt="GymNotes icon"></p>

<h1 align="center">GymNotes</h1>

<p align="center">A minimalist gym log: your routines, your exercises, your sets and your rest.</p>

<p align="center"><a href="https://gymnotes-xi.vercel.app"><b>Open GymNotes</b></a> · <a href="README.md">Leer en español</a></p>

Installable web app (PWA) for iPhone, Android and desktop. It works **offline** and, once you sign in,
**syncs** across devices through the same [server](https://github.com/danieldiaz06/servidor) (Supabase)
as my Calendar, Reminders and Notes apps. No ads, no trackers. The interface is in Spanish.

## Features

- **Routines** with your exercises in the order you do them.
- **Your own exercises**: no built-in catalogue. Each one is logged as weight × reps, reps only or time.
- **One logging template** for everything: big − / + buttons, "last time" shown in grey, tap a set to fix it.
- **Rest timer** that starts when you save a set (per-exercise duration), ±15 s, vibration and a beep.
  It stores the end time, so closing the app doesn't lose it.
- **Stopwatch** for timed exercises, **history** per workout and per exercise, best set and estimated 1RM.
- Light / dark, kg / lb, JSON export and import.

## Install

Open [gymnotes-xi.vercel.app](https://gymnotes-xi.vercel.app). On iPhone (Safari): Share → **Add to Home Screen**.
On Android (Chrome): menu → **Install app**. On desktop (Chrome / Edge): the install icon in the address bar.

## How it's built

- **Vite + TypeScript + Preact** (~110 kB gzipped).
- **IndexedDB (Dexie)**: the UI only reads and writes locally.
- **Offline-first sync** (`src/datos/sync.ts`): dirty rows are pushed when online, rows newer than the
  per-table cursor are pulled, last write to reach the server wins; Realtime triggers a pull.
- **Supabase** `gym_*` tables with row-level security, server-set `updated_at` and soft deletes.
- **Service worker** (vite-plugin-pwa) caches the whole app and auto-updates.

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
