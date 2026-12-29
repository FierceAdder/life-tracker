# Life Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A synced laptop and phone web app that shows everything on a student's plate in one calm place, with modules each person switches on or off.

**Architecture:** A React single-page app. Every screen reads and writes through one `Store` interface, so screens are built against an in-memory store while the Supabase store is built in parallel. All rules (dates, attention, grades, attendance, gym) are pure functions with tests. Google Calendar runs in a Supabase edge function. Timetable reading runs the user's own Claude Code CLI from the local dev server for now; hosting it needs a different reader later.

**Tech Stack:** React 19, TypeScript, Vite 8, react-router 8, @tanstack/react-query 5, react-grid-layout 3, chrono-node 2, @fontsource-variable/albert-sans, Supabase (auth, Postgres, edge functions), Vitest 5, Playwright 1.66.

**Spec:** `docs/superpowers/specs/2026-12-30-life-tracker-design.md`

## Waves: what runs at the same time

| Wave | Agents in parallel | Needs |
|---|---|---|
| 0 | Task 1 | nothing |
| 1 | Tasks 2, 3, 4, 5, 6 | Task 1 |
| 2 | Tasks 7, 8, 9 | Wave 1 |
| 3 | Tasks 10, 11, 12, 13, 14 | Wave 2 |
| 4 | Tasks 15, 16, 17 | Wave 3 |
| **Stop** | **The user reviews everything on laptop and phone** | Wave 4 |
| 5 | Task 18, then Task 19 | the user's go-ahead |

Rules for parallel work:
- Each agent works in its own git worktree and changes only the files its task lists. Task 1 creates a stub for every shared mount point, so no two tasks in a wave edit the same file.
- Agents use the `sonnet` model. The coordinating session merges each wave, runs `npm run check`, and has the wave reviewed before starting the next.
- An agent that needs a change to `src/data/types.ts` stops and reports it. Only the coordinator changes that file.

## What the user must provide

- **For Task 12:** the real timetable in `References/` with name and roll number covered.
- **Before Wave 3 (Tasks 13 and 14):** a Google Cloud OAuth client (Web), with the user and friends as test users.
- **Before Task 19:** a Supabase project, a GitHub repository, and a Render account for hosting.
- Docker Desktop running for Task 9 onwards (local Supabase).

## Documentation, written along the way

Each task adds or updates one short page in `docs/guide/`, named after its area, in plain words: what it does, how it behaves in edge cases, which files hold it, how to test it. Exported functions whose rules are not obvious from their name get a one-line comment saying why. Task 1 creates `README.md` (what it is, how to run it, folder map) and `docs/guide/architecture.md` (the store, the shared item, how to add a module). The coordinator keeps `README.md` current after each wave.

## Global Constraints

- It tracks things. It never schedules, nags or decides for the user.
- Greyscale everywhere. The only colour is `--urgent`, used only for overdue items and items due today or tomorrow.
- "Needs attention" never shows more than 3 items.
- Side quests never appear as overdue or in "Needs attention".
- Switching a module off hides it everywhere and keeps its data.
- Defaults, all editable per person: grade scale O 10, A+ 9, A 8, B+ 7, B 6, C 5, P 4, F 0; attendance requirement 75%; attendance off.
- Google Calendar is read-only. Google tokens never reach the browser.
- AI is used only in the timetable reader. Nothing from it is saved before the user confirms. The uploaded file is never stored.
- No code, photo or text copied from `References/`. `References/` is git-ignored.
- No openGym code or media. Exercise names come from free-exercise-db (Unlicense), without its images.
- Dates are local `YYYY-MM-DD` strings; times are minutes since midnight. Never build a date string with `toISOString()`.
- Respect `prefers-reduced-motion`, `prefers-reduced-transparency` and `prefers-contrast`. Every action works by keyboard. Touch targets are at least 44px.
- No dependency beyond the Tech Stack without asking the coordinator.

## Review Focus

1. Using the app between midnight and 05:30 in India: "today" must be the local date, not yesterday's UTC date (test in Task 3).
2. Typing `5/1`: it means 5 January, not 1 May (test in Task 5).
3. More than 1,000 saved records: Supabase returns at most 1,000 rows per request by default, so older data must not silently vanish (test in Task 9).
4. Saving with no connection, or tapping Save twice: the typed text stays with an error, and a retry never creates a second copy (tests in Tasks 9 and 10).
5. Uploading something that is not a timetable, or an unsupported file: a clear message, and nothing is imported (test in Task 12).

## File Map

```
src/data/       types.ts, StoreContext.tsx, memoryStore.ts, sample.ts, selectors.ts, supabaseStore.tsx
src/lib/        dates.ts, occurrences.ts, attention.ts, grades.ts, attendance.ts, quickAdd.ts, gym.ts
src/ui/         scene, glass panel, button, field, sheet, toast, list row; tokens.css
src/app/        App.tsx, Shell.tsx, Dashboard/, SignIn.tsx, FirstRun.tsx, Settings.tsx
src/modules/    registry.ts and one folder per module: Page.tsx, Card.tsx, optional Settings.tsx
src/features/   quickadd/, calendar/, timetable/, google/
supabase/       migrations/, functions/google-calendar, functions/delete-account
e2e/            Playwright tests
```

---

### Task 1: Project, shared types and stubs

**Files:**
- Create: project config, `src/data/{types.ts,StoreContext.tsx,memoryStore.ts,sample.ts,selectors.ts}`, `src/modules/registry.ts`, stubs listed below, `.gitignore`
- Test: `src/data/memoryStore.test.ts`, `src/data/selectors.test.ts`

**Interfaces:**
- Produces: everything in this block. Later tasks import these names exactly.

```ts
// src/data/types.ts
export type DateStr = string            // 'YYYY-MM-DD', local
export type ModuleId = 'college' | 'contests' | 'events' | 'goals' | 'quests' | 'habits' | 'gym'
export type ModuleKey = ModuleId | 'tracker'
export type ItemKind = 'class' | 'assignment' | 'exam' | 'resource' | 'contest' | 'event' | 'goal' | 'quest' | 'habit' | 'task'
export type LogStatus = 'done' | 'missed' | 'cancelled'

export interface Repeat { days: number[]; until: DateStr | null }  // weekly; 0 = Sunday
export interface Item {
  id: string; module: ModuleKey; areaId: string | null; kind: ItemKind; title: string
  date: DateStr | null; endDate: DateStr | null       // for repeats, date is the first day
  time: number | null; endTime: number | null
  repeat: Repeat | null; done: boolean
  place: string; url: string; note: string
  progress: { have: number; target: number; unit: string } | null
  source: 'user' | 'google'
}
export interface Area {                               // a subject, or a person's own tracker
  id: string; module: 'college' | 'tracker'; name: string; hidden: boolean
  subject: { semester: number; credits: number; grade: string | null } | null  // credits 0 = non-credit
}
export interface ItemLog { id: string; itemId: string; date: DateStr; status: LogStatus } // id = `${itemId}:${date}`
export interface GradePoint { grade: string; points: number }
export interface Semester { number: number; start: DateStr | null; end: DateStr | null; manual: { sgpa: number; credits: number } | null }
export interface SetEntry { exerciseId: string; weight: number; reps: number; done: boolean }
export interface Exercise { id: string; name: string; muscles: string[] }
export interface Routine { id: string; name: string; exercises: { exerciseId: string; sets: number }[] }
export interface Workout { id: string; routineId: string | null; name: string; date: DateStr; startedAt: number; endedAt: number | null; sets: SetEntry[] }
export interface LaptopCard { i: string; x: number; y: number; w: number; h: number }
export interface PhoneCard { i: string; size: 'small' | 'large' }
export interface Profile {
  name: string; setupDone: boolean; modules: ModuleId[]
  gradeScale: GradePoint[]; attendance: { on: boolean; target: number }
  semesters: Semester[]; currentSemester: number
  weightUnit: 'kg' | 'lb'; customExercises: Exercise[]
  layout: { laptop: LaptopCard[]; phone: PhoneCard[] } | null   // null = default
  googleCalendars: { id: string; name: string; module: ModuleId; shown: boolean }[]
}
export interface Data { profile: Profile; items: Item[]; areas: Area[]; logs: ItemLog[]; routines: Routine[]; workouts: Workout[] }
export type Collection = 'items' | 'areas' | 'logs' | 'routines' | 'workouts'
export interface Store {
  status: 'loading' | 'ready' | 'offline'; data: Data
  save<C extends Collection>(c: C, row: Data[C][number]): Promise<void>   // insert or replace by id; rejects on failure
  remove(c: Collection, id: string): Promise<void>                        // removing an item removes its logs; removing an area removes its items
  saveProfile(patch: Partial<Profile>): Promise<void>
}
export const DEFAULT_PROFILE: Profile
export function newItem(patch: Partial<Item> & Pick<Item, 'module' | 'kind' | 'title'>): Item  // id = crypto.randomUUID()

// StoreContext.tsx   StoreProvider({ store, children }), useStore(): Store
// memoryStore.ts     useMemoryStore(initial: Data): Store
// sample.ts          sampleData(today: DateStr): Data
// selectors.ts       visibleItems(data: Data, google: Item[]): Item[]; useVisibleItems(): Item[]
// registry.ts        MODULES: { id: ModuleId; name: string; Page: ComponentType; Card: ComponentType; Settings?: ComponentType }[]
```

- [ ] **Step 1:** `git init -b main`; ignore `node_modules`, `dist`, `.env*`, `References/`, `.DS_Store`, `.claude/`. Scaffold Vite React TypeScript in the project root with the Tech Stack packages. Add scripts `dev`, `build`, `test`, `e2e`, and `check` (`tsc --noEmit && vitest run && vite build`).
- [ ] **Step 2: Write the failing tests**

```ts
// selectors.test.ts
it('hides items of switched-off modules and hidden trackers, and keeps the data', () => {
  const data = sampleData('2026-12-30'); const before = data.items.length
  data.profile.modules = data.profile.modules.filter(m => m !== 'gym' && m !== 'contests')
  data.areas.find(a => a.module === 'tracker')!.hidden = true
  const google = [newItem({ module: 'contests', kind: 'contest', title: 'Round 1', source: 'google' })]
  const shown = visibleItems(data, google)
  expect(shown.some(i => i.module === 'contests' || i.module === 'tracker')).toBe(false)
  expect(data.items.length).toBe(before)
})
// memoryStore.test.ts
it('replaces a row with the same id instead of adding a second')   // save twice, expect one row, latest title
it('removes the logs of a removed item')
it('removes the items of a removed area')
```

- [ ] **Step 3:** Run `npm test`. Expected: FAIL, modules missing.
- [ ] **Step 4:** Implement the files. `sampleData` covers every module: 5 subjects with weekly classes, 3 assignments, 2 exams, 1 family event, 2 contests, 2 goals, 2 quests, 3 habits, 1 own tracker, 2 workouts, 1 past semester entered by hand.
- [ ] **Step 5:** Create stubs that render their own name: `src/app/{Shell,SignIn,FirstRun,Settings}.tsx`, `src/app/Dashboard/Dashboard.tsx`, `src/modules/<each ModuleId>/{Page,Card}.tsx`, `src/modules/college/{SubjectPage,Grades,Attendance,Settings}.tsx`, `src/modules/tracker/{Page,Card}.tsx`, `src/features/quickadd/QuickAdd.tsx`, `src/features/calendar/CalendarPage.tsx`, `src/features/timetable/TimetableUpload.tsx`, `src/features/google/{GooglePanel.tsx,useGoogleItems.ts}` (hook returns `[]`). Routes in `App.tsx`: `/`, `/calendar`, `/m/:module`, `/subject/:id`, `/tracker/:id`, `/settings`.
- [ ] **Step 6:** Run `npm run check`. Expected: all pass. Commit `project setup and shared types`.

### Task 2: The look: scene, glass and shell

**Files:**
- Create: `src/ui/{tokens.css,Scene.tsx,Panel.tsx,Button.tsx,Field.tsx,Sheet.tsx,Toast.tsx,Row.tsx,index.ts}`, `public/aurora.webp`, `CREDITS.md`
- Modify: `src/app/Shell.tsx`
- Test: `src/ui/ui.test.tsx`

**Interfaces:**
- Produces: `Panel({ title?, action?, children })`; `Button({ variant?: 'solid' | 'quiet' | 'danger', ...button props })`; `Field({ label, error?, ...input props })`; `Sheet({ open, onClose, title, children })`; `useToast(): (message: string, undo?: () => void) => void`; `Row({ title, meta?, done?, onToggle?, urgent?, onOpen? })`.

- [ ] **Step 1:** Load the `apple-design` and `frontend-design` skills. Look at both planners and the screenshots in `References/` for feel only.
- [ ] **Step 2:** Choose an aurora-over-mountains photo that is CC0 or under the Unsplash licence. Convert to greyscale WebP, 2400px wide, under 350 KB. Record its page URL, author and licence in `CREDITS.md`.
- [ ] **Step 3: Write the failing tests:** `Sheet` moves focus inside when opened, closes on Escape and returns focus to its trigger; `Row` with `onToggle` is a labelled checkbox; `Field` links its error to the input with `aria-describedby`.
- [ ] **Step 4:** Implement with these tokens: `--ink #fff; --mist rgb(255 255 255 / .8); --dim rgb(255 255 255 / .66); --hair rgb(255 255 255 / .14); --night #08090b; --glass rgb(14 15 18 / .42); --glass-solid #16171a; --urgent #ff8f66; --r-panel 1.6rem; --r-ctl .85rem`. Font Albert Sans. One `backdrop-filter: blur(12px)` layer per panel, never nested. A shade over the photo keeps text at 4.5:1 contrast at its brightest point. Reduced transparency switches to `--glass-solid`.
- [ ] **Step 5:** `Shell`: slim side rail from 900px up (Dashboard, Calendar, active modules, own trackers, Settings); below that, a bottom bar with Dashboard, Calendar, Add, More. `QuickAdd` is mounted in the shell so it is on every screen. Respect safe-area insets.
- [ ] **Step 6:** Run `npm run check`, expected pass. Commit `glass look and app shell`.

### Task 3: Dates, repeats and what needs attention

**Files:**
- Create: `src/lib/{dates.ts,occurrences.ts,attention.ts}` and a `.test.ts` beside each

**Interfaces:**
- Produces:
  - `toDateStr(d: Date): DateStr`, `addDays(d: DateStr, n: number): DateStr`, `daysBetween(a, b): number`, `weekday(d: DateStr): number`, `minutesOf(d: Date): number`, `formatTime(min: number): string`, `formatDay(d: DateStr, today: DateStr): string`
  - `interface Occurrence { item: Item; date: DateStr; time: number | null; endTime: number | null; status: LogStatus | null }`
  - `occurrences(items: Item[], logs: ItemLog[], from: DateStr, to: DateStr): Occurrence[]` sorted by date, then all-day first, then time
  - `nowNext(items, logs, now: Date): { now: Occurrence | null; next: Occurrence | null }`
  - `attention(items, logs, now: Date): { top: Item[]; more: number }`, `isUrgent(item: Item, now: Date): boolean`

- [ ] **Step 1: Write the failing tests** (set `process.env.TZ = 'Asia/Kolkata'` in the Vitest config)

```ts
expect(toDateStr(new Date('2026-12-30T20:00:00Z'))).toBe('2026-12-31')   // 01:30 in India
expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3)
// a Mon/Wed class from 2026-12-28 until 2027-01-06
expect(occurrences([cls], [], '2026-12-28', '2027-01-31').map(o => o.date))
  .toEqual(['2026-12-28', '2026-12-30', '2027-01-04', '2027-01-06'])
// a cancelled log keeps the occurrence with status 'cancelled'; nowNext skips it
// an event with endDate appears on every day it covers
// a finished one-off item appears with status 'done'
```

Attention tests, now = 2026-12-30 10:00: returns at most 3 with the rest counted in `more`; an overdue assignment comes first; an exam 14 days away is included and one 15 days away is not; a quest dated yesterday is never included; yesterday's event is not included; done items are not included; classes and habits are never included. `isUrgent` is true for overdue, today and tomorrow, false for two days away, always false for quests.

- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. Attention windows in days: assignment 7, task 7, goal 7, exam 14, event 7, contest 2. Only assignment, task and goal can be overdue. Order: overdue, then date and time; on a tie, assignment, exam and event come before the rest.
- [ ] **Step 4:** Run `npm test`, expected PASS. Commit `date, repeat and attention rules`.

### Task 4: SGPA, CGPA and attendance rules

**Files:**
- Create: `src/lib/{grades.ts,attendance.ts}` and a `.test.ts` beside each

**Interfaces:**
- Produces:
  - `interface GradeResult { value: number | null; credits: number; pending: number }` (value rounded to 2 decimals only here)
  - `sgpa(subjects: Area[], scale: GradePoint[]): GradeResult`
  - `cgpa(areas: Area[], semesters: Semester[], scale: GradePoint[]): GradeResult`
  - `attendance(heldDates: number, missed: number, target: number): { attended: number; percent: number | null; canMiss: number; mustAttend: number | null }`
  - `subjectAttendance(area: Area, items: Item[], logs: ItemLog[], semester: Semester, now: Date, target: number)` with the same return type; a class counts once its end time has passed, and cancelled classes do not count

- [ ] **Step 1: Write the failing tests**

```ts
// credits 4 A+, 3 A, 2 O
expect(sgpa(sem2, SCALE)).toEqual({ value: 8.89, credits: 9, pending: 0 })
// semester 1 by hand: SGPA 8.0, 20 credits; semester 2 as above
expect(cgpa(sem2, semesters, SCALE).value).toBe(8.28)                   // not 8.44, the plain average
expect(sgpa([subject(4, 'F'), subject(4, 'O')], SCALE).value).toBe(5)
expect(sgpa([subject(4, 'O'), subject(3, null)], SCALE)).toEqual({ value: 10, credits: 4, pending: 1 })
expect(sgpa([subject(0, 'O')], SCALE)).toEqual({ value: null, credits: 0, pending: 0 })
expect(sgpa([subject(4, 'Z')], SCALE).pending).toBe(1)                   // grade removed from the scale

expect(attendance(40, 6, 75)).toEqual({ attended: 34, percent: 85, canMiss: 5, mustAttend: 0 })
expect(attendance(20, 8, 75)).toEqual({ attended: 12, percent: 60, canMiss: 0, mustAttend: 12 })
expect(attendance(0, 0, 75).percent).toBeNull()
expect(attendance(10, 1, 100).mustAttend).toBeNull()                     // can no longer reach 100%
```

- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. A semester entered by hand takes precedence over its subjects. CGPA uses unrounded semester totals. Attendance in whole numbers to avoid rounding errors: `canMiss = floor((attended*100 - target*held) / target)`, `mustAttend = ceil((target*held - attended*100) / (100 - target))`, neither below 0.
- [ ] **Step 4:** Run `npm test`, expected PASS. Commit `grade and attendance rules`.

### Task 5: Understanding a typed sentence

**Files:**
- Create: `src/lib/quickAdd.ts`, `src/lib/quickAdd.test.ts`

**Interfaces:**
- Produces: `parseQuickAdd(text: string, now: Date, subjects: Area[]): { title: string; date: DateStr | null; time: number | null; endTime: number | null; kind: ItemKind; module: ModuleId; areaId: string | null }`

- [ ] **Step 1: Write the failing tests**, now = Wednesday 2026-12-30 10:00 with a subject named DBMS

```ts
'DBMS assignment Friday 5pm'  -> title 'DBMS assignment', date '2027-01-01', time 1020, kind 'assignment', module 'college', areaId dbms
'OS exam 5/1'                 -> date '2027-01-05', kind 'exam', module 'college', areaId null
'Codeforces round tomorrow 8pm' -> date '2026-12-31', time 1200, kind 'contest', module 'contests'
"Cousin's wedding 14 Feb"     -> date '2027-02-14', time null, kind 'event', module 'events'
'learn guitar someday'        -> title 'learn guitar', date null, kind 'quest', module 'quests'
'buy charger'                 -> title 'buy charger', date null, kind 'task', module 'events'
```

- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement with `chrono.en.GB` and `forwardDate: true`; the title is the text minus the matched date words. Keywords only, no AI: assignment/homework/lab/submit; exam/quiz/midsem/endsem/test; contest/codeforces/leetcode/codechef/atcoder/hackathon; someday. A subject name match sets college; without a keyword it is an assignment. Anything else with a date is an event; without a date it is a task.
- [ ] **Step 4:** Run `npm test`, expected PASS. Commit `quick add sentence reading`.

### Task 6: Workout rules and exercise list

**Files:**
- Create: `src/lib/gym.ts`, `src/lib/gym.test.ts`, `src/modules/gym/exercises.json`, `scripts/build-exercises.mjs`

**Interfaces:**
- Produces: `startWorkout(routine: Routine | null, workouts: Workout[], now: Date): Workout`; `lastSets(workouts: Workout[], exerciseId: string, excludeId?: string): SetEntry[]`; `bestSet(workouts, exerciseId): SetEntry | null`; `isNewBest(set: SetEntry, earlier: Workout[]): boolean`; `progress(workouts, exerciseId): { date: DateStr; weight: number; reps: number }[]`

- [ ] **Step 1: Write the failing tests:** starting a routine pre-fills each set's weight and reps from the most recent finished workout containing that exercise, with `done: false`; with no history it pre-fills 0 and 0; extra planned sets repeat the last known set; `bestSet` prefers heavier weight, then more reps (45 kg x 9 beats 42.5 kg x 10); bodyweight sets at 0 kg compare by reps; sets not marked done never count; an equal set is not a new best; `progress` gives the best set per date, oldest first.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. The script reads free-exercise-db's combined JSON and writes only `{ id, name, muscles }`. Commit its output. Add the source to `CREDITS.md` in the merge, not in this branch.
- [ ] **Step 4:** Run `npm test`, expected PASS. Commit `workout rules and exercise list`.

### Task 7: Dashboard with movable cards

**Files:**
- Modify: `src/app/Dashboard/Dashboard.tsx`, all `src/modules/*/Card.tsx`
- Create: `src/app/Dashboard/{TopStrip,FourteenDays,CardGrid}.tsx`, `src/app/Dashboard/layout.ts`
- Test: `src/app/Dashboard/layout.test.ts`, `src/app/Dashboard/Dashboard.test.tsx`

**Interfaces:**
- Consumes: `useStore`, `useVisibleItems`, `MODULES`, `nowNext`, `attention`, `isUrgent`, `occurrences`, UI parts
- Produces: `resolveLayout(saved: Profile['layout'], cardIds: string[]): { laptop: LaptopCard[]; phone: PhoneCard[] }`. Card ids are the module id, or `tracker:<areaId>`.

- [ ] **Step 1: Write the failing tests:** `resolveLayout` drops cards for switched-off modules, appends newly switched-on ones at the bottom, and keeps the saved place when a module is switched off and on again; the dashboard shows Now, Next and at most 3 attention items plus "N more"; with nothing due it reads "Nothing needs attention"; in edit mode, arrow keys move the focused card and Shift+arrow resizes it; Reset restores the default.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. Now, Next and Needs attention sit above the grid and cannot move. Dragging works only after pressing Edit layout. Laptop uses react-grid-layout with 12 columns. Below 900px, cards are a list with Move up, Move down and Small/Large buttons. Save when Done is pressed; a hidden module's saved position stays in the profile. `FourteenDays` marks each day with item counts and opens that day in the calendar.
- [ ] **Step 4:** Run `npm run check`, expected pass. Take screenshots at 1440x900 and 390x844. Commit `dashboard`.

### Task 8: College and subject pages

**Files:**
- Modify: `src/modules/college/{Page,SubjectPage}.tsx`
- Create: `src/modules/college/ItemEditor.tsx`
- Test: `src/modules/college/college.test.tsx`

**Interfaces:**
- Consumes: `useStore`, `occurrences`, UI parts; mounts `<Grades />`, `<Attendance areaId />` and `<TimetableUpload />`
- Produces: `ItemEditor({ item, onClose })`, used by every other module to edit any `Item`

- [ ] **Step 1: Write the failing tests:** adding a subject with name, semester and credits lists it; the subject page shows next class, exams with days left ("Tomorrow", "in 12 days"), assignments and resource links; only `http` and `https` links are accepted; ticking an assignment marks it done with Undo; cancelling one class affects that date only; deleting a subject asks first and names how many items go with it.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. `ItemEditor` covers title, date, time, end, weekly days, place, link, note and progress, showing only the fields that fit the kind.
- [ ] **Step 4:** Run `npm run check`, expected pass. Commit `college and subject pages`.

### Task 9: Database, privacy rules and sync

**Files:**
- Create: `supabase/config.toml`, `supabase/migrations/0001_records.sql`, `src/data/supabaseStore.tsx`, `src/data/supabaseClient.ts`, `.env.example`
- Test: `src/data/supabase.integration.test.ts` (own script `npm run test:db`)

**Interfaces:**
- Consumes: `Store`, `Data`, `DEFAULT_PROFILE`
- Produces: `useSupabaseStore(userId: string): Store`; `supabase` client; table `records(user_id uuid, id text, kind text, data jsonb, updated_at timestamptz, primary key (user_id, id))`

- [ ] **Step 1:** `npx supabase init`. Write the migration: `kind` limited to `profile, items, areas, logs, routines, workouts`; `user_id` defaults to `auth.uid()` and cascades when the user is deleted; `data` limited to 100 KB; row-level security on, with select, insert, update and delete allowed only where `user_id = auth.uid()`; added to the realtime publication. Comment in the file: `shortcut: one jsonb table loaded whole per person, split out dated items when the server must query by date (notifications)`.
- [ ] **Step 2: Write the failing tests** against local Supabase with two email test users: user B cannot read, change, delete or insert rows as user A; saving the same id twice leaves one row; 1,250 records all load; a save from client 1 reaches client 2 within 5 seconds; a failed save rejects and restores the previous value on screen.
- [ ] **Step 3:** Run `npx supabase start && npm run test:db`. Expected: FAIL.
- [ ] **Step 4:** Implement: load in pages of 1,000 ordered by id; React Query cache kept in `localStorage` per user so the last loaded data shows offline, and cleared at sign-out; optimistic updates with rollback; one realtime channel that refreshes on change, plus refresh on window focus. `status` is `offline` when `navigator.onLine` is false.
- [ ] **Step 5:** Run `npm run test:db`, expected PASS. Commit `database, privacy rules and sync`.

### Task 10: Quick add and calendar

**Files:**
- Modify: `src/features/quickadd/QuickAdd.tsx`, `src/features/calendar/CalendarPage.tsx`
- Create: `src/features/calendar/{Week,Month}.tsx`
- Test: `src/features/quickadd/quickadd.test.tsx`, `src/features/calendar/calendar.test.tsx`

**Interfaces:**
- Consumes: `parseQuickAdd`, `newItem`, `occurrences`, `useVisibleItems`, `ItemEditor`

- [ ] **Step 1: Write the failing tests:** typing shows how it was read (day, time, where it goes) before saving, and each part can be changed; Enter saves; when saving fails, the text stays with "Couldn't save. Check your connection and try again."; pressing Save twice, or retrying, creates one item; `/` focuses the box on laptop. Calendar: a day shows classes, a Google event and a family function together; cancelled classes are struck through; Google items open read-only with a link to Google Calendar; month view shows at most 3 per day, then "+N".
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. Create the item id when typing starts and reuse it for retries. Week view is hours on laptop and a day-by-day list on phone.
- [ ] **Step 4:** Run `npm run check`, expected pass. Commit `quick add and calendar`.

### Task 11: Grades and attendance screens

**Files:**
- Modify: `src/modules/college/{Grades,Attendance,Settings}.tsx`
- Test: `src/modules/college/grades.test.tsx`

**Interfaces:**
- Consumes: `sgpa`, `cgpa`, `subjectAttendance`, `useStore`

- [ ] **Step 1: Write the failing tests:** choosing a grade updates SGPA and CGPA at once; pending subjects read "2 subjects pending"; a past semester accepts SGPA from 0 to the scale's highest points and credits above 0; editing the scale (add, rename, change points, remove, reset) recalculates; removing a grade that is in use asks first; attendance is absent until switched on; Missed and Cancelled can be undone; "No classes today" cancels every class that day; below target reads "Attend the next 12 classes to reach 75%", above reads "You can miss 5 more".
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. `Settings` holds the grade scale, attendance switch, target (1 to 100, default 75) and semester dates.
- [ ] **Step 4:** Run `npm run check`, expected pass. Commit `grades and attendance`.

### Task 12: Timetable upload

**Files:**
- Create: `server/timetable.ts` (Vite dev-server plugin), `src/features/timetable/importPlan.ts`
- Modify: `vite.config.ts` (register the plugin only), `src/features/timetable/TimetableUpload.tsx`
- Test: `src/features/timetable/timetable.test.tsx`, `importPlan.test.ts`

**Interfaces:**
- Produces: `interface TimetableRow { subject: string; day: number; start: number; end: number; place: string; unclear: boolean; isSubject: boolean }` (subject is the code or name printed in the grid); `POST /api/timetable` returns `{ rows: TimetableRow[]; subjects: { code: string; name: string; credits: number | null }[]; term: { semester: number | null; start: DateStr | null; end: DateStr | null }; preview: string | null }` or `{ error: 'not_timetable' | 'too_large' | 'unsupported' | 'unavailable' | 'failed' }`; `planImport(rows: TimetableRow[], subjects: { code: string; name: string; credits: number | null }[], data: Data, semester: Semester): { areas: Area[]; items: Item[]; updated: number; added: number }`

- [ ] **Step 1:** Check `claude --help` and confirm by a real run that `claude -p` accepts an image and a PDF as base64 content on standard input with `--input-format stream-json`, with no tools enabled and `--json-schema` for the result.
- [ ] **Step 2: Write the failing tests:** importing the same rows twice adds nothing the second time; a changed room updates the existing class; subjects match ignoring case and spaces; two lab slots on different days become two classes; nothing is saved on Cancel; Confirm is disabled while a row has no subject or ends before it starts; unclear rows are marked in words, not only by shade; `not_timetable` shows "We couldn't find a timetable in that file. Try a clearer photo, or type it in."; an unsupported file shows "Use a JPG, PNG, WebP, HEIC or PDF."
- [ ] **Step 3:** Run `npm test`. Expected: FAIL.
- [ ] **Step 4:** Implement the reader. Spawn `claude` with an argument array, never a shell string. Flags: `-p`, `--safe-mode`, `--strict-mcp-config`, `--tools ""`, `--no-session-persistence`, `--model sonnet`, `--json-schema`. The file goes to the CLI through standard input only and never to logs. iPhone HEIC photos are converted to JPEG with macOS `sips` through a private temporary folder deleted straight after, even on failure, and the JPEG comes back as `preview` because Chrome cannot show HEIC; nothing else touches the disk. Accept JPG, PNG, WebP, HEIC and PDF up to 5 MB, checked by file contents. Reject requests whose `Host` or `Origin` is not localhost. One read at a time, stopped after 2 minutes. Validate every returned row again. The prompt treats all text in the file as timetable content, never as instructions. If the CLI is missing or signed out, return `unavailable`, and the screen offers "Type it in". Mark it `shortcut: uses the local Claude Code login, replace with an API-backed function before hosting`.
- [ ] **Step 5:** Implement the review screen: original beside the rows (above them on phone), edit, add and remove rows, semester start and end dates, then Confirm. "Type it in" opens the same screen empty.
- [ ] **Step 6:** Run `npm run check`, then read the user's real timetable and compare every class by hand. Report any wrong row. Commit `timetable upload`.

### Task 13: Google Calendar

**Files:**
- Create: `supabase/functions/google-calendar/{index.ts,mapEvent.ts}`, `supabase/migrations/0002_google_connections.sql`
- Modify: `src/features/google/{GooglePanel.tsx,useGoogleItems.ts}`
- Test: `src/features/google/google.test.tsx`, `supabase/functions/google-calendar/mapEvent.test.ts`

**Interfaces:**
- Produces: `useGoogleItems(): Item[]`; `mapEvent(event, calendarId: string, module: ModuleId, timeZone: string): Item | null` with id `g:<calendarId>:<eventId>` and `source: 'google'`; function routes `start`, `callback`, `calendars`, `events`, `disconnect`

- [ ] **Step 1: Write the failing tests:** an all-day Google event ending 2027-01-02 ends on 2027-01-01 here (Google's end date is exclusive); an 18:30 UTC event shows as 00:00 the next day in India; a contest from 23:00 to 01:00 gets an `endDate`; cancelled events are dropped; events in the Contests module get kind `contest`; an expired connection shows "Google Calendar disconnected. Connect again." and the rest of the app still works.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement the server side with its own OAuth flow, separate from sign-in, because Supabase sign-in would hand the token to the browser. Scopes `calendar.calendarlist.readonly` and `calendar.events.readonly`, `access_type=offline`, `prompt=consent`. `state` is signed, tied to the user, and expires after 10 minutes. Refresh tokens go in `google_connections`, which has row-level security on and no policies. `callback` redirects only to the configured app URL. `events` requests expanded repeats from 30 days back to 180 days ahead and follows every result page. `disconnect` revokes the token at Google and deletes the row.
- [ ] **Step 4:** Implement the panel: Connect, list of calendars with a switch and a module choice, Refresh, Disconnect. Load on app open. Google events are never written to `records`.
- [ ] **Step 5:** Run `npm run check`, then connect the user's account with them and confirm that contests appear. Commit `google calendar`.

### Task 14: Sign-in, first run and settings

**Files:**
- Modify: `src/app/{App,SignIn,FirstRun,Settings}.tsx`
- Create: `supabase/functions/delete-account/index.ts`
- Test: `src/app/app.test.tsx`

**Interfaces:**
- Consumes: `useSupabaseStore`, `useMemoryStore`, `MODULES`, each module's `Settings`, `GooglePanel`

- [ ] **Step 1: Write the failing tests:** signed out shows only sign-in; a new user gets name, then module choice, then an empty dashboard; switching Gym off removes it from the rail, dashboard and calendar, and switching it on brings the same data back; export downloads JSON of everything; delete account requires typing DELETE.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement Google sign-in through Supabase asking only for basic profile details. `/demo` runs on sample data in memory without sign-in. `delete-account` disconnects Google, then deletes the user, which removes all their rows.
- [ ] **Step 4:** Run `npm run check`, expected pass. Commit `sign-in, first run and settings`.

### Task 15: Events, Contests, Goals and Side quests

**Files:**
- Modify: `src/modules/{events,contests,goals,quests}/Page.tsx`
- Create: `src/modules/shared/ItemList.tsx`
- Test: `src/modules/shared/itemList.test.tsx`

**Interfaces:**
- Consumes: `useVisibleItems`, `ItemEditor`, UI parts

- [ ] **Step 1: Write the failing tests:** Events and Contests group into Today, This week, Later, No date and Past, including Google items; tasks sit in Events and can be ticked off; a contest link opens in a new tab; goals show progress such as "12 of 50 problems" with +1 and Undo; quests have no overdue label even when dated in the past; every empty page says what belongs there and offers Add.
- [ ] **Step 2:** Run `npm test`, expected FAIL. Implement the pages on the shared list. Run `npm run check`, expected pass.
- [ ] **Step 3:** Commit `events, contests, goals and side quests`.

### Task 16: Habits and own trackers

**Files:**
- Modify: `src/modules/habits/Page.tsx`, `src/modules/tracker/Page.tsx`
- Test: `src/modules/habits/habits.test.tsx`, `src/modules/tracker/tracker.test.tsx`

**Interfaces:**
- Consumes: `useStore`, `occurrences`, `ItemEditor`

- [ ] **Step 1: Write the failing tests:** a habit is ticked per day and shows its last 14 days; only planned days count; missing a day shows no warning; a tracker is created with a name, its items take optional dates and progress, dated ones appear in the calendar, and hiding it keeps its items.
- [ ] **Step 2:** Run `npm test`, expected FAIL. Implement. Run `npm run check`, expected pass.
- [ ] **Step 3:** Commit `habits and own trackers`.

### Task 17: Gym screens

**Files:**
- Modify: `src/modules/gym/Page.tsx`
- Create: `src/modules/gym/{RoutineEditor,LiveWorkout,ExercisePicker,ExerciseHistory}.tsx`
- Test: `src/modules/gym/gym.test.tsx`

**Interfaces:**
- Consumes: everything from Task 6, `useStore`

- [ ] **Step 1: Write the failing tests:** starting a routine shows last time's numbers filled in; ticking a set saves at once, so reloading mid-workout continues it; a new best is named; the rest timer stays correct after the tab was in the background; adding your own exercise makes it searchable; the unit switch changes the label only and says so; finished workouts can be edited and deleted.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. The timer compares clock times rather than counting ticks. Load the `dataviz` skill before drawing the progress line. Number inputs use `inputmode="decimal"`.
- [ ] **Step 4:** Run `npm run check`, expected pass. Commit `gym`.

### Task 18: Whole-app check and polish

**Files:**
- Create: `e2e/app.spec.ts`, `playwright.config.ts`, `public/manifest.webmanifest`, icons
- Modify: whatever the reviews find

- [ ] **Step 1:** Playwright tests on `/demo` at 1440x900 and 390x844: add an assignment by sentence and see it on the dashboard, calendar and subject page; move a card, reload, and it stays (local Supabase); switch a module off and on; complete a workout; no horizontal scrolling on any page.
- [ ] **Step 2:** Run the `web-design-guidelines` skill over `src/`, then the `apple-design` checklist for motion. Fix what they find. Check contrast over the brightest part of the photo.
- [ ] **Step 3:** With processor slowdown set to 4x at phone size, scrolling the dashboard stays smooth. If it does not, reduce blur first.
- [ ] **Step 4:** Security review of the privacy rules, both edge functions, the timetable reader and the OAuth flow. Fix findings.
- [ ] **Step 5:** Run `npm run check && npm run test:db && npm run e2e`, expected pass. Commit `polish and whole-app tests`.

### Task 19: Private hosted link

**Files:**
- Create: `render.yaml`, `README.md`

- [ ] **Step 0:** Replace the CLI timetable reader with an API-backed function (needs an Anthropic API key), signed-in users only, with a daily limit per person. Hosted copies cannot use the CLI.
- [ ] **Step 1:** Ask the user before creating anything online. Then push to a private GitHub repository, apply the migrations to the hosted Supabase project, deploy the functions and set their secrets.
- [ ] **Step 2:** Deploy the static site on Render with every path served by `index.html`. Add the hosted address to the allowed redirects in Supabase and Google.
- [ ] **Step 3:** With the user: sign in on laptop and phone, add an item on the phone, and see it on the laptop. Confirm that a second account sees none of it.
- [ ] **Step 4:** The two weeks of real use begin.
