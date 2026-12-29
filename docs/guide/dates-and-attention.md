# Dates, repeats and what needs attention

Pure functions that the dashboard, calendar and attendance build on.

## Dates

A date is a local `YYYY-MM-DD` string and a time is minutes since midnight. Never make a date string with `toISOString()`: in India it gives yesterday until 05:30.

Times show as `17:00`. Days show as Today, Tomorrow, Yesterday, a weekday name for 2 to 6 days ahead, otherwise `14 Feb` (with the year if it is not this year).

## Occurrences

`occurrences` lists what falls on each day of a range. Items without a date are left out. All-day entries come first, then by time.

- A repeating item runs weekly from its date until `repeat.until`. Its end date is ignored.
- A multi-day item appears on every day. The start time shows on the first day only and the end time on the last day only.
- The status comes from the log for that item and day. A finished one-off item shows as done.

## Now and next

Only timed entries count; done and cancelled ones are skipped.

- Without an end time, something counts as "now" for 60 minutes.
- An end time earlier than the start time means it runs past midnight.
- If two overlap, "now" is the one that started most recently.
- "Next" looks no more than 7 days ahead.

## Needs attention

At most 3 items, plus a count of the rest.

| Kind | Days ahead |
|---|---|
| Contest | 2 |
| Assignment, task, goal, event | 7 |
| Exam | 14 |

- Quests, classes, habits, resources, repeating items and undated items never appear. Neither do done or cancelled ones.
- Only assignments, tasks and goals become overdue: after their date, or after their time on the day.
- One of those with an end date is due on the end date, at the end time if it has one.
- Events, contests and exams drop off once they end. Without an end time that is 60 minutes after the start (end of day if untimed, end of the last day if multi-day).
- Something that started on an earlier day and is not over sorts as today, after what is due today.
- Order: overdue first, then date and time. No time counts as end of day. On a tie, assignments, exams and events come first.
- Urgent (the only colour) means overdue, or due today or tomorrow. An event, contest or exam is urgent only if it starts or ends today or tomorrow.

## Files and tests

`src/lib/dates.ts`, `src/lib/occurrences.ts`, `src/lib/attention.ts`, each with a `.test.ts` beside it. Run `npx vitest run src/lib`.
