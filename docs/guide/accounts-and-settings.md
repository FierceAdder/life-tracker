# Accounts and settings

Signing in, the first run, the Settings page and the demo.

## Signing in

- Sign-in is with Google and asks only for basic profile details (name, email, picture).
- If it is cancelled or fails, Google's answer arrives in the address. The app reads which kind it was, shows its own message and cleans the address.
- In development (`npm run dev`) there is also a form "For testing only": email and password, against the local database. Production builds leave it out.
- Without `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` only the demo works.
- Sign out signs out this device, even with no connection, and clears the saved copy of your data from the browser.
- Each account gets its own store, so one person's data never shows for the next.

## What you see after signing in

| State | Screen |
|---|---|
| Data still loading | "Loading your things…" |
| Load failed, nothing saved on this device | "Your data did not load", with Try again and Sign out |
| Loaded, setup not done | First run |
| Setup done | The app |
| Offline with a saved copy | The app, with a notice that changes cannot be saved |

A failed load never shows the first run or an empty dashboard.

## First run

Name (filled in from Google, editable), then which modules you want. All seven start on and at least one stays on. If saving fails, what you typed stays. Finish opens the dashboard; with College on it then offers the timetable upload.

## Settings

- **Modules:** switching one off saves at once, hides it and keeps its data.
- **Your trackers**, **College** (only when College is on) and **Google Calendar** come from their own files.
- **Export:** `life-tracker-YYYY-MM-DD.json`, holding `version: 1` and everything saved (profile, items, areas, logs, routines, workouts). Google Calendar events are not included. There is no import.
- **Delete account:** type `DELETE`. It calls the `delete-account` edge function, then signs out. If that fails, a message says so and nothing changes.
- **Account:** name, email, sign out.

## Demo

`/demo` is the same app on sample data held in memory: no sign-in, no server, nothing saved. It is the router's basename, so every link stays in the demo. Sign in leaves it. A host must serve `index.html` for `/demo` and the paths under it.

## Files

| File | What it holds |
|---|---|
| `src/main.tsx` | Chooses the demo or the real app |
| `src/app/App.tsx` | Session, loading and first-run decisions, routes, sign out, delete |
| `src/app/SignIn.tsx` | Sign-in screen |
| `src/app/FirstRun.tsx` | Name and modules |
| `src/app/Settings.tsx` | Settings, export, delete dialog |
| `src/app/ModuleSwitches.tsx` | The module list used by both |

## Test

`npx vitest run src/app`. The database and Google are faked. To try it by hand, run the local database (see data-and-sync.md) and `npm run dev`, then use the testing form. Google sign-in only returns to `http://localhost:5173`, the address set in `supabase/config.toml`.
