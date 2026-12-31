# Timetable upload

Upload a photo or PDF of your timetable, check what was read, press Confirm, and your weekly classes are set up. Nothing is saved before Confirm.

## Using it

1. Choose a JPG, PNG, WebP, HEIC or PDF, up to 5 MB. Reading can take up to a minute; Cancel stops it.
2. Check each row against your file (beside the rows on a wide screen, above them otherwise). Change, add or remove rows. A row marked "Hard to read" is a doubt, so look at it.
3. Blocks that are not subjects (meetings, activities) start unticked. Tick one to add it as a weekly event.
4. Check the subjects (code, name, credits) and the semester number and dates, then Confirm.

"Type it in" opens the same screen empty.

## One reader, three jobs

A `Job` (prompt, answer shape, check, whether text is allowed) says what to read. The same jobs run in two places.

| Job | File | Accepts |
|---|---|---|
| Timetable | `server/timetable.ts` | JPG, PNG, WebP, HEIC, PDF |
| [Workout plan](workouts.md) | `server/workoutPlan.ts` | the same, plus Word (.docx) and text |
| [Imported plan](plans.md) | `server/plan.ts` | see that file |

| | On the laptop (`npm run dev`) | [Hosted](hosting.md) |
|---|---|---|
| Code | `server/cli.ts`, `POST /api/<job>` | `supabase/functions/read-document`, `POST /read-document/<job>` |
| Read by | Claude Code, with your own login | Gemini, with the project's key |
| Who can use it | this computer only, one read at a time | signed-in people, 15 reads a day each |
| Word and Excel | turned into text first (`textutil`, `server/xlsx.ts`) | sent as they are |
| HEIC | turned into a JPEG, which is also the preview | sent as it is; most browsers cannot preview it |

`src/features/readDocument.ts` picks between them. The job files must not use files, processes or the network, since both places load them.

## Privacy

The app never keeps or logs the file. On the laptop it goes to Anthropic under your Claude account's terms, and temporary copies are deleted straight away. Hosted, it goes to Google; see [Gemini](hosting.md#gemini) for what Google may do with it.

## Rules

- Classes repeat weekly from the first matching weekday on or after the semester start, until the semester end. A semester that has already ended is saved, but its classes do not show as upcoming.
- A subject is matched by code or name, ignoring case and spaces, within the same semester. A subject you already have keeps its name, credits and grade; only a missing code is filled in.
- Every subject in the list is saved, even one with no class. Blank credits are saved as 0 (non-credit).
- A class is matched by subject, day and start time, so importing twice adds nothing and a new room updates the class. A blank room keeps the old one.
- Two rows with the same subject, day and start but different rooms or end times (lab batches) are two classes. Identical rows are one.
- A new semester end also moves that semester's classes that ended on the old date, even ones not in this file. Weekly events are not moved.
- Uploading never deletes. If a class moved to another time, remove the old one yourself.
- If a class you set up on several days differs on one of them, that day becomes a class of its own.
- If saving fails partway, press Confirm again; nothing is added twice.
- Confirm also moves your current semester forward to this one if it is later.

## Files

| File | What it does |
|---|---|
| `server/timetable.ts` | What to ask, and the check on the answer |
| `server/cli.ts` | The laptop's reader |
| `supabase/functions/read-document/handler.ts` | The hosted reader |
| `src/features/timetable/TimetableUpload.tsx`, `timetable.css` | The screen |
| `src/features/timetable/importPlan.ts` | Works out what Confirm would add or change |

On the laptop a read takes at most 2 minutes, 4 for an imported plan. The CLI gets no tools, a minimal environment and an empty folder. It answers with the rows, subjects and term, or one of `not_timetable` (`not_plan` for the other jobs), `too_large`, `unsupported`, `unavailable`, `failed`. The hosted reader adds `limit` and `signed_out`.

## Test

`npx vitest run server supabase src/features`. The CLI is replaced by a fake script, Gemini by a fake server, and the timetable is invented. Never commit a real one.
