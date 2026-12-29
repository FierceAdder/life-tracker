# Workouts

The rules behind the gym module: starting a workout, what you lifted last time, your best set, and progress over time. The rules are plain functions; the screens sit on top of them.

## Rules

- **Starting a workout.** A workout from a routine takes the routine's name and has its planned number of sets, none marked done. Each set is filled with the weight and reps of the same set last time. If you planned more sets than last time, the last one repeats. With no history they are 0 and 0. Without a routine you get an empty workout named "Workout".
- **Last time** is the latest started finished workout that has a done set of that exercise. A workout where you skipped the exercise is passed over.
- **History** is finished workouts only. A workout still in progress is ignored.
- **Best set** is the heaviest weight, then the most reps. At 0 kg (bodyweight) that means the most reps. Sets not done, or with 0 reps, never count.
- **New best** means a done set strictly better than the best in history. Matching it is not a new best. The first done set of an exercise is one. Sets of the workout in progress are not compared with each other.
- **Progress** is the best set of each date, oldest first.
- The workout's date is the date on your device, not the UTC date.

## Screens

- **Gym** (`/m/gym`). A workout in progress comes first, with Continue; only one can be open at a time. Otherwise there is Start for each routine and Start empty. Below: this week (Monday to Sunday), recent workouts, routines, exercise history and the weight unit.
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

## Saving with a poor signal

A workout that has not been confirmed saved is also written to the browser's storage (`gym-unsaved:<workout id>`), and the screen says "Not saved yet". It is sent again on the next change or with Retry, and survives closing the tab. Only one save runs at a time, so an older version cannot overwrite a newer one. If the workout was finished on another device, the unfinished copy here is ignored.

## Files

- `src/lib/gym.ts`: the rules.
- `src/modules/gym/Page.tsx`: the Gym page.
- `src/modules/gym/LiveWorkout.tsx`: the workout screen, rest timer and saving.
- `src/modules/gym/ExercisePicker.tsx`: the picker and the exercise names.
- `src/modules/gym/RoutineEditor.tsx`, `ExerciseHistory.tsx`, `gym.css`.
- `src/modules/gym/exercises.json`: the exercise list (`id`, `name`, `muscles`).
- `scripts/build-exercises.mjs`: rebuilds that list from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Unlicense). Run it by hand with `node scripts/build-exercises.mjs` and commit the result. It stops on a bad or repeated entry. The app never downloads anything.

Do not rename or drop ids lightly: saved routines and workouts point at them.

## Test

`npx vitest run src/lib/gym src/modules/gym`
