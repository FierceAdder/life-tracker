# Life tracker: design and build plan

**Goal:** one calm place that shows what is on your plate across college and life, so nothing slips and you keep your focus. It tracks things; it never schedules, nags or decides for you.

## You decided
- Laptop and phone, synced from day one.
- Greyscale aurora scene with Winter-style clear glass; colour only for urgent things.
- Modules can be switched on or off, and anyone can make their own trackers.
- Dashboard cards can be moved and resized.
- Workouts are logged in our own app; openGym is an optional extra later.
- Assignment deadlines and life events are what slip, so the dashboard leads with them.
- The timetable repeats weekly, and can be read from an image or PDF.
- Google sign-in, and Google Calendar shown inside the app.
- AI is used only to read uploaded timetables.
- College calculates SGPA and CGPA from credits.
- Attendance is optional and must not need daily marking.
- The choice of technology is mine, as long as it can become a phone app.
- The planner files are someone else's, so I use their ideas only: no copied code or photo.

## What you will see
- **Dashboard:** Now and Next at the top, then at most three things that need attention (deadlines and events first), a 14-day strip, and one small card per active module.
- **Quick add on every screen:** type "DBMS assignment Friday 5pm", check how it was read, save.
- **Calendar:** week and month, with every module's dates together, so a family function landing on an exam week is obvious.
- **College:** a page per subject with class times, exams with countdowns, assignments, and resource links.
- **Timetable upload:** add a photo, screenshot or PDF. You see the classes it found beside your original, with unclear ones marked; fix or remove any, then confirm. Nothing reaches the calendar before that. You can also type it in.
- **Grades:** give each subject its credits and, when results arrive, its grade. SGPA is the credit-weighted average for one semester; CGPA is the same across all your semesters, not an average of SGPAs. For past semesters you can enter just the SGPA and total credits. Subjects without a grade yet are left out and shown as pending.
- **Grade scale:** starts as a common 10-point scale (O 10, A+ 9, A 8, B+ 7, B 6, C 5, P 4, F 0) and each person can edit it, since colleges differ. Non-credit subjects never affect the result.
- **Attendance (off by default):** every class counts as attended unless you tap Missed or Cancelled. It shows your percentage and how many more you can miss against a target you set.
- **Google Calendar:** connect it, pick which calendars to show, and assign each to a module. Your contest calendar can fill the Contests tab and keep updating itself. It is read-only: we never change your Google Calendar, and Google keeps sending its own reminders.
- **Movable cards:** press Edit layout, then drag or resize; Reset brings the default back. Laptop and phone each remember their own layout; on the phone you reorder cards and pick small or large. Now, Next and Needs attention stay fixed at the top so the important part cannot be buried.
- **Contests, Events, Goals, Side quests, Habits, Gym:** one tab each.
- **Gym:** build routines, then log sets, reps and weight with last time's numbers already filled in. Includes a rest timer, personal bests, progress per exercise and your own exercises.
- **Side quests** never show as overdue. They wait until you want them.
- **Own trackers:** a name, a list, optional dates and optional progress. They appear on the dashboard like built-in modules.
- **First run:** pick your modules. Switching one off hides it everywhere and keeps its data.
- Laptop has a slim side rail; phone has a bottom bar with Dashboard, Calendar, Add and More.

```
 Dashboard   | Thu 31 Dec          [ Add anything...        ]
 Calendar    | NOW  Free until 11:00    NEXT  DBMS, Lab 3
 College     | NEEDS ATTENTION  1 OS assignment  2 ...  3 ...
 Gym         | 14 DAYS  . . # . . ! . . . # . . . .
 + Tracker   | [College]  [Gym]  [Goals]  [Side quests]
```

## How it gets built
- **My pick:** a React and TypeScript web app (Vite), with Supabase for sign-in, database and sync. It works in the browser and from your phone's home screen.
- **Becoming an app:** Capacitor (free, MIT) can wrap this same code for iPhone and Android, and adds phone notifications. No rewrite, and the same accounts and data.
- **Considered:** a single HTML file like the planners (cannot sync), and React Native from the start (feels more native, but the glass look and movable cards are harder, and laptop use is weaker).
- **Reading timetables:** crowded grids, merged cells and photos defeat plain text recognition, so this one feature uses an AI model that can read images. It runs only when you upload, costs a small amount per upload, and we never store the file. The rest of the app stays AI-free.
- **Google Calendar access:** asked for only when you press Connect, not at sign-in. The access key stays on the server and never reaches the browser. Calendars refresh when you open the app.
- **Exercises:** free-exercise-db, a public-domain list of 800+ exercises. No openGym code or animations: its code licence would make us publish ours, and its animations are licensed for openGym only.
- **Movable cards:** react-grid-layout, an established free (MIT) library, instead of writing drag and resize myself.
- **One shared list underneath:** every exam, contest, event and task is the same kind of item tagged with its module. That is what makes the dashboard, calendar and own trackers work without special cases.
- **Privacy:** database rules let each person read and write only their own data, even before friends join.
- **Look:** a freely licensed aurora photo turned greyscale, few glass layers, readable text over it, and solid panels for people who reduce transparency or motion.

## Build order
1. **Clickable look:** dashboard and one subject page with sample data, on laptop and phone, including moving and resizing cards. You approve the style before anything else is built.
2. **Foundation:** Google sign-in, database, privacy rules, sync, module switches. Check: two accounts cannot see each other's data; a phone edit appears on the laptop.
3. **Daily core:** quick add, dashboard, calendar, College with weekly classes and SGPA/CGPA. Check: tests for dates, repeats, what counts as needing attention, and SGPA/CGPA against results worked out by hand.
4. **Bring your life in:** timetable upload, then Google Calendar. Check: your real timetable imports correctly after confirming; refreshing or importing twice never creates duplicates.
5. **The rest of life:** Events, Contests, Goals, Side quests and own trackers, then Gym, Habits and attendance.
6. **Polish:** motion using apple-design, a web-design-guidelines review, keyboard use, empty screens, export and delete my data.
7. **Two weeks of your real use,** then fixes, then a few friends. Syncing to your phone needs a private hosted link from step 2; public launch stays for later.

## Left out for now
**Later, likely:** our own notifications, the phone app, and openGym import.

**Not planned:** AI beyond timetable reading, news, money, sleep data, smart lights, sharing between friends, and writing to Google Calendar.

## Risks
- **Too much on screen** would recreate the problem, hence the limit of three.
- **Upkeep:** if adding takes more than a few seconds you will stop, so quick add comes before the extra modules.
- **Google's rules:** while the app is in Google's testing mode, a calendar connection [expires after seven days](https://support.google.com/cloud/answer/15549945). An unverified app also shows a warning screen and is capped at 100 users for good. That is fine for you and friends, but Google's review is needed before a public launch.
- **Timetable mistakes:** a wrong class time is worse than none, hence the confirmation beside the original.
- **Offline:** version one shows the last loaded data but needs internet to save changes.
- **Blur can be slow on cheaper phones,** so I test it in step 1.
- **Reddit blocked me from reading the post,** so I used your saved screenshots and GIF. Paste any comments you want considered.

## Confirmed on 30 December 2026
- The grade scale above is exact, and 75% is the exact attendance requirement. Both are defaults each person can edit.
- A fail counts as 0 until cleared; the new grade then replaces it (assumed, not objected to).
- The timetable file goes straight to the reading service and is never stored, which is stricter than deleting it after confirmation.
- For now the timetable is read by the Claude Code CLI on the user's own laptop, through the local dev server. This cannot be hosted for friends, so it is replaced before Task 19.
- Waves 1 to 4 are built without a pause for approving the look; the user reviews after wave 4.
- Documentation is written with each task, in `docs/guide/`.
