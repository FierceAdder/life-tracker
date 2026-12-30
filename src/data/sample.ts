// Made-up data for development, tests and the demo. Every date is relative to `today`.
import { addDays } from '../lib/dates'
import { DEFAULT_PROFILE, newItem, type Area, type Data, type DateStr, type Item, type ItemLog, type Workout } from './types'

export function sampleData(today: DateStr): Data {
  const day = (offset: number) => addDays(today, offset)
  const semesterStart = day(-30)
  const semesterEnd = day(90)

  const subject = (id: string, name: string, credits: number): Area =>
    ({ id, module: 'college', name, hidden: false, subject: { semester: 2, credits, grade: null } })
  const lecture = (areaId: string, title: string, days: number[], time: number, place: string): Item =>
    newItem({
      module: 'college', kind: 'class', areaId, title, date: semesterStart,
      repeat: { days, until: semesterEnd }, time, endTime: time + 60, place,
    })
  const habit = (title: string, days: number[]): Item =>
    newItem({ module: 'habits', kind: 'habit', title, date: semesterStart, repeat: { days, until: null } })

  const habits = [habit('Read for 20 minutes', [0, 1, 2, 3, 4, 5, 6]), habit('Drink 2 litres of water', [0, 1, 2, 3, 4, 5, 6]), habit('Morning walk', [1, 3, 5])]
  const logs: ItemLog[] = [day(-2), day(-1)].map(date =>
    ({ id: `${habits[0].id}:${date}`, itemId: habits[0].id, date, status: 'done' }))

  const workout = (id: string, offset: number, weight: number): Workout => {
    const startedAt = new Date(`${day(offset)}T18:00:00`).getTime()
    return {
      id, routineId: 'full-body', name: 'Full body', date: day(offset), startedAt, endedAt: startedAt + 60 * 60 * 1000,
      sets: [
        { exerciseId: 'Barbell_Squat', weight: weight + 20, reps: 8, done: true },
        { exerciseId: 'Barbell_Bench_Press_-_Medium_Grip', weight, reps: 8, done: true },
      ],
    }
  }

  return {
    profile: {
      ...structuredClone(DEFAULT_PROFILE),
      name: 'Sam',
      setupDone: true,
      semesters: [
        { number: 1, start: null, end: null, manual: { sgpa: 8.4, credits: 20 } },
        { number: 2, start: semesterStart, end: semesterEnd, manual: null },
      ],
      currentSemester: 2,
    },
    areas: [
      subject('dbms', 'DBMS', 4),
      subject('os', 'Operating Systems', 4),
      subject('cn', 'Computer Networks', 3),
      subject('maths', 'Discrete Maths', 3),
      subject('comms', 'Communication Skills', 2),
      { id: 'reading', module: 'tracker', name: 'Reading list', hidden: false, subject: null },
    ],
    items: [
      lecture('dbms', 'DBMS', [1, 3], 540, 'Room 101'),
      lecture('os', 'Operating Systems', [2, 4], 600, 'Room 204'),
      lecture('cn', 'Computer Networks', [1, 4], 660, 'Lab 3'),
      lecture('maths', 'Discrete Maths', [2, 5], 840, 'Room 112'),
      lecture('comms', 'Communication Skills', [3], 900, 'Seminar hall'),
      newItem({ module: 'college', kind: 'assignment', areaId: 'os', title: 'OS scheduling assignment', date: day(-1), time: 1020 }),
      newItem({ module: 'college', kind: 'assignment', areaId: 'dbms', title: 'DBMS ER diagram', date: day(1), time: 1020 }),
      newItem({ module: 'college', kind: 'assignment', areaId: 'cn', title: 'Networks lab record', date: day(4) }),
      newItem({ module: 'college', kind: 'exam', areaId: 'maths', title: 'Maths mid-semester', date: day(9), time: 600, endTime: 720 }),
      newItem({ module: 'college', kind: 'exam', areaId: 'dbms', title: 'DBMS quiz', date: day(20), time: 540 }),
      newItem({ module: 'college', kind: 'resource', areaId: 'dbms', title: 'DBMS lecture notes', url: 'https://example.com/dbms-notes' }),
      newItem({ module: 'college', kind: 'resource', areaId: 'os', title: 'Operating Systems textbook', url: 'https://example.com/os-book' }),
      newItem({ module: 'events', kind: 'event', title: 'Family function', date: day(3), time: 1140, place: 'Community hall' }),
      newItem({ module: 'contests', kind: 'contest', title: 'Weekly coding round', date: day(2), time: 1200, endTime: 1320, url: 'https://example.com/weekly-round' }),
      newItem({ module: 'contests', kind: 'contest', title: 'Campus hackathon', date: day(11), endDate: day(12), url: 'https://example.com/hackathon' }),
      newItem({ module: 'goals', kind: 'goal', title: 'Solve practice problems', date: day(30), progress: { have: 12, target: 50, unit: 'problems' },
        goal: { aspect: 'Study', from: 0, steps: [], history: [[-12, 0], [-9, 3], [-6, 5], [-3, 9], [-1, 12]].map(([n, have]) => ({ date: day(n), have })) } }),
      newItem({ module: 'goals', kind: 'goal', title: 'Finish an online course', progress: { have: 3, target: 10, unit: 'lessons' },
        goal: { aspect: 'Career', from: 0, history: [], steps: ['Finish the basics', 'Build the project', 'Get the certificate'].map((text, i) => ({ id: `step-${i}`, text, done: i === 0 })) } }),
      newItem({ module: 'goals', kind: 'goal', title: 'Run 5 km faster', date: day(75), progress: { have: 29, target: 25, unit: 'minutes' },
        goal: { aspect: 'Fitness', from: 32, steps: [], history: [[-20, 32], [-13, 31], [-6, 30], [-2, 29]].map(([n, have]) => ({ date: day(n), have })) } }),
      newItem({ module: 'quests', kind: 'quest', title: 'Learn guitar' }),
      newItem({ module: 'quests', kind: 'quest', title: 'Try a pottery class', date: day(-5) }),
      ...habits,
      newItem({ module: 'tracker', kind: 'task', areaId: 'reading', title: 'A novel', progress: { have: 120, target: 300, unit: 'pages' } }),
      newItem({ module: 'tracker', kind: 'task', areaId: 'reading', title: 'Return library book', date: day(5) }),
    ],
    logs,
    routines: [{
      id: 'full-body', name: 'Full body',
      exercises: [{ exerciseId: 'Barbell_Squat', sets: 3 }, { exerciseId: 'Barbell_Bench_Press_-_Medium_Grip', sets: 3 }],
    }],
    workouts: [workout('workout-1', -4, 40), workout('workout-2', -2, 42.5)],
    plans: [{
      id: 'dsa', title: 'Learn data structures in 4 weeks', goal: 'Solve medium problems without help', goalId: null, start: day(-3), ended: false,
      tasks: ([
        ['Arrays and strings: watch the lecture', 'Week 1', -3, -3, [], [-3]],
        ['Solve 5 two pointer problems', 'Week 1', -1, -1, [], []],
        ['Linked lists: reverse, merge, find a cycle', 'Week 1', 0, 0, [], []],
        ['Write notes on time complexity', 'Week 1', -3, 3, [], []],
        ['Revise yesterday for 20 minutes', 'Every day', -3, 24, [0, 1, 2, 3, 4, 5, 6], [-2, -1]],
        ['Stacks and queues', 'Week 1', 1, 1, [], []],
        ['Trees: traversals and depth', 'Week 2', 4, 4, [], []],
        ['Finish one mock test', 'Week 2', 4, 10, [], []],
        ['Pick a small project that uses a graph', 'Later', null, null, [], []],
      ] as [string, string, number | null, number | null, number[], number[]][]).map(([text, part, from, to, weekdays, done], i) => ({
        id: `t${i + 1}`, text, note: '', part, from: from === null ? null : day(from), to: to === null ? null : day(to), weekdays, done: done.map(day),
      })),
    }],
  }
}
