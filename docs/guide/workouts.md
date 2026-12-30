# Workouts

![The Gym page](../images/gym.jpg)

The rules behind the gym module: the workout plan, starting a workout, what you lifted last time, your best set, and progress over time. The rules are plain functions; the screens sit on top of them.

## Rules

- **Starting a workout.** A workout from a routine takes the routine's name and has its planned number of sets, none marked done. Each set is filled with the weight and reps of the same set last time. If you planned more sets than last time, the last one repeats. With no history the weight is 0 and the reps are the planned ones (the lower number of `8-12`), or 0. Without a routine you get an empty workout named "Workout". While Finish is saving, the rows stay as they are and cannot be changed.
- **Last time** is the latest started finished workout that has a done set of that exercise. A workout where you skipped the exercise is passed over.
- **History** is finished workouts only. A workout still in progress is ignored.
- **Best set** is the heaviest weight, then the most reps. At 0 kg (bodyweight) that means the most reps. Sets not done, or with 0 reps, never count.
- **New best** means a done set strictly better than the best in history. Matching it is not a new best. The first done set of an exercise is one. Sets of the workout in progress are not compared with each other.
- **Progress** is the best set of each date, oldest first.
- The workout's date is the date on your device, not the UTC date.

## The workout plan

A plan says which routine when. It is `profile.gymPlan`, and routines can carry planned reps as written, such as `8-12`.

- **On set weekdays:** each day has a routine or rest.
- **In order, any day:** the routines come up one after another, whichever day it is.
- **What is next** (`nextPlanned`). By weekday: the first planned day from today on. Today is passed over once a workout of that routine is finished. In order: the one after the routine you finished last, or the first.
- **Set up a plan** (Gym page) or start from a common split: push, pull, legs; push, pull, legs, core; upper, lower; full body; one area a day (`splits.ts`). The routines it adds can be edited. A routine you already have under the same name stays as it is.
- **Remove plan** keeps the routines, and offers Undo.

## Importing a plan

Gym, then Import, or `/m/gym?import=1`. Choose a PDF, Word (.docx), text, Markdown or CSV file, JPG, PNG, WebP or HEIC up to 5 MB, or paste the text. Nothing is saved before Save.

- On the check screen you can rename, remove or re-day each workout and change its exercises, sets and reps. A weekday belongs to one workout at a time.
- An exercise that is not in the list is added as your own.
- A routine with the same name is replaced and keeps its id, so its history stays.
- "Follow this as my plan" also saves the plan: by weekday if any workout has one, otherwise in order.
- The reader is `server/workoutPlan.ts` (`POST /api/workout-plan`). It works like [timetable upload](timetable-upload.md): your own Claude Code login, on the laptop only, and the file is not kept. Word files are turned into text with macOS `textutil`.

## Screens

- **Gym** (`/m/gym`). A workout in progress comes first, with Continue; only one can be open at a time. Otherwise there is Start for each routine and Start empty. With a plan, what is due today comes first. Then the muscles worked and recent workouts. Beside them: this week (Monday to Sunday) with the plan, a half-year heatmap, sets per week for 8 weeks, routines, exercise history and the weight unit.
- **Muscles worked.** A 3D figure that lights up the muscles you trained: the more sets, the brighter. Choose Today, 7 days or 30 days. Drag to turn it, or press Front or Back. Pressing a muscle, or its name in the list, shows its sets, when it was last trained and the exercises that did it. The list says everything the figure shows.
- **Recent workouts** show each exercise's best set in that workout, against the time before it: "up from", "down from", "same as before" or "first time".
- **kg or lb** changes the label only. No number is converted.
- **Live workout.** Ticking a set saves the whole workout at once. Sets can be added and removed (removing a ticked one asks), and exercises added with as many sets as last time.
- **New best** also has to beat the ticked sets above it in the same workout, so two equal sets never both show it.
- **Finish** asks only when some sets are unticked, and leaves those out. With nothing ticked it offers to delete the workout. Discard asks first.
- **Editing** a finished workout uses the same screen and saves as you go. Unticked sets are left out when you press Done (not if you only go back). Delete offers Undo.
- **Numbers.** Weight is 0 to 1000 with up to 2 decimals, reps are whole numbers 0 to 1000, and a comma works as the decimal sign. Empty means 0; a weight of 0 shows as Bodyweight. A wrong number stays in the box, is not saved, and its set cannot be ticked.
- **Rest timer.** Starts when a set is ticked. 60, 90, 120 or 180 seconds, remembered on this device. It works from clock times, so it stays right after the phone was locked. At the end it turns white, is read out by screen readers and vibrates where the browser can. No sound.
- **Exercise picker.** Search by name or muscle; recently used come first; 40 are shown at a time. Your own exercise needs a name no other exercise has. The list is downloaded only when the gym is first opened.
- **Unknown exercise** is shown for an id that is no longer in the list. Its sets are kept.
- **Exercise history** has the best set, a line of the best set per day (reps if it is all bodyweight) and every session.

## Heatmap

One square a day, one column a week, brighter for more ticked sets in finished workouts. 20 sets light a square fully. The dashboard card shows 14 weeks, the Gym page 26.

## The figure

- Ticked sets count, including those of a workout still going on. Only an exercise's main muscles count, as the exercise list has them.
- An exercise that works two muscles in the same part of the body counts once there. Parts are listed in `REGIONS`: lats and middle back are Upper back, abductors go with Glutes.
- Fully lit is 6 sets today, 12 in 7 days or 45 in 30 days. That is a scale for the picture, not a target.
- `figure.ts` makes it from flat outlines (`body.json`): each point is pushed out by its distance to the edge, and each muscle bulges a little. It is plain WebGL with no library, and is only downloaded where it is shown. Without WebGL the flat outlines appear.
- There is one body shape for now.

## Saving with a poor signal

A workout that has not been confirmed saved is also written to the browser's storage (`gym-unsaved:<user id>:<workout id>`). The workout screen, the Gym page and the Gym card on the dashboard say "Not saved yet". It is sent again on the next change, with Retry, when the connection returns and when the Gym page or card is opened. It survives closing the tab. Only one save runs at a time, so an older version cannot overwrite a newer one.

A copy that has failed to save, or was left by an earlier visit, is first compared with what the server has now:

| The server's workout | What happens |
|---|---|
| Never existed | The copy is sent |
| Unchanged since this device last saw or sent it | The copy is sent |
| Changed or finished elsewhere, and has every ticked set of the copy | The copy is dropped |
| Changed or finished elsewhere, and lacks ticked sets | Nothing is sent. The sets are listed with **Add these sets** and **Discard** |
| Deleted elsewhere | Nothing is sent. **Save it again** or **Discard** (a copy with no ticked sets is just dropped) |

- Sets are compared by exercise, weight and reps, counting equal ones. A set whose numbers were corrected offline therefore counts as missing.
- Add these sets fills unticked places of the same exercise first, then adds the rest.
- Parked sets are kept in the browser (`gym-unsaved:<user id>:held:<workout id>`) until you choose.
- A finished workout is never reopened by a resend.
- A device that has had no failed save does not compare first: as everywhere else, the last save wins.
- **Signing out deletes unsaved and parked sets** on that device, after a warning. A sign-in that expires by itself keeps them, and only the same person sees them again.
- `/demo` keeps its copies apart (`gym-demo:`) so it never touches real ones.

## Files

- `src/lib/gym.ts`: the rules.
- `src/modules/gym/Page.tsx`: the Gym page.
- `src/modules/gym/LiveWorkout.tsx`: the workout screen and rest timer.
- `src/modules/gym/drafts.ts`: saving, unsaved copies and resending. `Unsaved.tsx`: the notice for parked sets.
- `src/modules/gym/Plan.tsx` (the week, the order and the plan sheet), `usePlan.ts` (starting and saving), `splits.ts`.
- `src/modules/gym/PlanImport.tsx` (the import screen), `planRows.ts` (checked plan to rows), `server/workoutPlan.ts`.
- `src/modules/gym/WorkoutHeat.tsx`: the heatmap. `Card.tsx`: the dashboard card.
- `src/modules/gym/ExercisePicker.tsx`: the picker and the exercise names.
- `src/modules/gym/RoutineEditor.tsx`, `ExerciseHistory.tsx`, `gym.css`.
- `src/modules/gym/Muscles.tsx` (panel), `MuscleGlance.tsx` (dashboard), `BodyMap.tsx` (turning and pressing), `figure.ts` (drawing), `body.json`, `body.css`.
- `src/modules/gym/exercises.json`: the exercise list (`id`, `name`, `muscles`).
- `scripts/build-exercises.mjs`: rebuilds that list from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Unlicense). Run it by hand with `node scripts/build-exercises.mjs` and commit the result. It stops on a bad or repeated entry. The app never downloads anything.

Do not rename or drop ids lightly: saved routines and workouts point at them.

## Test

`npx vitest run src/lib/gym src/modules/gym server/workoutPlan`
