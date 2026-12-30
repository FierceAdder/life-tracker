# Dashboard

![The top of the dashboard](../images/dashboard.jpg)

The first screen of the day: the date, what is on now, what is next, what must not be forgotten, the next 14 days, then one card per module and tracker. A Today's plan panel under the top strip holds the daily tasks of [imported plans](plans.md).

## The top

- The heading is the full date. With a name in the profile it greets you: morning before 12:00, afternoon before 17:00, evening after.
- Every panel and card opens its page when you press it anywhere that is not a control. The arrow at its top right is the same link for the keyboard.
- Under Now and Next, **Today** draws the day to scale, 8:00 to 20:00 or longer if needed, with a line at the current time. Things that overlap get their own line.
- Now and Next come from `nowNext`, so only timed things count. Now shows the end time, the time left and a line showing how much has passed. Something with no end time shows "since 09:00" instead.
- Needs attention comes from `attention`: at most 3 rows, and "N more" opens the calendar. Assignments, tasks and goals have a tick, with Undo (which only unticks, so later edits stay). Exams, events and contests do not. A row opens its subject page, tracker page or module page.
- Everything updates each minute and when you come back to the tab, so it moves to the new day at midnight.

## The 14 days

One button per day, starting today, opening `/calendar?day=YYYY-MM-DD`. A diamond is an exam, a dot is an assignment, event or contest. Three marks at most, exams first, then "+n". Classes and habits are not marked. Done and cancelled things are not marked.

## The cards

| Card | Shows |
|---|---|
| College | next class (within 7 days), next exam, CGPA when there is one |
| Contests, Events | how far off the next one is, then up to four more |
| Goals | up to five open goals, one from each part of life before a second from any, with a progress ring |
| Side quests | one idea for the day, without dates |
| Habits | today's, with a tick and the last seven days |
| Gym | the muscle figure, today's [planned workout](workouts.md) with Start or Continue, the week (with a weekday plan), a day-by-day heatmap, the last finished workout and how many since Monday |
| Plans | see [imported plans](plans.md) |
| Your tracker | up to five open things, nearest date first |

An empty card says what belongs there and links to add it. The side quest is chosen from the date, so it can change if you add or finish one that day.

## Arranging cards

The default layout has no holes: cards in a row are equally tall, and a short last row is spread over the width. From 1600px of grid width, cards without a saved place go four to a row instead of three. Nothing moves until you press Edit layout, under the cards. Done saves, Cancel throws the changes away, Reset goes back to the default. Done and Reset change only the layout for the current width (laptop or phone); the other keeps what was last saved, on any device. If saving fails you stay in edit mode.

- From 900px: a 12-column grid. Drag a card by its handle and resize from its corner, or focus the handle and use the arrow keys (Shift resizes). Changes are announced to screen readers. Cards float up into free space.
- Below 900px: a list with Up, Down and Small or Large. A small card keeps its first two lines.

The two layouts are saved separately in `profile.layout`. A switched-off module or hidden tracker keeps its saved place. A new one is added at the bottom.

## Files

`src/app/Dashboard/`: `TopStrip.tsx`, `FourteenDays.tsx`, `CardGrid.tsx`, `layout.ts` (where cards go), `cardParts.tsx` (shared wording and card pieces), `useNow.ts`, `dash.css`. Each card is `src/modules/<module>/Card.tsx` and draws only its contents; the grid draws the panel around it.

## Test

`npx vitest run src/app/Dashboard`
