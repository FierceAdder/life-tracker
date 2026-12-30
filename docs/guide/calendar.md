# Calendar

![A week in the calendar](../images/calendar.jpg)

`/calendar` shows dated items by Week or Month. Weeks start on Monday.

## Moving around

- Week or Month is remembered until the tab is closed.
- Previous, Today and Next move by a week or a month. The day is kept in the address (`/calendar?day=2027-01-02`), so other screens can link to a day. A day that does not exist is ignored.

## What shows

- Everything with a date, including Google Calendar items and weekly classes. Switched-off modules and hidden subjects are left out.
- Habits are left out: they repeat so often that they would fill the calendar. Undated items are not shown.
- Exams have a heavy square outline and the word Exam. Anything urgent says so in words as well as colour. Cancelled classes and finished items are struck through.

## Week

On a laptop, hours run down the side. It opens at the first timed item of the week, or 08:00. Today is circled and a line marks the time now. All-day and multi-day items sit in the strip above the hours. Items that overlap sit side by side. An item with no end time is drawn as one hour, and no item is drawn shorter than 48 minutes. One that runs past midnight stops at the bottom of its first day.

On a phone the week is a list, day by day.

## Month

On a laptop each day shows up to 3 items, then `+N`, and the chosen day is listed below. On a phone each day has marks (a square for an exam) and the list is below. Arrow keys move between days.

## Pressing things

- An item opens the editor. Google items are read-only there.
- A weekly class opens the same sheet as on the College page: "Cancel this class" or "Restore this class" for that date only, and "Edit all classes".
- An empty hour starts a new item with that date and time, through quick add. A day's name (or its Add button) starts one on that day; in a laptop month, so does pressing an empty day. By keyboard, use these and set the time in quick add.

## Files and tests

`src/features/calendar/`: `CalendarPage.tsx`, `Week.tsx`, `Month.tsx`, `items.tsx` (how one entry reads), `calendar.css`. Run `npx vitest run src/features/calendar`.
