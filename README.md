# Life tracker

A web app that shows everything on a student's plate in one place: classes, assignments, exams, contests, events, goals, imported plans, habits and gym. It tracks things. It never schedules, nags or decides for you. Each person switches on only the modules they want.

![The dashboard: what is on now and next, what needs attention, and today's plan](docs/images/dashboard.jpg)

[Try it](#try-it-without-setting-anything-up) · [Run it with your own data](#run-it-with-your-own-data) · [Guides](docs/guide/README.md)

## What it does

### See the day at a glance

The dashboard shows what is on now, what needs attention, today's plan, the next 14 days and one card per module. Cards can be moved and resized, separately on laptop and phone. Type "DBMS assignment Friday 5pm" in the box at the top and check what it understood before saving. [Dashboard](docs/guide/dashboard.md) · [Quick add](docs/guide/quick-add.md)

### Bring in a plan and follow it day by day

Import a PDF, Word, Excel, CSV or text file or a photo, or paste the text. The app finds the goal, tasks for a day, tasks to finish within a period and repeating tasks. You check everything before it is saved, then each day's tasks show on the dashboard. [Imported plans](docs/guide/plans.md)

![An imported plan with today's tasks, what is left over and progress day by day](docs/images/plans.jpg)

### Keep up with college

Subjects, classes, deadlines, marks, SGPA and CGPA by credits with a grade scale you can edit, and optional attendance. A photo or PDF of your timetable is read into a draft that you confirm. [College](docs/guide/college.md) · [Grades and attendance](docs/guide/grades-and-attendance.md) · [Timetable upload](docs/guide/timetable-upload.md)

![The College page with deadlines, this week's classes and grades](docs/images/college.jpg)

### Log workouts

Set up a workout plan or import one, log sets with last time's weights filled in, and see which muscles you worked. [Workouts](docs/guide/workouts.md)

![The Gym page with the muscle figure, training days and sets per week](docs/images/gym.jpg)

### Everything else

- **[Goals](docs/guide/life-modules.md)** by part of life, measured by a number, by steps or as just done, with history and a forecast.
- **[Calendar](docs/guide/calendar.md)** by week or month, with your **[Google Calendar](docs/guide/google-calendar.md)** shown read-only. You can add a public calendar by link, for example a contest calendar that updates itself.
- **[Contests, events and side quests](docs/guide/life-modules.md)**, **[habits and your own trackers](docs/guide/habits-and-trackers.md)**.
- **[Your account](docs/guide/accounts-and-settings.md)**: sign-in with Google, sync between devices, export of your data and account deletion.

### On a phone

![The dashboard, a plan and the gym page at phone size](docs/images/phone.jpg)

All pictures show the demo's made-up data.

It can be [hosted](docs/guide/hosting.md) for other people and installed on a phone, from the browser or as an Android app file.

**Not built yet:** notifications.

## Try it without setting anything up

You need Node 22.22 or newer.

```sh
git clone https://github.com/FierceAdder/life-tracker.git
cd life-tracker
npm install
npm run dev
```

Open <http://localhost:5173/demo>. It runs on made-up data and saves nothing.

## Run it with your own data

You also need Docker, and Google sign-in details in `.env`. `.env.example` says where each value comes from.

```sh
cp .env.example .env   # then fill in the Google values
npm run db:start
npx supabase status   # copy the API URL and anon key into .env.local
npm run dev
```

`.env.local` needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Open <http://localhost:5173> and sign in. Use `localhost`, not `127.0.0.1`: Google sends you back only to that address.

To show Google events, enable the Google Calendar API in the same Google Cloud project, then connect it in Settings. See [Google Calendar](docs/guide/google-calendar.md).

### Limits while it runs on one laptop

- Sign-in and sync work only on that laptop. A phone on the same Wi-Fi can open `/demo` after `npm run dev -- --host`.
- Timetables and plans are read by the Claude Code command line tool on that laptop, so it must be installed and signed in. A [hosted](docs/guide/hosting.md) copy uses Gemini instead.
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

## Built with

React 19, TypeScript, Vite, React Router, React Query and React Grid Layout, with Supabase (Postgres, sign-in and server functions) behind it. Tests use Vitest.

## Folder map

```
src/app/          routes, shell, dashboard, sign-in, first run, settings
src/data/         types, the synced store, the in-memory store, sample data
src/lib/          rules with no screen: dates, attention, grades, attendance, quick add, gym
src/modules/      registry.ts and one folder per module (tracker/ is for people's own trackers)
src/features/     quick add, calendar, timetable, google
src/ui/           shared look and components
server/           reading documents: the jobs, and the laptop's reader
supabase/         database migrations and server functions
docs/guide/       how each part works
```

Start with [architecture](docs/guide/architecture.md); the [guide index](docs/guide/README.md) lists the rest. The reasons behind it are in the [design](docs/superpowers/specs/2026-12-30-life-tracker-design.md). Credits for the photo, font and exercise list are in [CREDITS.md](CREDITS.md).
