# Life tracker

A web app that shows everything on a student's plate in one place: classes, assignments, exams, contests, events, goals, imported plans, habits and gym. It tracks things. It never schedules, nags or decides for you. Each person switches on only the modules they want.

## What works

- **Dashboard**: what needs attention now, today, the next 14 days, and one card per module. Cards can be moved and resized, separately on laptop and phone.
- **College**: subjects, classes, deadlines, SGPA and CGPA by credits with an editable grade scale, and optional attendance.
- **Timetable upload**: a photo or PDF is read into a draft, and nothing is saved until you confirm it.
- **Calendar and quick add**: type "DBMS assignment Friday 5pm" and check what it understood before saving.
- **Google Calendar**: read-only. You choose which calendars show, or add a public one by link, for example an auto-updating contest calendar.
- **[Imported plans](docs/guide/plans.md)**: bring in a plan from a file or pasted text and see each day's tasks.
- **[Workout plans](docs/guide/workouts.md)**: set one up or import your own.
- **[Goals](docs/guide/life-modules.md)** by part of life, with history and a forecast.
- **Contests, events, side quests, habits, gym and your own trackers.**
- **Sign-in with Google**, sync between devices, export of your data and account deletion.

Not built yet: installing it as an app, hosting, and notifications.

## Try it without setting anything up

You need Node 22.22 or newer.

```sh
npm install
npm run dev
```

Open <http://localhost:5173/demo>. It runs on made-up data and saves nothing.

## Run it with your own data

You also need Docker, and Google sign-in details in `.env`. `.env.example` says where each value comes from.

```sh
npm run db:start
npx supabase status   # copy the API URL and anon key into .env.local
npm run dev
```

`.env.local` needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Open <http://localhost:5173> and sign in. Use `localhost`, not `127.0.0.1`: Google sends you back only to that address.

To show Google events, enable the Google Calendar API in the same Google Cloud project, then connect it in Settings. See [Google Calendar](docs/guide/google-calendar.md).

### Limits while it runs on one laptop

- Sign-in and sync work only on that laptop. A phone on the same Wi-Fi can open `/demo` after `npm run dev -- --host`.
- Timetables and plans are read by the Claude Code command line tool on that laptop, so it must be installed and signed in. It needs replacing before hosting. See [Timetable upload](docs/guide/timetable-upload.md).
- While the Google project is in testing mode, the calendar connection expires after 7 days. Reconnecting keeps your choices.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run check` | Type check, tests and build. Run before every commit, and trust its exit code |
| `npm test` | Unit and component tests, run in India time (`Asia/Kolkata`) |
| `npm run test:db` | Tests against the local database, which must be running |
| `npm run build` | Production build into `dist/` |
| `npm run db:start`, `npm run db:stop` | Local Supabase. Stopping keeps your data |

## Folder map

```
src/app/          routes, shell, dashboard, sign-in, first run, settings
src/data/         types, the synced store, the in-memory store, sample data
src/lib/          rules with no screen: dates, attention, grades, attendance, quick add, gym
src/modules/      registry.ts and one folder per module (tracker/ is for people's own trackers)
src/features/     quick add, calendar, timetable, google
src/ui/           shared look and components
server/           the local document reader
supabase/         database migrations and server functions
docs/guide/       how each part works
```

Start with [architecture](docs/guide/architecture.md). The reasons behind it are in the [design](docs/superpowers/specs/2026-12-30-life-tracker-design.md). Credits for the photo, font and exercise list are in [CREDITS.md](CREDITS.md).
