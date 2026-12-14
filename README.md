# Folio

A collaborative workspace for teams, schools and communities. Pages with a block editor, databases you can see as a table, board, gallery, list, calendar, timeline, graph or form, real-time editing, comments, chat rooms and live activities, all in one place. It runs in the browser and as a desktop app, works offline, and speaks English and French (more languages welcome).

<img src="./docs/screenshots/home.png" alt="Folio's home: recent pages and a teamspace with its pinned pages" />

## Folio needs your help

Folio is built mostly by one person, and it has grown faster than one person can carry. If you've ever wanted to work on a real collaborative editor, a database engine or a sync layer, there is a lot to pick up, and the issues say where to start:

- **Databases:** new properties, the automation and button properties, better property editors, form features.
- **Connected apps:** GitHub, Google, Figma and Notion integrations, and links that show what's behind them.
- **Desktop and mobile:** offline-first pages, media on disk, a phone-friendly app.
- **Translations:** add your language; a translation is one JSON file ([how](#translating-folio)).
- **Tests, docs and bug reports:** just as valuable as features.

Open an issue to say what you'd like to take, or start with something small. See [CONTRIBUTING.md](CONTRIBUTING.md), and come say hello on [Discord](https://discord.gg/4BJQ9Ew42R).

## What's in it

- **Editor** (TipTap / ProseMirror): text, lists, to-dos, callouts, toggles, columns, tabs, tables, code, math, media, bookmarks, buttons, `/` menu, `@` mentions, Markdown in and out (PDF and Word export).
- **Databases:** eight views (table, board, gallery, list, calendar, timeline, graph, form), filters, sorting, grouping, relations, formulas, sub-items, timeline dependencies, CSV import and export, forms with a public fill page, spreadsheet-style tables.
- **Together:** live cursors (Yjs + Hocuspocus), comments and suggestions, inbox, chat rooms, study sessions, live activities.
- **Pages and workspaces:** nested pages, teamspaces, roles and guests with access enforced in Postgres (RLS), templates, version history, publishing, backlinks.
- **Everywhere:** desktop app (Windows, macOS, Linux, built with Tauri, installers on the [Releases](https://github.com/Sall25/folio/releases) page), offline pages that sync back, personal themes and light or dark modes.

## Stack

| Layer                   | Technology                                                            |
| ----------------------- | --------------------------------------------------------------------- |
| Editor                  | TipTap 3, ProseMirror                                                 |
| Frontend                | React 19, TypeScript, Vite, SCSS                                      |
| Data                    | React Query (persisted for offline), Supabase JS                      |
| Backend                 | Supabase: Postgres, Auth, Row Level Security, Storage, Edge Functions |
| Real-time collaboration | Yjs, Hocuspocus                                                       |
| Desktop                 | Tauri 2                                                               |
| Languages               | i18next                                                               |
| Tests                   | Vitest                                                                |

The folder layout and where new code goes are in [`docs/STRUCTURE.md`](docs/STRUCTURE.md); how databases work is in [`docs/DATABASE.md`](docs/DATABASE.md).

## Getting started

Requirements: Node.js 20.19 or newer, a [Supabase](https://supabase.com) project, and the [Supabase CLI](https://supabase.com/docs/guides/cli) for the Edge Functions.

**1. Install and configure.** Run `npm install`, then create `.env.local` at the repo root (git-ignored):

```bash
VITE_SUPABASE_URL=https://<your-project>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<your publishable (anon) key>
VITE_HOCUSPOCUS_URL=ws://localhost:1234
```

Optional: `VITE_PUBLIC_APP_URL`, the public address of the web app, used for links meant for other people (share, publish, invite).

**2. Database.** In the Supabase **SQL Editor**, run `supabase/migrations/000_baseline.sql`, then every migration numbered `043` and higher, in order. Sign up in the app: the first account owns the default workspace. New database changes go in a new numbered file ([Data and security](CONTRIBUTING.md#data-and-security)).

**3. Edge Functions.** They keep secrets and third-party calls off the browser (`link-preview`, `pexels-search`, and the email functions):

```bash
supabase secrets set PEXELS_API_KEY=<your key>
supabase functions deploy link-preview
supabase functions deploy pexels-search
```

**4. Collaboration server.** Pages are Yjs documents served by Hocuspocus, which checks each connection against Supabase and keeps documents in a local SQLite file. Create `hocuspocus-server/.env`:

```bash
SUPABASE_URL=https://<your-project>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<your secret key>   # server only, never in the frontend
PORT=1234
```

Use a **secret key** (`sb_secret_…`) from Supabase › Project Settings › API Keys. It bypasses Row Level Security: never commit it, and replace it if it may have leaked. Then:

```bash
cd hocuspocus-server && npm install && npm start
```

**5. Run the app.** In another terminal, at the repo root: `npm run dev` (Vite on http://localhost:5173).

| Command                                 | What it does                                              |
| --------------------------------------- | --------------------------------------------------------- |
| `npm run build`                         | Production build to `dist/`                               |
| `npm run lint`                          | ESLint                                                    |
| `npm test`                              | Unit tests (Vitest)                                       |
| `npx tsc -p tsconfig.app.json --noEmit` | Type check                                                |
| `node scripts/check-i18n.mjs`           | Translations: no duplicate keys, English and French match |
| `npm run desktop:dev`                   | The desktop app in a window (needs Rust and Tauri)        |

CI runs the type check, the tests, the translation checks and the build on every pull request.

## Translating Folio

Folio is meant for people everywhere, and you don't need to be a developer to add a language.

1. Copy `src/i18n/locales/en/common.json` to `src/i18n/locales/<code>/common.json` (`wo` for Wolof, `ar` for Arabic, `pt` for Portuguese…).
2. Translate the values, never the keys. Keep `{{placeholders}}`. Plurals use key endings like `_one` and `_other` ([i18next plurals](https://www.i18next.com/translation-function/plurals)).
3. Register the language in `src/i18n/config.ts` (import, `resources`, `SUPPORTED_LANGUAGES`) and add its code to `LOCALES` in `scripts/check-i18n.mjs`; run that script to find missing keys.
4. Open a pull request. A partial translation is welcome: missing strings fall back to English.

## Licence

Folio is free software, licensed under the [GNU Affero General Public License v3.0](LICENSE) (`AGPL-3.0-only`): you can use, study, change and share it, and if you run a modified version that people use over a network, you must make your modified source available to them under the same licence. For different terms (for example, a closed-source product), contact the maintainer through [GitHub](https://github.com/Jule-25).

Copyright © 2026 Jule and the Folio contributors.
