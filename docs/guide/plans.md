# Imported plans

Plans made elsewhere, such as a study plan from an AI model, brought in so that each day's tasks are in front of you.

![A plan with its tasks for today](../images/plans.jpg)

## Using it

1. On the Plans page press Import a plan and choose a file (PDF, Word, Excel, CSV, text or photo, up to 5 MB) or paste the text. Claude Code reads it on the laptop, Gemini when the app is [hosted](hosting.md).
2. Check what was read.
3. Pick a start date.
4. Save. Daily tasks then show on the dashboard.

Nothing is saved before Save.

The dashboard panel "Today's plan" lists today's tasks and up to three that are open for a period. Late ones are one line that links to the plan. On the Plans page a late task can be moved to today, or the rest of the plan moved so that its oldest late task lands on today. Nothing moves by itself. Every change has Undo.

![The import screen: choose a document or paste the text](../images/import-plan.jpg)

## What a plan holds

`Plan` in `src/data/types.ts`: a title, the goal in words, the goal made from it if any (`goalId`), a start date, whether it has been put away (`ended`), and tasks.

Each `PlanTask` has text, a note, the heading it stood under (such as Week 1), dates, weekdays and the days it was ticked. Its kind comes from those (`taskKind`):

| Kind | Set | Means |
|---|---|---|
| `day` | `from` equals `to` | on that day |
| `window` | two different dates | any time between them |
| `repeat` | weekdays | on those days from `from` until `to`, or with no end |
| `any` | no dates | no date |

## Rules (`src/lib/plans.ts`)

- A day holds what is planned on it, what may be done on it (soonest end first), what is late and what has no date (`dayTasks`).
- A late task stays in view until it is done or moved. `moveToToday` moves one; `shiftPlan` moves all that is not done by a number of days. What is done stays where it was.
- A missed day of a repeating task is not owed. Ticking one is for that day only.
- Progress counts a repeating task once per planned day. With no end anywhere in the plan, it counts up to today.
- A plan that has been put away is kept, but its tasks no longer show.
- The reader answers with days counted from 1 (`PlanDraft`); `fromDraft` turns them into dates from the chosen start.
- A plan must stay under 80 KB (`tooBig`), because a saved row is limited to 100 KB.

## Files and test

| File | What it holds |
|---|---|
| `src/lib/plans.ts`, `plans.test.ts` | The rules |
| `server/plan.ts` | The reader, `POST /api/plan` |
| `src/modules/plans/ImportPlan.tsx` | The import screen |
| `src/modules/plans/Page.tsx` | The Plans page |
| `src/modules/plans/TodayPlan.tsx` | The dashboard panel |
| `src/modules/plans/Card.tsx` | The dashboard card |
| `src/modules/plans/parts.tsx` | Saving, ticking and Undo, shared by the three |

`npx vitest run src/lib/plans src/modules/plans server`
