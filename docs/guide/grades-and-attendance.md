# Grades and attendance

The rules behind SGPA, CGPA and attendance. They are pure functions: they read what they are given and save nothing.

| File | Holds |
|---|---|
| `src/lib/grades.ts` | `sgpa`, `cgpa` |
| `src/lib/attendance.ts` | `attendance`, `subjectAttendance` |
| `src/lib/marks.ts` | `markTotal` |

Test them with `npx vitest run src/lib/grades.test.ts src/lib/attendance.test.ts`.

## SGPA and CGPA

A grade is worth the points your grade scale gives it. Each subject counts in proportion to its credits:

    SGPA = sum of (points x credits) / sum of credits

With the default scale, one semester with 4 credits of A+, 3 of A and 2 of O:

    (9 x 4) + (8 x 3) + (10 x 2) = 36 + 24 + 20 = 80
    80 / 9 credits = 8.89

CGPA is the same sum over every semester together. If semester 1 was 8.0 over 20 credits:

    (8.0 x 20) + 80 = 240
    240 / (20 + 9) = 240 / 29 = 8.28

### Why not average the SGPAs

(8.0 + 8.89) / 2 = 8.44, which is wrong. It gives the 9-credit semester the same weight as the 20-credit one, so a small good semester counts for far more than it should. The CGPA is 8.28.

### Rules

- Results are rounded to 2 decimals at the end only. CGPA adds up unrounded semester totals.
- `sgpa` covers the subjects it is given, so pass one semester's.
- A fail is 0 points and its credits still count. When you clear it, the new grade replaces it.
- A subject with no grade, or a grade that is no longer in the scale, is left out and counted as `pending`.
- Non-credit subjects (0 credits) never affect the result and are never pending.
- `credits` is the number of credits behind the result. In `cgpa`, `credits` and `pending` are totals across semesters.
- With no graded credits the value is empty (`null`), not 0.
- A semester entered by hand (SGPA and credits) replaces that semester's subjects in the CGPA.
- Hidden subjects still count. Your own trackers never do.

## Marks

Mid-sems, internals, quizzes, labs: each has a name, the marks you got and what they are out of. They are kept on the subject (`subject.marks`).

- One without "Marks you got" is waiting to be marked. It is left out of the total on both sides, so it does not count as zero.
- The total is plain addition, with no weights: 24 / 30 and 8 / 10 make 32 / 40, 80%.
- Getting more than the full marks is allowed, for bonus marks.
- Marks never change SGPA or CGPA. Only the grade does.

## Attendance

Every class counts as attended unless you mark it missed or cancelled. A cancelled class was not held. A missed class was held and not attended.

### Which classes count

- Weekly classes count from their first date or the semester start, whichever is later, until the earliest of the repeat end, the semester end and now.
- A class counts once it has ended. Without an end time, 60 minutes after it starts. Without any time, from the next day. One that runs past midnight counts once it ends the next day.
- A one-off extra class counts on its date, if that is inside the semester.
- A semester with no start date counts from the class's first date.
- Two slots on the same day are two classes.
- A mark on a date with no class is ignored.
- Dates and times are those on your device.

### What you see

- `percent` = attended / held, to 1 decimal. Empty before the first class.
- `canMiss`: how many upcoming classes you can miss and stay at or above the target.
- `mustAttend`: how many in a row you need to get back to the target. 0 if you are there already, empty if it can no longer be reached (a 100% target after a miss).

`canMiss` and `mustAttend` are worked out from the counts, never from the rounded percentage. For 1499 of 1999 the screen says 75%, but the true figure is 74.99%, so you still need 1 class. A target can have up to 2 decimals. A target of 0 means no requirement, and both numbers are 0.

### Examples (target 75%)

34 of 40 attended is 85%. Missing k more keeps you at or above 75% while 34 / (40 + k) >= 0.75, so k <= 5.33: you can miss 5.

12 of 20 attended is 60%. Attending n more gets you there when (12 + n) / (20 + n) >= 0.75, so n >= 12: you must attend 12.

A Monday and Wednesday class, semester starting Monday 7 December, read at noon on Wednesday 30 December: Mondays 7, 14, 21, 28 and Wednesdays 9, 16, 23, 30 make 8. Mark one cancelled and one missed: 7 held, 6 attended, 85.7%. You can miss 1, because 6 / 8 is exactly 75%.

## The screens

| File | Holds |
|---|---|
| `src/modules/college/Grades.tsx` | CGPA, SGPA, grade pickers, past semesters |
| `src/modules/college/Marks.tsx` | the Marks panel of a subject, the small labels under Grades, and the form |
| `src/modules/college/Attendance.tsx` | one subject's attendance, and `NoClassesToday` |
| `src/modules/college/Settings.tsx` | current semester and dates, attendance, grade scale |
| `src/modules/college/college-marks.css` | their styles |

Each brings its own panels, so never mount one inside a `Panel`. Test them with `npx vitest run src/modules/college/grades.test.tsx`.

### Grades

- The current CGPA and this semester's SGPA are at the top, then each semester, the current one first.
- Picking a grade saves it and both numbers change at once. Hidden subjects are listed and marked, because they still count.
- **Add marks** next to a subject records a mid-sem or internal; what is recorded shows under its name. Change or delete them on the subject's page. Deleting offers Undo.
- A grade no longer in your scale stays on the subject, marked "not in your scale", and counts as pending.
- **Add a past semester** takes a semester number, an SGPA from 0 to your scale's highest points (2 decimals at most) and credits above 0. It refuses the current semester and one already entered by hand.
- A semester entered by hand says so and ignores its subjects. **Use subjects instead** switches back; with no subjects it is **Remove semester**. Both offer Undo.

### Attendance

- `<Attendance areaId />` shows nothing when attendance is switched off.
- The first line answers "can I skip?": "You can miss 5 more", "Attend the next 12 classes to reach 75%", "Miss the next class and you drop below 75%", or "You can no longer reach 75%".
- "No longer reach" also appears when the semester has an end date and fewer classes are left than you need in a row. Extra classes added later can change that. Without an end date this cannot be known.
- Under it: the percentage, classes attended, and whether you are below target, in words.
- Then every finished class, newest first, as Attended, Missed or Cancelled. Attended removes the mark, since it is the default.
- With no semester start date it asks you to set one, because holidays before the start would count.
- **No classes today** (`NoClassesToday`) cancels all of today's classes in every subject, including later ones. Undo puts back exactly what was there. It is hidden on days without classes.

### Settings

- Semester dates belong to the current semester. Change the current semester to edit another one's. The end must be after the start. Saving a new end date moves the weekly classes of that semester that ended on the old date; classes you ended on another day stay. If only some could be saved, it says so: press "Save dates" again.
- The attendance target is 1 to 100.
- Grade names must be present and different (ignoring capitals), points 0 to 100, and at least one grade must remain. Nothing changes until **Save grade scale**.
- Renaming a grade renames it on your subjects too.
- Removing a grade (or resetting) asks first if a subject uses it. Those subjects become pending.
- Changing the scale does not change SGPAs entered by hand.
