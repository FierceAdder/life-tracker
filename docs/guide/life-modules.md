# Events, contests, goals and side quests

## Events (`/m/events`) and Contests (`/m/contests`)

Both are grouped into Today, This week (the next 6 days), Later and No date, soonest first. Past is folded away, most recent first.

- Something running over several days stays in Today until it ends. A timed entry with no end time counts as over after 60 minutes.
- A weekly repeat appears once, on its next date. Cancelled dates are skipped.
- Events shows the date as a calendar leaf. Contests leads with the countdown and shows how long a contest lasts, when it has an end.
- A web link opens in a new tab. Other kinds of link are not shown.
- Tapping a title opens the editor. Google Calendar items are read-only there.
- Tasks live in Events and can be ticked, with Undo. A ticked task moves to Past. An unfinished one whose date has gone stays in Today, marked overdue. A weekly task is ticked for one date only.
- With no contest from Google, Contests says a contest calendar can be connected under Settings.

## Goals (`/m/goals`)

Each goal shows its count, a progress bar and +1 (with Undo). It says how many are left and, with a date, what that is per day. Quick presses all count. At the target it offers "Mark done"; it never marks itself. A goal without a count just has "Mark done". Completed goals are folded away, and unticking one brings it back.

## Side quests (`/m/quests`)

Tiles, each with a note and link. It shows no dates, nothing is ever overdue and nothing uses the urgent colour. Done ones are folded away.

## All four pages

The second column sums the page up. Contests and Events: the next one, how many are ahead, and a month. Goals: how many are open and completed, and a month. Side quests: how many ideas and how many done. A day in the month opens the calendar.

- "Add …" is at the top right. When a ticked or finished row moves away, keyboard focus stays on the list. Undo changes only the tick.
- Pages left open move to the new day at midnight.

## Files and tests

Each page is `src/modules/<events|contests|goals|quests>/Page.tsx`. What they share (heading and Add, the grouped list, ticking, styles) is in `src/modules/shared/`. The editor is the one from College. Run `npx vitest run src/modules/shared`.
