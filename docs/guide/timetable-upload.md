# Timetable upload

Upload a photo or PDF of your timetable, check what was read, press Confirm, and your weekly classes are set up. Nothing is saved before Confirm.

## Using it

1. Choose a JPG, PNG, WebP, HEIC or PDF, up to 5 MB. Reading can take up to a minute; Cancel stops it.
2. Check each row against your file (beside the rows on a wide screen, above them otherwise). Change, add or remove rows. A row marked "Hard to read" is a doubt, so look at it.
3. Blocks that are not subjects (meetings, activities) start unticked. Tick one to add it as a weekly event.
4. Check the subjects (code, name, credits) and the semester number and dates, then Confirm.

"Type it in" opens the same screen empty.

## One reader, three jobs

`server/timetable.ts` holds the reader, and a `Job` (prompt, answer shape, check, whether text is allowed) says what to read.

| Job | Endpoint | Accepts |
|---|---|---|
| Timetable | `/api/timetable` | JPG, PNG, WebP, HEIC, PDF |
| [Workout plan](workouts.md) (`server/workoutPlan.ts`) | `/api/workout-plan` | the same, plus Word (.docx) and text |
| [Imported plan](plans.md) (`server/plan.ts`) | `/api/plan` | see that file |

Excel files (.xlsx) become plain text in `server/xlsx.ts`, for the two plan jobs only: visible sheets, with date cells as dates.

## Privacy

The file goes to Anthropic, through your own Claude Code login, to be read. The app does not keep it or log it, and the CLI is told not to save the session. An iPhone HEIC photo is converted to JPEG in a private temporary folder that is deleted straight away. Anthropic's handling of the data follows your Claude account's terms.

## Known limit

Reading works only on the laptop running the app (`npm run dev`), with the `claude` command installed and signed in. Over Wi-Fi from a phone it says "Timetable reading works on the laptop for now"; typing it in still works. HEIC needs macOS. A hosted version needs a different, API-based reader.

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
| `server/timetable.ts` | The dev-server endpoint `POST /api/timetable`: checks the request and file, runs the CLI, checks its answer |
| `src/features/timetable/TimetableUpload.tsx`, `timetable.css` | The screen |
| `src/features/timetable/importPlan.ts` | Works out what Confirm would add or change |

The endpoint accepts only requests from this computer, one read at a time, for at most 2 minutes. The CLI gets no tools, a minimal environment and an empty folder. It answers with the rows, subjects and term, or one of `not_timetable` (`not_plan` for the other jobs), `too_large`, `unsupported`, `unavailable`, `failed`.

## Test

`npx vitest run server src/features/timetable`. The CLI is replaced by a fake script and the timetable is invented. Never commit a real one.
