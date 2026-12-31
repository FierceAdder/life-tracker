# Data and sync

Everything a signed-in person saves is kept in a Supabase database and shown on all their devices. `useSupabaseStore(userId)` is the `Store` that does this (see [architecture](architecture.md)).

## How it is stored

One table, `records`: `user_id`, `id`, `kind`, `data`, `updated_at`, `created_at`.

- `data` is the object from `src/data/types.ts`, unchanged. `id` is that object's id, or `profile` for the profile.
- `kind` is `profile`, `items`, `areas`, `logs`, `routines`, `workouts` or `plans`. Anything else is refused, and so is a row over 100 KB.
- `created_at` is filled in by the database when the row is first saved. The app never sends it, so saving again does not change it.
- A new account has no profile row and gets `DEFAULT_PROFILE`. A stored profile is laid over the defaults, so fields added later are filled in.

Newer optional fields, missing on older rows: `goal` on an item (part of life, start, steps, history), `reps` on a routine's exercise, `added` on a Google calendar, and `gymPlan` and `plansKnown` on the profile. A `plans` row is one [imported plan](plans.md) with its tasks.

`plansKnown` is set whenever the profile is saved. A profile without it has `plans` added to its switched-on modules; with it, a missing `plans` means switched off.

**Known limit:** it is one table, loaded whole for each person. Dated items need their own table once the server has to search by date (for notifications).

## Who can see it

- Row-level security: a signed-in person can read and change only their own rows.
- Signed-out visitors can do nothing at all.
- Deleting a user deletes all their rows.
- Whoever runs the database (the local service key, or the Supabase project owner) can read everything. It is not end-to-end encrypted.
- A copy of the loaded data is kept in the browser's `localStorage` so it shows without a connection. Signing out removes it.

## How it behaves

- A save shows at once. If it fails, the old value comes back and the call rejects, so the form can keep what was typed. Saving again never makes a second copy, because the id is the same.
- Saves are sent one at a time, in order. If two devices change the same row, the last save wins.
- Removing an area removes its items and their logs in one database operation: all or nothing.
- `saveProfile` first reads the profile on the server and lays the change over it, so an old copy on one device does not undo changes made on another. (Two saves at the very same moment can still overwrite each other.)
- Other devices reload within seconds. They also reload when the window gets focus or the connection returns. The database sends an empty "something changed" message on a private channel per person. The realtime publication is not used, because it would send other people's ids on every delete.
- Offline: the last loaded data stays, `status` is `offline`, and saves reject straight away. Nothing is queued to send later.
- Offline with an expired sign-in: if supabase-js cannot reach the server to renew it, the saved copy of that same person shows, read-only, and normal use comes back by itself once the server answers. With no connection at all it shows at once; with a connection but an unreachable server, after about half a minute. Signing out, or a session the server rejects, shows the sign-in screen as usual.
- A load that fails is never shown as an empty account: `status` is `loading` or `offline`, and saves reject until data has loaded.
- Loaded rows come in the order they were made (`created_at`, then `id`). Ids are random. Rows from before `created_at` existed use their last change.

## Using the store in the app

- `supabase` (`src/data/supabaseClient.ts`) is `null` when `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY` is missing. Check it first: the store throws without it.
- No query provider is needed. Pass the store to `StoreProvider`.
- Give the component that calls the hook `key={userId}`, so another account starts fresh.
- `data` is the default, empty data until the first load. Do not treat `setupDone: false` as a new person unless `status` is `ready`.

## Running the local database

Docker must be running.

| Command | What it does |
|---|---|
| `npm run db:start` | Starts local Supabase (API on 54321, Studio on http://127.0.0.1:54323) |
| `npx supabase status` | Shows the URL and keys to put in `.env` (see `.env.example`) |
| `npm run db:stop` | Stops it. The data is kept |
| `npx supabase db reset` | **Deletes all local data** and rebuilds the database from the migrations |

Google sign-in needs `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env`, with `http://127.0.0.1:54321/auth/v1/callback` as the redirect URI in Google Cloud. Restart the database after changing them. Email sign-in is on locally for the tests.

## Files and tests

| File | What it holds |
|---|---|
| `supabase/migrations/0001_records.sql` | Table, privacy rules, delete and change-message functions |
| `supabase/migrations/0002_google_connections.sql` | Google Calendar tokens, server only (see [Google Calendar](google-calendar.md)) |
| `supabase/migrations/0003_record_created_at.sql` | The `created_at` column |
| `supabase/migrations/0004_plans.sql` | Allows the `plans` kind. A hosted database needs `npx supabase db push --remote` |
| `supabase/migrations/0005_document_reads.sql` | Counts documents read per person per day, for the [hosted reader](hosting.md#gemini) |
| `supabase/config.toml` | Local services and sign-in settings |
| `src/data/supabaseStore.tsx` | The synced store |
| `src/data/supabaseClient.ts` | The client, or `null`, and who the stored sign-in belongs to |
| `src/app/App.tsx` | Which person to show, and whether read-only (`src/app/offline.test.tsx`) |
| `src/data/supabase.integration.test.ts` | Privacy and sync tests against the local database |

```sh
npm run db:start
npm run test:db
```

The tests make their own users and delete them afterwards.
