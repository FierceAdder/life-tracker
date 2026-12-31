# Hosting

Putting the app online so that other people can use it. The site is plain files on Cloudflare (a Worker or a Pages project, both work). Supabase holds the database, sign-in and the server functions. Gemini reads documents.

Until these steps are done, everything still runs on one laptop as the [README](../../README.md) describes.

## 1. Supabase

Create a project, then from this folder:

```sh
npx supabase login
npx supabase link --project-ref <project>   # the id in the project's address
npx supabase db push --remote               # creates the tables and privacy rules
```

In the dashboard, under Authentication:

- **Email: switch it off.** It is only for local testing. Left on, anyone can make an account with an address that is not theirs.
- **Google: switch it on**, with the client ID and secret used for local sign-in.

## 2. Cloudflare

Create a project from the GitHub repository.

| Setting | Value |
|---|---|
| Production branch | `main` |
| Build command | `npm run build` |
| Output folder | `dist` |
| `VITE_SUPABASE_URL` | `https://<project>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | the publishable (or anon) key |

Both values end up in the browser and are meant to be public. Never add the service or secret key, the Google secret or the Gemini key here. On a Worker they go under Settings, Build, Variables and secrets, not the variables for the running Worker. A change to either needs a new build. Without them the site says "Sign-in is not set up on this copy".

Every address without a file gets `index.html`, because there is no `404.html`. `public/_headers` stops other sites from framing the app.

## 3. Addresses

Use the site's address, such as `https://your-app.example`, in all three places.

- **Supabase**, Authentication, URL configuration: the site URL is that address, and the redirect URL is `https://your-app.example/**`.
- **Google Cloud**, the OAuth client's redirect URIs: `https://<project>.supabase.co/auth/v1/callback` and `https://<project>.supabase.co/functions/v1/google-calendar/callback`. Keep the local ones.
- **The functions**, in the next step.

## 4. Server functions

In the dashboard, under Edge Functions, Secrets, add these. Typing them there keeps them out of the shell's history.

| Secret | Value |
|---|---|
| `APP_URL` | `https://your-app.example` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | the same as for sign-in |
| `GOOGLE_CALLBACK_URL` | `https://<project>.supabase.co/functions/v1/google-calendar/callback` |
| `GEMINI_API_KEY` | from [Google AI Studio](https://aistudio.google.com/apikey). Without it, reading says it is not available and the rest works |

```sh
npx supabase functions deploy google-calendar delete-account read-document --use-api
```

Change secrets in the dashboard. `npx supabase secrets set` also sends the laptop's values from `[edge_runtime.secrets]` in `supabase/config.toml`, so with it always give `APP_URL` and `GOOGLE_CALLBACK_URL` together. If connecting Google Calendar opens `127.0.0.1`, this is why.

`APP_URL` is the only site allowed to call the functions, so Cloudflare's preview addresses cannot read documents or load Google Calendar.

## 5. Check it

1. Sign in on a laptop and a phone. Something added on one shows on the other.
2. Sign in with a second Google account. It sees none of the first one's things.
3. Import a short made-up plan.
4. Connect Google Calendar.
5. Delete the second account in Settings.

## Gemini

`supabase/functions/read-document` asks `gemini-helium`, and `gemini-3.5-flash-lite` when that is busy, down or too slow. Each person gets 15 reads a day (`DAILY` in `handler.ts`, counted by `0005_document_reads.sql`).

- **Free key:** Google may keep what is sent, let people review it and use it to improve its products, and says not to send personal information. The upload screens say this. A timetable often names teachers.
- **Paid key:** Google does not use it that way. Change `readingNote` in `src/features/readDocument.ts` if you switch. Set a spending limit first, since anyone with a Google account can sign in.
- **Age and use:** the [Gemini API terms](https://ai.google.dev/gemini-api/terms) say apps must not be likely to be used by under-18s, and describe the API as for professional or business use, not consumer use. Read them before sharing the app.

## On a phone

`public/manifest.webmanifest` makes the site installable: in Chrome on Android use Install app, in Safari on iPhone use Share, then Add to Home Screen. Opening it needs a connection.

### Android app file

The `.apk` opens the site full screen in the phone's own browser engine (a Trusted Web Activity, made with Google's Bubblewrap). It holds no copy of the app, so a change to the site shows up without a new file.

- `public/.well-known/assetlinks.json` ties the site to the app's package name and signing key. Without a match the app still opens, but shows the browser's address bar.
- The Android project and the signing key are not in this repository. **Back up the key and its password.** An update signed with another key cannot replace the app on people's phones.
- The app is tied to the site's address. A new address needs a new file.
- Raise `appVersionCode` for every new file.

## Free plan limits

A free Supabase project pauses after a week without use and has no backups. `npx supabase db dump --remote --data-only -f backup.sql` saves a copy. It holds everyone's data, so keep it out of the repository.
