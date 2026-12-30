import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { useMemoryStore } from '../../data/memoryStore'
import { StoreProvider, useStore } from '../../data/StoreContext'
import { DEFAULT_PROFILE, newItem, type Area, type Data, type ItemLog, type Store } from '../../data/types'
import { addDays } from '../../lib/dates'
import { ToastProvider } from '../../ui'
import Attendance, { NoClassesToday } from './Attendance'
import Grades from './Grades'
import Marks from './Marks'
import CollegeSettings from './Settings'

const today = '2026-12-30' // a Wednesday

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${today}T18:00:00`))
})
afterEach(() => vi.useRealTimers())

const subject = (id: string, name: string, credits: number, grade: string | null = null, semester = 2): Area =>
  ({ id, module: 'college', name, hidden: false, subject: { semester, credits, grade } })

function data(patch: Partial<Data> = {}, profile: Partial<Data['profile']> = {}): Data {
  return {
    profile: { ...structuredClone(DEFAULT_PROFILE), currentSemester: 2, ...profile },
    items: [], areas: [], logs: [], routines: [], workouts: [], plans: [], ...patch,
  }
}

// A class every day ending at 10:00, so `held` classes have finished by now; the oldest `missed` were missed.
function classes(held: number, missed: number, profile: Partial<Data['profile']> = {}): Data {
  const start = addDays(today, 1 - held)
  const item = newItem({
    id: 'c', module: 'college', kind: 'class', areaId: 'os', title: 'OS', date: start,
    time: 540, endTime: 600, repeat: { days: [0, 1, 2, 3, 4, 5, 6], until: null },
  })
  const logs: ItemLog[] = Array.from({ length: missed }, (_, i) => {
    const date = addDays(start, i)
    return { id: `c:${date}`, itemId: 'c', date, status: 'missed' }
  })
  return data({ areas: [subject('os', 'Operating Systems', 4)], items: [item], logs },
    { attendance: { on: true, target: 75 }, semesters: [{ number: 2, start, end: null, manual: null }], ...profile })
}

let store: Store
function show(initial: Data, ui: React.ReactNode, wrap?: (real: Store) => Store) {
  function Harness() {
    const real = useMemoryStore(initial)
    store = wrap ? wrap(real) : real
    return <StoreProvider store={store}><ToastProvider><MemoryRouter>{ui}</MemoryRouter></ToastProvider></StoreProvider>
  }
  return render(<Harness />)
}

const click = (name: string | RegExp, within_ = screen as Pick<typeof screen, 'getByRole'>) =>
  act(async () => { fireEvent.click(within_.getByRole('button', { name })) })
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const pick = (name: string, value: string) =>
  act(async () => { fireEvent.change(screen.getByLabelText(`Grade for ${name}`), { target: { value } }) })
const figure = (name: string) => screen.getByRole('group', { name })

describe('grades', () => {
  it('updates SGPA and CGPA as soon as a grade is chosen', async () => {
    show(data({ areas: [subject('a', 'DBMS', 4), subject('b', 'Maths', 3)] },
      { semesters: [{ number: 1, start: null, end: null, manual: { sgpa: 8, credits: 20 } }] }), <Grades />)
    expect(figure('This semester’s SGPA')).toHaveTextContent('Not yet')
    expect(screen.getByText('2 subjects pending')).toBeInTheDocument()
    await pick('DBMS', 'A+')
    expect(figure('This semester’s SGPA')).toHaveTextContent('9.00')
    expect(figure('CGPA')).toHaveTextContent('8.17')
    expect(screen.getByText('1 subject pending')).toBeInTheDocument()
  })

  it('says how it works when nothing is graded, and shows the short code with the full name', () => {
    const area = subject('a', 'Database Systems', 4)
    area.subject!.code = 'CI53'
    show(data({ areas: [area] }), <Grades />)
    expect(screen.getByText(/Pick a grade for each subject/)).toBeInTheDocument()
    expect(screen.getByText('CI53')).toBeInTheDocument()
    expect(screen.getByText('Database Systems')).toBeInTheDocument()
  })

  it('adds a past semester by hand, checking the numbers', async () => {
    show(data(), <Grades />)
    await click('Add a past semester')
    type('Semester number', '1')
    type('SGPA', '10.5')
    type('Credits', '0')
    await click('Add semester')
    expect(screen.getByText('Enter an SGPA from 0 to 10, with up to 2 decimals.')).toBeInTheDocument()
    expect(screen.getByText('Enter credits above 0.')).toBeInTheDocument()
    type('SGPA', '8.45')
    type('Credits', '22')
    await click('Add semester')
    expect(store.data.profile.semesters).toEqual([{ number: 1, start: null, end: null, manual: { sgpa: 8.45, credits: 22 } }])
    expect(screen.getByText('Entered by hand')).toBeInTheDocument()
    expect(figure('CGPA')).toHaveTextContent('8.45')
  })

  it('switches a hand-entered semester back to its subjects, with Undo', async () => {
    const manual = { sgpa: 7, credits: 20 }
    show(data({ areas: [subject('a', 'DBMS', 4, 'O', 1)] }, { semesters: [{ number: 1, start: null, end: null, manual }] }), <Grades />)
    expect(screen.queryByLabelText('Grade for DBMS')).toBeNull()
    await click('Use subjects instead')
    expect(screen.getByLabelText('Grade for DBMS')).toHaveValue('O')
    expect(figure('CGPA')).toHaveTextContent('10.00')
    await click('Undo')
    expect(store.data.profile.semesters[0].manual).toEqual(manual)
  })
})

describe('grade scale', () => {
  const graded = () => data({ areas: [subject('a', 'DBMS', 4, 'A'), subject('b', 'Maths', 4, 'O')] })
  const scale = () => <><CollegeSettings /><Grades /></>

  it('recalculates after points change, and a rename keeps the grades picked', async () => {
    show(graded(), scale())
    type('Name of grade 3', 'E')
    type('Points for grade 3', '6')
    await click('Save grade scale')
    expect(store.data.areas[0].subject!.grade).toBe('E')
    expect(figure('CGPA')).toHaveTextContent('8.00')
  })

  it('adds a grade and refuses empty or repeated names and bad points', async () => {
    show(graded(), scale())
    await click('Add a grade')
    await click('Save grade scale')
    expect(screen.getByRole('alert')).toHaveTextContent('Give every grade a name.')
    type('Name of grade 9', 'a')
    await click('Save grade scale')
    expect(screen.getByRole('alert')).toHaveTextContent('Two grades are called “a”.')
    type('Name of grade 9', 'S')
    type('Points for grade 9', '101')
    await click('Save grade scale')
    expect(screen.getByRole('alert')).toHaveTextContent('Points for S must be from 0 to 100.')
    type('Points for grade 9', '10')
    await click('Save grade scale')
    expect(store.data.profile.gradeScale).toContainEqual({ grade: 'S', points: 10 })
  })

  it('asks before removing a grade in use, and reset brings it back', async () => {
    show(graded(), scale())
    await click('Remove grade A')
    const ask = within(screen.getByRole('dialog'))
    expect(ask.getByText(/1 subject has a grade that would be removed/)).toBeInTheDocument()
    await click('Remove', ask)
    await click('Save grade scale')
    expect(figure('CGPA')).toHaveTextContent('10.00')
    expect(screen.getByText('1 subject pending')).toBeInTheDocument()
    await click('Reset to default')
    await click('Save grade scale')
    expect(figure('CGPA')).toHaveTextContent('9.00')
  })

  it('removes an unused grade without asking', async () => {
    show(graded(), scale())
    await click('Remove grade P')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('settings', () => {
  it('saves semester dates only when the end is after the start', async () => {
    show(data(), <CollegeSettings />)
    type('Semester starts', '2026-08-01')
    type('Semester ends', '2026-08-01')
    await click('Save dates')
    expect(screen.getByText('The end date must be after the start date.')).toBeInTheDocument()
    expect(store.data.profile.semesters).toEqual([])
    type('Semester ends', '2026-12-15')
    await click('Save dates')
    expect(store.data.profile.semesters).toEqual([{ number: 2, start: '2026-08-01', end: '2026-12-15', manual: null }])
  })

  it('changes the current semester and keeps the target from 1 to 100', async () => {
    show(data(), <CollegeSettings />)
    await act(async () => { fireEvent.change(screen.getByLabelText('Current semester'), { target: { value: '3' } }) })
    expect(store.data.profile.currentSemester).toBe(3)
    await act(async () => { fireEvent.click(screen.getByLabelText('Track attendance')) })
    type('Attendance target (%)', '0')
    await click('Save target')
    expect(screen.getByText('Enter a target from 1 to 100.')).toBeInTheDocument()
    type('Attendance target (%)', '80')
    await click('Save target')
    expect(store.data.profile.attendance).toEqual({ on: true, target: 80 })
  })
})

describe('attendance', () => {
  it('is absent until switched on', () => {
    show(classes(4, 0, { attendance: { on: false, target: 75 } }), <><Attendance areaId="os" /><NoClassesToday /></>)
    expect(screen.queryByText(/attended/i)).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it.each([
    [40, 6, '85% attended', 'You can miss 5 more'],
    [20, 8, '60% attended', 'Attend the next 12 classes to reach 75%'],
    [8, 1, '87.5% attended', 'You can miss 1 more'],
    [4, 1, '75% attended', 'Miss the next class and you drop below 75%'],
  ])('%i held, %i missed', (held, missed, percent, sentence) => {
    show(classes(held, missed), <Attendance areaId="os" />)
    expect(screen.getByText(percent)).toBeInTheDocument()
    expect(screen.getByText(sentence)).toBeInTheDocument()
  })

  it('says one class in the singular', () => {
    show(classes(3, 1, { attendance: { on: true, target: 70 } }), <Attendance areaId="os" />)
    expect(screen.getByText('Attend the next class to reach 70%')).toBeInTheDocument()
  })

  it('says when the target can no longer be reached', () => {
    show(classes(4, 1, { attendance: { on: true, target: 100 } }), <Attendance areaId="os" />)
    expect(screen.getByText('You can no longer reach 100%')).toBeInTheDocument()
  })

  it('says so when too few classes are left before the semester ends', () => {
    const d = classes(20, 8)
    d.profile.semesters[0].end = addDays(today, 5)
    show(d, <Attendance areaId="os" />)
    expect(screen.getByText('You can no longer reach 75%')).toBeInTheDocument()
    expect(screen.getByText('12 more in a row are needed, and only 5 classes are left this semester.')).toBeInTheDocument()
  })

  it('lists finished classes newest first, and Missed and Cancelled can be undone', async () => {
    show(classes(4, 0), <Attendance areaId="os" />)
    const rows = screen.getAllByRole('group')
    expect(rows.map(r => r.querySelector('legend')!.textContent)).toEqual(
      ['Today, 09:00', 'Yesterday, 09:00', 'Mon 28 Dec, 09:00', 'Sun 27 Dec, 09:00'])
    for (const mark of ['Missed', 'Cancelled']) {
      await act(async () => { fireEvent.click(within(screen.getAllByRole('group')[0]).getByLabelText(mark)) })
      expect(store.data.logs).toEqual([{ id: `c:${today}`, itemId: 'c', date: today, status: mark.toLowerCase() }])
      await act(async () => { fireEvent.click(within(screen.getAllByRole('group')[0]).getByLabelText('Attended')) })
      expect(store.data.logs).toEqual([])
    }
  })

  it('asks for semester dates when there are none', () => {
    show(classes(4, 0, { semesters: [] }), <Attendance areaId="os" />)
    expect(screen.getByRole('link', { name: 'Set the dates' })).toHaveAttribute('href', '/settings')
  })

  it('cancels every class today, and Undo puts back exactly what was there', async () => {
    const d = classes(4, 0)
    d.items.push({ ...d.items[0], id: 'c2', time: 1200, endTime: 1260 }) // later today
    const before: ItemLog[] = [{ id: `c:${today}`, itemId: 'c', date: today, status: 'missed' }]
    d.logs = before
    show(d, <NoClassesToday />)
    await click('No classes today')
    expect(store.data.logs.map(l => [l.id, l.status])).toEqual([[`c:${today}`, 'cancelled'], [`c2:${today}`, 'cancelled']])
    expect(screen.getByRole('button', { name: 'No classes today' })).toBeDisabled()
    await click('Undo')
    expect(store.data.logs).toEqual(before)
  })
})

describe('review fixes', () => {
  it('shows a failed past semester inside its sheet', async () => {
    show(data(), <Grades />, real => ({ ...real, saveProfile: async () => { throw new Error('offline') } }))
    await click('Add a past semester')
    type('Semester number', '1')
    type('SGPA', '8')
    type('Credits', '20')
    await click('Add semester')
    expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent('Could not save the semester')
  })

  it('moves classes to a new semester end, says so when that fails partway, and finishes on a second try', async () => {
    const weekly = (id: string, until: string) => newItem({
      id, module: 'college', kind: 'class', areaId: 'os', title: 'OS', date: '2026-12-01', time: 540, repeat: { days: [2], until },
    })
    let saves = 0
    show(data(
      { areas: [subject('os', 'Operating Systems', 4)], items: [weekly('a', '2027-04-30'), weekly('b', '2027-04-30'), weekly('early', '2027-02-01')] },
      { semesters: [{ number: 2, start: '2026-12-01', end: '2027-04-30', manual: null }] },
    ), <CollegeSettings />, real => ({
      ...real,
      async save(c, row) {
        if (c === 'items' && ++saves === 2) throw new Error('offline')
        await real.save(c, row)
      },
    }))
    const ends = () => store.data.items.map(i => i.repeat!.until)
    type('Semester ends', '2027-05-14')
    await click('Save dates')
    expect(screen.getByText('Not every class got the new end date. Save again.')).toBeInTheDocument()
    await click('Save dates')
    expect(ends()).toEqual(['2027-05-14', '2027-05-14', '2027-02-01'])
    expect(store.data.profile.semesters[0].end).toBe('2027-05-14')
  })
})

describe('marks', () => {
  const area = () => store.data.areas[0]
  function Page() { return <Marks area={useStore().data.areas[0]} /> }
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
  const settle = () => act(async () => {})

  it('records a mid-sem and one not marked yet, and keeps the grade', async () => {
    show(data({ areas: [subject('os', 'Operating Systems', 4, 'A')] }), <Page />)
    press('Add marks'); press('Mid-sem 1'); type('Marks you got', '24.5'); type('Out of', '30'); press('Save')
    await settle()
    press('Add marks'); press('Internals'); type('Out of', '50'); press('Save')
    await settle()
    expect(area().subject).toMatchObject({ grade: 'A', marks: [{ name: 'Mid-sem 1', got: 24.5, outOf: 30 }, { name: 'Internals', got: null, outOf: 50 }] })
    expect(screen.getByText('81.7%')).toBeInTheDocument() // the unmarked one is not counted as zero
  })

  it('refuses a missing total, and deletes with Undo', async () => {
    const os = subject('os', 'Operating Systems', 4)
    os.subject!.marks = [{ id: 'm', name: 'Quiz', got: 8, outOf: 10 }]
    show(data({ areas: [os] }), <Page />)
    press('Add marks'); type('Name', 'Lab'); press('Save')
    expect(screen.getByLabelText('Out of')).toHaveFocus()
    press('Close')
    press(/^Quiz/); press('Delete')
    await settle()
    expect(area().subject!.marks).toEqual([])
    press('Undo')
    await settle()
    expect(area().subject!.marks).toHaveLength(1)
  })
})
