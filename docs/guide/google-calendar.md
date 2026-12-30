# Google Calendar

Shows events from your Google Calendar in the app, for example a contest calendar that updates itself. It only reads. Nothing in your calendar can be changed from here.

## What is read

Two read-only permissions: the list of your calendars, and their events. For each calendar you switch on, events from 30 days ago to 180 days ahead, repeats expanded, at most 2,500 per calendar (Settings says so if some were left out). From each event: title, time, place, description (as plain text) and its link. Guests are not requested.

## What is stored, and where

| What | Where |
|---|---|
| Google's long-lived token (refresh token) | Database table `google_connections`. Only the server functions can read it: the browser has no rights on it at all |
| Which calendars are shown, their names and module | Your profile. A main calendar's name is usually your email address |
| The last events loaded | `localStorage` in your browser, for viewing offline. Removed on disconnect and at sign-out |

Events are never saved to the database. The browser never receives a Google token. Tokens, codes and event contents are not logged by our functions. Whoever runs the database can read the token table.

## Using it

1. In Settings, press **Connect Google Calendar** and allow both permissions.
2. Every calendar starts switched off. Switch on the ones you want and pick **Contests** or **Events** for each. A name containing contest, Codeforces, LeetCode, CodeChef or AtCoder suggests Contests.

Events load when the app opens, when you come back to the tab after 10 minutes, and on **Refresh**. A calendar that fails to load is named and keeps its last events; the others still load. To change an event, do it in Google Calendar.

## Adding a calendar by link

For a calendar that is not in your list. Once connected, paste it under "Add a calendar by link" in Settings (the calendar page's **Add calendar** goes there).

- **What works:** a calendar ID, a share link, an embed link or its `<iframe>` code, or Google's iCal address (`calendarLink.ts`).
- The calendar must be public or shared with you. It is added only once Google has shown it can be read.
- An `.ics` link from another site does not work here. Add it in Google Calendar under Other calendars, From URL, then press **Refresh**.
- It is switched on straight away, marked `added` in your profile, and can be removed, with Undo.

The `events` route returns `names`, each calendar's name by id, which is where an added calendar gets its name. A hosted `google-calendar` function needs deploying again for this.

**The 7-day limit.** While the Google Cloud app is in testing mode, Google ends the connection after 7 days. Settings then says "Google Calendar disconnected. Connect again." Press **Connect again**; your calendar choices are kept.

**Disconnect** withdraws the app's access at Google, deletes the token and forgets your calendar choices. Google treats this as withdrawing the whole app for that account, so it asks for permission again the next time you sign in with Google. If Google cannot be reached you are told to remove access yourself at https://myaccount.google.com/permissions. Deleting your account does the same first.

## How connecting is protected

The risk: someone starts connecting, sends you their Google link, and your calendar ends up in their account.

- Connecting starts with a form post from the app to the `start` route, carrying your sign-in token. `start` accepts it only if the browser says it came from the app's own address, so another site cannot start a connection in your browser.
- `start` leaves a random secret in an `HttpOnly` cookie in that browser.
- Google is given a `state` signed by the server: who you are, a hash of the secret, and a 10-minute limit. The same hash is Google's PKCE challenge.
- `callback` carries on only if the signature holds, it is in time, the browser's cookie matches, and the state has not been used.

## Routes

`google-calendar`: `start`, `callback`, `calendars`, `events`, `disconnect`. `delete-account` removes the signed-in person and all their rows; it takes no user id. All but `callback` check the sign-in token on the server.

## Setup

Google Cloud console, same project as sign-in:

1. Enable the **Google Calendar API**. Without it, connecting works but nothing loads.
2. Add the redirect URI of the callback to the OAuth client (locally `http://127.0.0.1:54321/functions/v1/google-calendar/callback`).
3. While in testing mode, add each person as a test user.

**Local.** `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env` reach the functions through `supabase/config.toml`, which also sets the two addresses below. Open the app at exactly `http://localhost:5173`. Connecting does not work from a phone against the local stack.

**Hosted.** Set the secrets and deploy:

```sh
npx supabase secrets set GOOGLE_CLIENT_ID=… GOOGLE_CLIENT_SECRET=… \
  APP_URL=https://your-app.example \
  GOOGLE_CALLBACK_URL=https://<project>.supabase.co/functions/v1/google-calendar/callback
npx supabase db push
npx supabase functions deploy google-calendar delete-account
```

`APP_URL` is the only address allowed to call the functions and the only one people are sent back to. `GOOGLE_CALLBACK_URL` must equal the registered redirect URI; the function cannot work it out, because inside the server it sees a different host.

The local gateway answers browser origin checks with "any site" whatever the function says. The sign-in token is still required.

## Files and tests

| File | What it holds |
|---|---|
| `supabase/functions/google-calendar/handler.ts` | The routes |
| `supabase/functions/google-calendar/mapEvent.ts` | Google event to app item |
| `supabase/functions/delete-account/handler.ts` | Account deletion |
| `supabase/functions/_shared/common.ts` | Sign-in check, database calls, Google addresses |
| `supabase/migrations/0002_google_connections.sql` | The token table |
| `src/features/google/useGoogleItems.ts` | Fetching, sharing and the offline copy (`clearGoogleCache` empties it) |
| `src/features/google/GooglePanel.tsx` | The Settings panel |
| `src/features/google/calendarLink.ts` | Calendar id from what was pasted |

```sh
npx vitest run supabase src/features/google
```

The tests use a stand-in for Google, the database and sign-in; none needs a network. To try the served functions against a fake Google server on your machine, start them with `npx supabase functions serve --env-file <file>` where the file sets `GOOGLE_FAKE_BASE=http://host.docker.internal:<port>`. It is ignored anywhere but the local stack.
