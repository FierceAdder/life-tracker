import { act, fireEvent, render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { useMemoryStore } from '../../data/memoryStore'
import { sampleData } from '../../data/sample'
import { StoreProvider } from '../../data/StoreContext'
import { DEFAULT_PROFILE, newItem, type Data, type Item, type Store } from '../../data/types'
import { ToastProvider } from '../../ui'
import ItemEditor, { cleanUrl } from './ItemEditor'
import CollegePage from './Page'
import SubjectPage from './SubjectPage'

const TODAY = '2026-12-30' // a Wednesday

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

let store: Store

const empty = (): Data => ({ profile: structuredClone(DEFAULT_PROFILE), items: [], areas: [], logs: [], routines: [], workouts: [], plans: [] })

type Wrap = (real: Store) => Store
function App({ data, path, editing, wrap }: { data: Data; path: string; editing?: Item; wrap?: Wrap }) {
  const real = useMemoryStore(data)
  const memory = wrap ? wrap(real) : real
  store = memory
  const [item, setItem] = useState(editing)
  return (
    <StoreProvider store={memory}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/m/college" element={<CollegePage />} />
            <Route path="/subject/:id" element={<SubjectPage />} />
          </Routes>
          {item && <ItemEditor item={item} onClose={() => setItem(undefined)} />}
        </MemoryRouter>
      </ToastProvider>
    </StoreProvider>
  )
}

function show(path = '/m/college', data = sampleData(TODAY), editing?: Item, wrap?: Wrap) {
  render(<App data={data} path={path} editing={editing} wrap={wrap} />)
  return userEvent.setup()
}

const panel = (name: string) => within(screen.getByRole('region', { name }))
const button = (name: string | RegExp) => screen.getByRole('button', { name })

describe('college page', () => {
  it('lists what is due soonest first, overdue at the top', () => {
    show()
    const titles = panel('What is due').getAllByRole('listitem').map(li => li.querySelector('.row-title')!.textContent)
    expect(titles).toEqual(['OS scheduling assignment', 'DBMS ER diagram', 'Networks lab record', 'Maths mid-semester', 'DBMS quiz'])
    expect(panel('What is due').getByText(/Overdue/)).toBeInTheDocument()
  })

  it('gives a new user two ways to begin and lists an added subject', async () => {
    const user = show('/m/college', empty())
    expect(screen.getByRole('heading', { name: 'Upload your timetable' })).toBeInTheDocument()
    await user.click(button('Add a subject'))
    await user.type(screen.getByLabelText('Name'), 'Compilers')
    await user.clear(screen.getByLabelText('Semester'))
    await user.type(screen.getByLabelText('Semester'), '1')
    await user.type(screen.getByLabelText('Credits'), '3')
    await user.dblClick(button('Save'))
    expect(panel('Subjects').getByRole('link', { name: /Compilers/ })).toHaveTextContent('3 credits')
    expect(store.data.areas).toHaveLength(1)
  })

  it('folds other semesters away', () => {
    const data = sampleData(TODAY)
    data.areas.push({ id: 'old', module: 'college', name: 'Physics', hidden: false, subject: { semester: 1, credits: 4, grade: 'A' } })
    show('/m/college', data)
    expect(screen.getByText('Physics').closest('details')).not.toHaveAttribute('open')
  })

  it('cancels one class on one date only, with a way back', async () => {
    const user = show()
    expect(panel("This week's classes").queryByRole('button', { name: /^Cancel/ })).not.toBeInTheDocument()
    await user.click(button(/DBMS.*Today/))
    await user.click(button('Cancel this class'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(store.data.logs.filter(l => l.status === 'cancelled').map(l => l.date)).toEqual([TODAY])
    expect(button(/DBMS.*Today/)).toHaveTextContent('Cancelled')
    expect(button(/DBMS.*Monday/)).not.toHaveTextContent('Cancelled')
    await user.click(button(/DBMS.*Today/))
    await user.click(button('Restore this class'))
    expect(store.data.logs.some(l => l.status === 'cancelled')).toBe(false)
  })

  it('undoes a cancelled class', async () => {
    const user = show()
    await user.click(button(/DBMS.*Today/))
    await user.click(button('Cancel this class'))
    await user.click(button('Undo'))
    expect(store.data.logs.some(l => l.status === 'cancelled')).toBe(false)
  })

  it('edits every week of a class from its sheet, and gives focus back after', async () => {
    const user = show()
    const row = button(/DBMS.*Today/)
    await user.click(row)
    await user.click(button('Edit all classes'))
    expect(screen.getByRole('dialog', { name: 'Edit class' })).toBeInTheDocument()
    await user.click(button('Close'))
    expect(row).toHaveFocus()
  })

  it('ticks an assignment done with Undo', async () => {
    const user = show()
    await user.click(screen.getByRole('checkbox', { name: 'DBMS ER diagram' }))
    // Struck through where it is first, then gone.
    expect(screen.getByRole('checkbox', { name: 'DBMS ER diagram' })).toBeChecked()
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'DBMS ER diagram' })).not.toBeInTheDocument())
    await user.click(button('Undo'))
    expect(screen.getByRole('checkbox', { name: 'DBMS ER diagram' })).not.toBeChecked()
  })
})

describe('short codes', () => {
  const LONG = 'Foundations of Artificial Intelligence and Computational Agents'

  it('saves a trimmed code of up to 12 characters', async () => {
    const user = show('/subject/dbms')
    await user.click(button('Edit subject'))
    const input = screen.getByLabelText('Short name or code')
    expect(input).toHaveAttribute('maxlength', '12')
    await user.type(input, ' CS301 ')
    await user.click(button('Save'))
    expect(store.data.areas.find(a => a.id === 'dbms')!.subject!.code).toBe('CS301')
    expect(screen.getByRole('heading', { level: 1, name: 'DBMS' })).toBeInTheDocument()
  })

  it('renames weekly classes along with their subject', async () => {
    const user = show('/subject/dbms')
    await user.click(button('Edit subject'))
    await user.clear(screen.getByLabelText('Name'))
    await user.type(screen.getByLabelText('Name'), 'Databases')
    await user.click(button('Save'))
    expect(store.data.items.filter(i => i.areaId === 'dbms' && i.kind === 'class').map(i => i.title)).toEqual(['Databases'])
  })

  it('shows the code in tight lists, keeping the full name for screen readers', () => {
    const data = sampleData(TODAY)
    const dbms = data.areas.find(a => a.id === 'dbms')!
    dbms.name = LONG
    dbms.subject!.code = 'CI53'
    data.items = data.items.map(i => (i.kind === 'class' && i.areaId === 'dbms' ? { ...i, title: LONG } : i))
    show('/m/college', data)
    for (const region of ["This week's classes", 'What is due']) {
      const short = panel(region).getAllByText('CI53', { exact: false })[0]
      expect(short).toHaveAttribute('aria-hidden', 'true')
      expect(panel(region).getAllByText(LONG, { exact: false })[0]).toHaveClass('sr-only')
    }
    expect(panel('Subjects').getByText(LONG)).not.toHaveClass('sr-only')
  })
})

describe('subject page', () => {
  it('shows next class, exams with days left, assignments and links', () => {
    const data = sampleData(TODAY)
    data.items.push(newItem({ module: 'college', kind: 'exam', areaId: 'dbms', title: 'Viva', date: '2026-12-31' }))
    data.items.push(newItem({ module: 'college', kind: 'exam', areaId: 'dbms', title: 'Final', date: '2027-01-11' }))
    show('/subject/dbms', data)
    expect(screen.getByRole('heading', { level: 1, name: 'DBMS' })).toBeInTheDocument()
    expect(screen.getByText('Semester 2, 4 credits')).toBeInTheDocument()
    expect(panel('Next class').getByText(/Today/)).toBeInTheDocument()
    expect(panel('Exams').getByText(/Tomorrow/)).toBeInTheDocument()
    expect(panel('Exams').getByText(/in 12 days/)).toBeInTheDocument()
    expect(panel('Assignments').getByText('DBMS ER diagram')).toBeInTheDocument()
    const link = panel('Resources').getByRole('link', { name: 'DBMS lecture notes' })
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('keeps a cancelled next class visible so it can be restored', async () => {
    const user = show('/subject/dbms')
    await user.click(panel('Next class').getByRole('button', { name: /Today/ }))
    await user.click(button('Cancel this class'))
    expect(panel('Next class').getByRole('button', { name: /Today.*Cancelled/ })).toBeInTheDocument()
    expect(panel('Next class').getByRole('button', { name: /Monday/ })).toBeInTheDocument()
    await user.click(panel('Next class').getByRole('button', { name: /Today/ }))
    expect(button('Restore this class')).toBeInTheDocument()
  })

  it('says when a subject does not exist', () => {
    show('/subject/nope')
    expect(screen.getByText('This subject does not exist')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to College' })).toHaveAttribute('href', '/m/college')
  })

  it('asks before deleting a subject and names what goes with it', async () => {
    const user = show('/subject/dbms')
    await user.click(button('Delete subject'))
    expect(screen.getByText(/Its 1 class, 1 assignment, 1 exam and 1 resource go too\./)).toBeInTheDocument()
    await user.click(button('Keep it'))
    expect(store.data.areas.some(a => a.id === 'dbms')).toBe(true)
    await user.click(button('Delete subject'))
    await user.click(button('Delete DBMS'))
    expect(store.data.areas.some(a => a.id === 'dbms')).toBe(false)
    expect(store.data.items.some(i => i.areaId === 'dbms')).toBe(false)
  })
})

describe('item editor', () => {
  const make = (kind: Item['kind'], patch: Partial<Item> = {}) => newItem({ module: 'college', kind, title: '', ...patch })

  it('accepts only http and https links', () => {
    expect(cleanUrl(' example.com/a ')).toBe('https://example.com/a')
    expect(cleanUrl('http://example.com')).toBe('http://example.com')
    expect(cleanUrl('localhost:3000/x')).toBe('https://localhost:3000/x')
    expect(cleanUrl('')).toBe('')
    for (const bad of ['javascript:alert(1)', 'mailto:a@b.c', 'ftp://x.y', 'data:text/html,x', 'two words']) expect(cleanUrl(bad)).toBeNull()
  })

  it('refuses a bad link in words', async () => {
    const user = show('/m/college', empty(), make('resource'))
    await user.type(screen.getByLabelText('Title'), 'Notes')
    await user.type(screen.getByLabelText('Link'), 'javascript:alert(1)')
    await user.click(button('Save'))
    expect(screen.getByLabelText('Link')).toHaveAccessibleDescription(/http/)
    expect(store.data.items).toHaveLength(0)
  })

  it('checks title, days, first and last day, and times', async () => {
    const user = show('/m/college', empty(), make('class', { time: 600, endTime: 540, repeat: { days: [], until: '2026-12-01' } }))
    await user.click(button('Save'))
    expect(screen.getByLabelText('Title')).toHaveAccessibleDescription('Add a title')
    expect(screen.getByLabelText('End')).toHaveAccessibleDescription('End time must be after the start time')
    expect(screen.getByLabelText('Last day')).toHaveAccessibleDescription('Last day is before the first day')
    expect(screen.getByRole('group', { name: 'Days' })).toHaveAccessibleDescription('Pick at least one day')
    expect(store.data.items).toHaveLength(0)
  })

  it('needs a date for a time', async () => {
    const user = show('/m/college', empty(), make('assignment', { time: 600 }))
    await user.click(button('Save'))
    expect(screen.getByLabelText('Due date')).toHaveAccessibleDescription('Add a date for this time')
  })

  it('creates a new item once when Save is pressed twice', async () => {
    const user = show('/m/college', empty(), make('assignment'))
    await user.type(screen.getByLabelText('Title'), 'Essay')
    await user.dblClick(button('Save'))
    expect(store.data.items.map(i => i.title)).toEqual(['Essay'])
  })

  it('deletes with an Undo that brings the logs back', async () => {
    const data = sampleData(TODAY)
    const habit = data.items.find(i => i.kind === 'habit')!
    const user = show('/m/college', data, habit)
    await user.click(button('Delete'))
    expect(store.data.logs).toHaveLength(0)
    await user.click(button('Undo'))
    expect(store.data.items.some(i => i.id === habit.id)).toBe(true)
    expect(store.data.logs).toHaveLength(2)
  })

  it('shows a Google item read-only with its link', () => {
    show('/m/college', empty(), make('event', { title: 'Contest', source: 'google', url: 'https://example.com/g', date: TODAY }))
    expect(screen.queryByLabelText('Title')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'https://example.com/g' })).toHaveAttribute('rel', 'noopener noreferrer')
  })
})

describe('subject picker and adding from the College page', () => {
  const picker = () => screen.getByLabelText('Subject') as HTMLSelectElement

  it('adds an assignment with no subject from the College page and opens it from the due list', async () => {
    const user = show()
    await user.click(button('Add assignment'))
    expect(picker()).toHaveValue('')
    await user.type(screen.getByLabelText('Title'), 'Fee form')
    await user.click(button('Save'))
    expect(store.data.items.find(i => i.title === 'Fee form')).toMatchObject({ module: 'college', kind: 'assignment', areaId: null })
    await user.click(panel('What is due').getByRole('button', { name: /Fee form/ }))
    expect(screen.getByRole('dialog', { name: 'Edit assignment' })).toBeInTheDocument()
  })

  it('has an Add exam button on both pages, with the subject filled in on the subject page', async () => {
    const user = show('/subject/dbms')
    await user.click(button('Add exam'))
    expect(picker()).toHaveValue('dbms')
  })

  it('lists current semester subjects first and moves an item with its id and logs', async () => {
    const data = sampleData(TODAY)
    data.areas.unshift({ id: 'old', module: 'college', name: 'Physics', hidden: false, subject: { semester: 1, credits: 4, grade: null } })
    data.areas.push({ id: 'gone', module: 'college', name: 'Hidden one', hidden: true, subject: { semester: 2, credits: 1, grade: null } })
    const item = data.items.find(i => i.title === 'DBMS ER diagram')!
    data.logs.push({ id: `${item.id}:${item.date}`, itemId: item.id, date: item.date!, status: 'done' })
    const logs = data.logs.length
    const user = show('/m/college', data, item)
    expect([...picker().options].map(o => o.text)).toEqual(
      ['No subject', 'DBMS', 'Operating Systems', 'Computer Networks', 'Discrete Maths', 'Communication Skills', 'Physics'])
    await user.selectOptions(picker(), 'os')
    await user.click(button('Save'))
    expect(store.data.items.find(i => i.id === item.id)).toEqual({ ...item, areaId: 'os' })
    expect(store.data.logs).toHaveLength(logs)
  })

  it.each(['class', 'resource'] as const)('needs a subject for a %s', async kind => {
    const user = show('/m/college', sampleData(TODAY), newItem({ module: 'college', kind, title: 'X' }))
    await user.click(button('Save'))
    expect(picker()).toHaveAccessibleDescription('Pick a subject')
  })

  it('has no picker outside college', () => {
    show('/m/college', sampleData(TODAY), newItem({ module: 'events', kind: 'event', title: '' }))
    expect(screen.queryByLabelText('Subject')).not.toBeInTheDocument()
  })
})

describe('review fixes', () => {
  // A new person with no subjects, confirming one typed class.
  async function typeTimetable(wrap?: Wrap) {
    const user = show('/m/college', empty(), undefined, wrap)
    await user.click(button('Type it in'))
    await user.click(button('Add a class on Tuesday'))
    const tuesday = within(screen.getByRole('group', { name: 'Tuesday' }))
    await user.type(tuesday.getByLabelText('Subject'), 'Pretend Physics')
    fireEvent.change(tuesday.getByLabelText('Start'), { target: { value: '09:00' } })
    fireEvent.change(tuesday.getByLabelText('End'), { target: { value: '09:55' } })
    fireEvent.change(screen.getByLabelText('Semester starts'), { target: { value: '2027-01-04' } })
    fireEvent.change(screen.getByLabelText('Semester ends'), { target: { value: '2027-05-07' } })
    await user.click(button('Confirm'))
    return user
  }

  it('says the timetable was saved to a person who had no subjects', async () => {
    await typeTimetable()
    expect(await screen.findByRole('heading', { name: 'Timetable saved' })).toBeInTheDocument()
  })

  it('keeps the draft when a new person\'s classes fail to save, and Confirm finishes without copies', async () => {
    let fail = true
    const user = await typeTimetable(real => ({
      ...real,
      async save(c, row) {
        if (c === 'items' && fail) { fail = false; throw new Error('offline') }
        await real.save(c, row)
      },
    }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Not everything was saved')
    expect(within(screen.getByRole('group', { name: 'Tuesday' })).getByLabelText('Subject')).toHaveValue('Pretend Physics')
    await user.click(button('Confirm'))
    expect(await screen.findByRole('heading', { name: 'Timetable saved' })).toBeInTheDocument()
    expect(store.data.areas).toHaveLength(1)
    expect(store.data.items).toHaveLength(1)
  })

  const assignment = (data: Data) => data.items.find(i => i.title === 'DBMS ER diagram')!
  const halfTyped = (input: HTMLElement) => Object.defineProperty(input, 'validity', { value: { badInput: true } })

  it.each([['Due date', 'Enter the whole date'], ['Time', 'Enter the whole time']])('does not save over a half-typed %s', async (label, message) => {
    const data = sampleData(TODAY)
    const item = assignment(data)
    const user = show('/m/college', data, item)
    const sheet = within(screen.getByRole('dialog'))
    halfTyped(sheet.getByLabelText(label))
    await user.click(sheet.getByRole('button', { name: 'Save' }))
    expect(sheet.getByText(message)).toBeInTheDocument()
    expect(sheet.getByLabelText(label)).toHaveFocus()
    expect(store.data.items.find(i => i.id === item.id)).toEqual(item)
  })

  it('says so when a subject could not be deleted', async () => {
    const user = show('/subject/dbms', sampleData(TODAY), undefined, real => ({
      ...real,
      // like the synced store: gone at once, then back when the server cannot be reached
      async remove(c, id) {
        const before = real.data.areas.find(a => a.id === id)!
        await real.remove(c, id)
        await new Promise(done => setTimeout(done, 20))
        await real.save('areas', before)
        throw new Error('offline')
      },
    }))
    const name = store.data.areas.find(a => a.id === 'dbms')!.name
    await user.click(button('Delete subject'))
    await user.click(button(`Delete ${name}`))
    expect(screen.queryByText('This subject does not exist')).not.toBeInTheDocument()
    expect(await screen.findByText(`Could not delete ${name}. Check your connection.`)).toBeInTheDocument()
  })

  const withTerm = () => {
    const data = sampleData(TODAY)
    data.profile.semesters = [{ number: data.profile.currentSemester, start: '2026-12-01', end: '2027-04-30', manual: null }]
    return data
  }

  it('gives a new weekly class the semester end as its last day, which can be changed', async () => {
    const user = show('/subject/dbms', withTerm())
    await user.click(button('Add class'))
    expect(screen.getByLabelText('Last day')).toHaveValue('2027-04-30')
    await user.click(screen.getByRole('checkbox', { name: 'Monday' }))
    await user.click(button('Save'))
    expect(store.data.items.at(-1)!.repeat).toEqual({ days: [1], until: '2027-04-30' })
  })

  it('points a failed subject form at its first bad field', async () => {
    const user = show('/m/college', empty())
    await user.click(button('Add a subject'))
    await user.type(screen.getByLabelText('Name'), 'Compilers')
    await user.click(button('Save'))
    expect(screen.getByLabelText('Credits')).toHaveFocus()
  })

  it('points a failed item form at its first bad field', async () => {
    const user = show('/subject/dbms')
    await user.click(button('Add class'))
    await user.click(button('Save'))
    expect(screen.getByRole('checkbox', { name: 'Monday' })).toHaveFocus()
    expect(screen.getByRole('checkbox', { name: 'Monday' })).toHaveAttribute('aria-invalid', 'true')
  })

  it('undoing Done changes only done, and never revives a deleted item', async () => {
    const user = show()
    const item = () => store.data.items.find(i => i.title === 'DBMS ER diagram')
    await user.click(screen.getByRole('checkbox', { name: /DBMS ER diagram/ }))
    const { id } = item()!
    await act(() => store.save('items', { ...item()!, note: 'changed since' }))
    await user.click(button('Undo'))
    expect(item()).toMatchObject({ done: false, note: 'changed since' })

    await user.click(screen.getByRole('checkbox', { name: /DBMS ER diagram/ }))
    await act(() => store.remove('items', id))
    await user.click(button('Undo'))
    expect(item()).toBeUndefined()
  })

  it('does not bring an item back under a deleted subject', async () => {
    const data = sampleData(TODAY)
    const item = assignment(data)
    const user = show('/m/college', data, item)
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))
    await act(() => store.remove('areas', item.areaId!))
    await user.click(button('Undo'))
    expect(store.data.items.find(i => i.id === item.id)).toBeUndefined()
    expect(screen.getByText('Its subject was deleted, so it cannot come back.')).toBeInTheDocument()
  })
})
