# Life tracker

A web app that shows everything on a student's plate in one place: classes, assignments, exams, contests, events, goals, habits and gym. It tracks things. It never schedules, nags or decides for you. Each person switches on only the modules they want.

## Where it stands

The foundation is in place: shared data types, an in-memory store, sample data and routes. Screens are placeholders that show their own name. The app starts on made-up sample data, and changes are lost on reload. There is no sign-in, database or sync yet.

## Run it

You need Node 22. `react-router` asks for 22.22 or newer, so npm warns on older versions.

```sh
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm test` | Unit and component tests, run in India time (`Asia/Kolkata`) |
| `npm run test:db` | Only the `*.integration.test.ts` files, which need a local database (none yet) |
| `npm run build` | Production build into `dist/` |
| `npm run check` | Type check, tests and build. Run before every commit |
| `npm run e2e` | Playwright tests in `e2e/` (none yet; browsers are not installed) |

## Folder map

```
src/main.tsx      starts the app
src/app/          App (routes), Shell, Dashboard, SignIn, FirstRun, Settings
src/data/         types, store context, in-memory store, sample data, selectors
src/modules/      registry.ts and one folder per module (tracker/ is for people's own trackers)
src/features/     quickadd, calendar, timetable, google
src/test/         test setup
docs/guide/       how each part works
```

More: [architecture](docs/guide/architecture.md), and the [design](docs/superpowers/specs/2026-12-30-life-tracker-design.md).
