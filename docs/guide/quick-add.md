# Quick add

## The box

Quick add sits at the top of every page on a laptop. On a phone, Add in the bottom bar opens it in a sheet.

As you type, it shows how the line was read: title, day, time, where it goes, and the subject for college. Each part can be changed. A part changed by hand stays that way while you keep typing, until the box is emptied. Enter or Save adds the item, and the toast offers Undo.

- `/` moves to the box on a laptop, unless you are typing in a field or a sheet is open. Escape hides the reading and keeps the text.
- An empty title is not saved, nor is a half-typed day or time.
- When subjects in two semesters share a name, the current semester's one is picked.
- Only switched-on modules are offered, never gym or habits. If the line points at a module that is off, it goes to Events, else Side quests, else the first one on.
- Changing the module changes the kind: college assignment, contests contest, goals goal, quests side quest, events event (task without a date). The module the line pointed at keeps the kind that was read, so an exam stays an exam.
- Setting a time on an item with no day sets today. Clearing the day clears the time.
- If saving fails the text stays. Trying again replaces the same item, so it is never added twice.
- In the sheet, saving closes it so that Undo can be pressed. Closing it without saving keeps the text.
- The calendar opens it with a day and time already set. Those win over words in the line, and are dropped when the sheet closes.

## Reading the line

One typed line becomes an item: a title, a date, a time, a kind and a module. It follows fixed rules. No AI is used and nothing is saved by this step.

## Examples

Today is Wednesday 30 December 2026, 10:00, and there are subjects called DBMS and OS.

| Typed | Title | Date | Time | Kind, module | Subject |
|---|---|---|---|---|---|
| DBMS assignment Friday 5pm | DBMS assignment | 1 Jan 2027 | 17:00 | assignment, college | DBMS |
| OS exam 5/1 | OS exam | 5 Jan 2027 | | exam, college | OS |
| Codeforces round tomorrow 8pm | Codeforces round | 31 Dec | 20:00 | contest, contests | |
| Cousin's wedding 14 Feb | Cousin's wedding | 14 Feb 2027 | | event, events | |
| learn guitar someday | learn guitar | | | quest, quests | |
| buy charger | buy charger | | | task, events | |
| DBMS assignment 2 Friday | DBMS assignment 2 | 1 Jan 2027 | | assignment, college | DBMS |
| Lab 3 report | Lab 3 report | | | task, events | |
| Lab 3 report Friday | Lab 3 report | 1 Jan 2027 | | assignment, college | |
| Chapter 5 notes | Chapter 5 notes | | | task, events | |
| midsem on 12 Jan | midsem | 12 Jan 2027 | | exam, college | |
| submit fee form by 5/1 | submit fee form | 5 Jan 2027 | | assignment, college | |
| report due on Friday | report | 1 Jan 2027 | | event, events | |
| call mom at 9pm | call mom | 30 Dec | 21:00 | event, events | |
| call mom at 9am | call mom | 31 Dec | 09:00 | event, events | |
| yoga Wednesday | yoga | 30 Dec | | event, events | |
| standup Wednesday 11am | standup | 30 Dec | 11:00 | event, events | |
| standup Wednesday 9am | standup | 6 Jan 2027 | 09:00 | event, events | |
| 9pm call Friday | call | 1 Jan 2027 | 21:00 | event, events | |
| exam day after tomorrow | exam | 1 Jan 2027 | | exam, college | |
| finish essay in 2 days | finish essay | 1 Jan 2027 | | event, events | |
| study 2 hours | study 2 hours | | | task, events | |
| march with the band | march with the band | | | task, events | |
| I sat the test | I sat the test | | | exam, college | |
| read now | read now | | | task, events | |
| gym at 6 | gym | 31 Dec | 06:00 | event, events | |
| Friday | (empty) | 1 Jan 2027 | | event, events | |
| photos of the contest | photos of the contest | | | contest, contests | |

## Rules

Dates and times:

- Numbers are day then month: `5/1` is 5 January.
- A date without a year, or a weekday, means the next one coming. Today's weekday means today, unless a time was given and it has passed, then next week.
- A time without a date means today, or tomorrow if it has passed.
- A bare hour is read on the 24-hour clock: `at 6` is 06:00. Write `6pm` for the evening.
- `next Friday` skips the coming Friday and means the one after.
- A range such as `6 to 7pm` gives a start and an end time. It needs am/pm, a colon or `at`: `chapter 2 to 4` stays in the title.
- `last Monday` and `24/7` are not read as dates (`on 24/7` is).
- A date after `due` or `by` wins over an earlier one.
- A range ending on another day (`3-5 Jan`, `11pm-1am`) has no end date to go in, so those words stay in the title. The start date and time are still filled.
- Not read as dates: `now`, a length of time (`2 hours`, but `in 2 days` is a date), a month with no day, `morning` or `night` alone, and `sat`, `sun` or `wed` alone.
- Apart from that, only the first date and the first time are used. Any others stay in the title.

Kind and module. The first match in this list decides the kind:

1. assignment, homework, submit: assignment
2. exam, quiz, midsem, endsem, test: exam
3. contest, codeforces, leetcode, codechef, atcoder, hackathon: contest
4. someday: quest
5. a subject name, or `lab` together with a date: assignment
6. otherwise an event if there is a date, or a task if not

- Words match whole and ignoring case, plurals included, so `contest` is not `test`.
- A subject name always puts the item in college, under that subject. The longest matching name wins, and hidden subjects are ignored.
- A subject named IT, IS, AS, AM, OR, US or ME matches only when typed in capitals.

Title: the words used for the date, and `someday`, are removed, with any `on`, `at`, `by`, `due`, `from`, `before`, `till` or `until` left hanging beside them. Your capital letters are kept. The title can be empty (empty input, or only a date), so whatever saves the item has to handle that.

## Files and tests

- `src/features/quickadd/`: the box (`QuickAdd.tsx`, `quickadd.css`). Run `npx vitest run src/features/quickadd`
- `src/lib/quickAdd.ts`: `parseQuickAdd(text, now, subjects)`
- `src/lib/quickAdd.test.ts`: `npx vitest run src/lib/quickAdd.test.ts`

Date reading is done by chrono-node (`en.GB`), with corrections for the cases above.
