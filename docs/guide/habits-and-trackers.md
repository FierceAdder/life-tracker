# Habits and your own trackers

![The Habits page](../images/habits.jpg)

## Habits (`/m/habits`)

A habit is something you plan to do on some days of the week. Press Add habit, give it a title and pick the days. It starts the day you make it. Press its title to change or delete it.

Each habit shows the last 14 days, oldest first, today marked. On a narrow screen that is two rows of seven.

| Mark | Meaning |
|---|---|
| Filled circle | done |
| Ring | planned, not done |
| Short dash | not planned |

- Press a planned day to tick it, again to untick it. Unplanned days cannot be pressed, and future days are not shown.
- The count ("9 of 12 planned days") covers only planned days in those 14. Days before the habit was made are not planned.
- There are no warnings or reminders. A missed day is just a ring.
- **In a row** counts planned days done one after another up to today. Days off and cancelled days are skipped, and today only counts once it is done.
- **Half a year** has a square for each of the last 26 weeks' days: the brighter, the more of that day's plan was done.
- Changing the weekdays also changes which past days count. A tick on a day that is no longer planned is kept but not shown.
- The page moves to the new day at midnight by itself.

## Your own trackers (`/tracker/:id`)

A tracker is your own list, such as books or applications. Create one in Settings with a name: required, up to 40 characters, and not the same as another tracker's (capitals ignored).

- Add item is at the top of the page.
- An item needs only a title. A date, time, note and progress are optional. Dated items also show in the calendar.
- Open items are listed with the soonest date first, then undated ones. Finished ones are folded under "Finished".
- An item with progress has a +1 button, with Undo. It can go past the target, and reaching the target does not finish the item.
- **Rename** follows the same name rules.
- **Hide** removes the tracker from the navigation, dashboard and calendar and keeps its items. Show it again in Settings, or from its page.
- **Delete tracker** asks first, says how many items go with it, and cannot be undone. A failed delete says so.
- An address that matches no tracker says so and links to the dashboard.

## Files and tests

- `src/modules/habits/`: `Page.tsx`, `habits.css`; ticks are logs with id `itemId:date`.
- `src/modules/tracker/`: `Page.tsx`, `TrackerSettings.tsx` (for the Settings page), `NameForm.tsx` (create and rename), `tracker.css`. A tracker is an area with `module: 'tracker'`; its items are tasks.
- `src/lib/habits.ts`: `streak` and `habitDays`.
- Items are added and edited with `ItemEditor` (see [college.md](college.md)).

Run `npx vitest run src/modules/habits src/modules/tracker`.
