# Workouts

The rules behind the gym module: starting a workout, what you lifted last time, your best set, and progress over time. These are plain functions with no screen of their own.

## Rules

- **Starting a workout.** A workout from a routine takes the routine's name and has its planned number of sets, none marked done. Each set is filled with the weight and reps of the same set last time. If you planned more sets than last time, the last one repeats. With no history they are 0 and 0. Without a routine you get an empty workout named "Workout".
- **Last time** is the latest started finished workout that has a done set of that exercise. A workout where you skipped the exercise is passed over.
- **History** is finished workouts only. A workout still in progress is ignored.
- **Best set** is the heaviest weight, then the most reps. At 0 kg (bodyweight) that means the most reps. Sets not done, or with 0 reps, never count.
- **New best** means a done set strictly better than the best in history. Matching it is not a new best. The first done set of an exercise is one. Sets of the workout in progress are not compared with each other.
- **Progress** is the best set of each date, oldest first.
- The workout's date is the date on your device, not the UTC date.

## Files

- `src/lib/gym.ts`: the rules.
- `src/modules/gym/exercises.json`: the exercise list (`id`, `name`, `muscles`).
- `scripts/build-exercises.mjs`: rebuilds that list from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Unlicense). Run it by hand with `node scripts/build-exercises.mjs` and commit the result. It stops on a bad or repeated entry. The app never downloads anything.

Do not rename or drop ids lightly: saved routines and workouts point at them.

## Test

`npx vitest run src/lib/gym`
