# Events, contests, goals and side quests

![The Goals page](../images/goals.jpg)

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

A goal can belong to a part of your life (Study, Fitness, Money or your own word) and is measured by a number, by steps, or is just done. Any number goal can have steps on the way too.

- **Parts of life.** Goals are grouped by part, those without one last. Each part has a ring with its average progress, and pressing it shows only that part.
- **Counts.** Update takes any new count. +1 is there too, except on goals that count down. Both offer Undo, and quick presses all count.
- **Counting down.** "Started at" above the target makes a goal count down, such as a 5 km time from 32 to 25 minutes.
- **Left and pace.** It says how much is left and, with a date, about how much that is per day.
- **History and forecast.** The count at the end of each day it changed is kept (400 days) and drawn as a line. "At the pace of the last weeks" gives the day you would reach the target if the last 28 days repeat. It says nothing with under 3 days of history, no movement, or more than 10 years to go.
- At the target it offers "Mark done"; it never marks itself. Completed goals are folded away, and unticking one brings it back.

The rules are in `src/lib/goals.ts`. The screens are in `src/modules/goals/`.

## Side quests (`/m/quests`)

Tiles, each with a note and link. It shows no dates, nothing is ever overdue and nothing uses the urgent colour. Done ones are folded away.

## All four pages

The second column sums the page up. Contests and Events: the next one, how many are ahead, and a month. Goals: how many are open and completed, and a month. Side quests: how many ideas and how many done. A day in the month opens the calendar.

- "Add …" is at the top right. When a ticked or finished row moves away, keyboard focus stays on the list. Undo changes only the tick.
- Pages left open move to the new day at midnight.

## Files and tests

Each page is `src/modules/<events|contests|goals|quests>/Page.tsx`. What they share (heading and Add, the grouped list, ticking, styles) is in `src/modules/shared/`. The editor is the one from College. Run `npx vitest run src/modules/shared src/modules/goals src/lib/goals`.
