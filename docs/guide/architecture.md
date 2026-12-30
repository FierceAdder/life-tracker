# Architecture

A React single-page app. Screens never talk to a database directly: they read and write through one `Store`.

## The store

Defined in `src/data/types.ts`. Screens get it with `useStore()` and need a `StoreProvider` above them.

| Member | What it does |
|---|---|
| `status` | `loading`, `ready` or `offline` |
| `data` | `profile`, `items`, `areas`, `logs`, `routines`, `workouts`, `plans` |
| `save(collection, row)` | Inserts, or replaces the row with the same id. Rejects on failure |
| `remove(collection, id)` | Deletes one row and what belongs to it |
| `saveProfile(patch)` | Replaces the top-level profile fields given |

Removing an item removes its logs. Removing an area removes its items and their logs.

Do not change `store.data` in place: save the changed row. `DEFAULT_PROFILE` is shared, so copy it (`structuredClone`) before building on it.

`useMemoryStore(initial)` (`memoryStore.ts`) keeps everything in memory. `saveRow` and `removeRow` in the same file are the plain functions behind it, so another store can apply the same rules.

## One shared item

Classes, assignments, exams, contests, events, goals, habits and tasks are all one type, `Item`, told apart by `module` and `kind`. That lets the dashboard and calendar treat them alike. Create one with `newItem({ module, kind, title })`, which fills the other fields and picks a random id.

- Dates are local `YYYY-MM-DD` strings and times are minutes since midnight. Never build a date with `toISOString()`: before 05:30 in India it gives yesterday.
- A weekly repeat is `repeat: { days, until }` (0 is Sunday), and `date` is the first day.
- What happened on one day of a repeat is an `ItemLog` with id `itemId:date`.
- An `Area` is a subject (`module: 'college'`) or a person's own tracker (`module: 'tracker'`). Items point to it with `areaId`.
- Workouts, routines and [imported plans](plans.md) are not items. They have their own collections.

## What is shown

Screens that list items use `useVisibleItems()`, not `data.items`. It adds Google Calendar items (`useGoogleItems()`, see [Google Calendar](google-calendar.md)) and leaves out items of switched-off modules and hidden areas. Nothing is deleted, so switching a module back on brings everything back.

## Routes

Set in `src/app/App.tsx`, all inside `Shell`: `/`, `/calendar`, `/m/:module`, `/subject/:id`, `/tracker/:id`, `/settings`. An unknown or switched-off module, or `/subject/:id` with College off, goes to `/`.

Screen components are default exports. Hooks and helpers are named exports.

## Adding a module

1. In `src/data/types.ts`, add its id to `ModuleId` and, if it should be on for new people, to `DEFAULT_PROFILE.modules`. Add an `ItemKind` only if no existing one fits.
2. Create `src/modules/<id>/Page.tsx` and `Card.tsx` (the dashboard card), and `Settings.tsx` if it has settings.
3. Add one entry to `MODULES` in `src/modules/registry.ts`. The `/m/<id>` route works from that.
4. Add sample items for it in `src/data/sample.ts`.

People who want to track something of their own do not need a module: that is an area with `module: 'tracker'`.
