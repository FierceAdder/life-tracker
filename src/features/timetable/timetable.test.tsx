// An invented timetable and a fake fetch: nothing here reaches the CLI.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useMemoryStore } from '../../data/memoryStore'
import { StoreProvider } from '../../data/StoreContext'
import { DEFAULT_PROFILE, type Data, type Store } from '../../data/types'
import TimetableUpload from './TimetableUpload'
import type { TimetableResult } from './importPlan'

const result: TimetableResult = {
  rows: [
    { subject: 'XY11', day: 1, start: 540, end: 595, place: 'AB-12', unclear: false, isSubject: true },
    { subject: 'XY11', day: 3, start: 825, end: 880, place: '', unclear: true, isSubject: true },
    { subject: 'Club meeting', day: 5, start: 825, end: 990, place: '', unclear: false, isSubject: false },
  ],
  subjects: [{ code: 'XY11', name: 'Imaginary Algebra', credits: 3 }],
  term: { semester: 3, start: '2027-01-04', end: '2027-05-07' },
  preview: null,
}

let store: Store
let failNext: string | null
function Harness() {
  const real = useMemoryStore({ profile: DEFAULT_PROFILE, items: [], areas: [], logs: [], routines: [], workouts: [], plans: [] } as Data)
  store = {
    ...real,
    save: async (c, row) => {
      if (failNext === c) { failNext = null; throw new Error('offline') }
      await real.save(c, row)
    },
  }
  return <StoreProvider store={store}><TimetableUpload /></StoreProvider>
}

const reply = (value: object) => vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(value)))
const photo = () => new File(['x'], 'week.png', { type: 'image/png' })
const choose = (file = photo()) => fireEvent.change(screen.getByLabelText('Photo or PDF of your timetable'), { target: { files: [file] } })
const confirm = () => screen.getByRole('button', { name: 'Confirm' })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 30, 10))
  failNext = null
  URL.createObjectURL = vi.fn(() => 'blob:x')
  URL.revokeObjectURL = vi.fn()
  vi.stubGlobal('fetch', reply(result))
  render(<Harness />)
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

const open = async () => { choose(); await screen.findByRole('button', { name: 'Confirm' }) }

test('shows what was read: rows by day, subjects, dates, unclear in words', async () => {
  await open()
  const monday = screen.getByRole('group', { name: 'Monday' })
  expect(within(monday).getByLabelText('Subject')).toHaveValue('XY11')
  expect(within(monday).getByLabelText('Start')).toHaveValue('09:00')
  expect(within(screen.getByRole('group', { name: 'Wednesday' })).getByText(/Hard to read/)).toBeInTheDocument()
  expect(within(screen.getByRole('group', { name: 'Friday' })).getByRole('checkbox')).not.toBeChecked()
  expect(screen.getByLabelText('Semester starts')).toHaveValue('2027-01-04')
  expect(screen.getByLabelText('Full name')).toHaveValue('Imaginary Algebra')
  expect(screen.getByAltText('Your timetable')).toHaveAttribute('src', 'blob:x')
})

test('Confirm saves the dates, the subjects and the classes, and says what happened', async () => {
  await open()
  await userEvent.click(confirm())
  expect(await screen.findByText('Added 2 classes in 1 subject')).toBeInTheDocument()
  expect(store.data.profile.semesters).toEqual([{ number: 3, start: '2027-01-04', end: '2027-05-07', manual: null }])
  expect(store.data.profile.currentSemester).toBe(3)
  expect(store.data.areas).toHaveLength(1)
  expect(store.data.items.map(i => i.kind)).toEqual(['class', 'class'])
})

test('a ticked non-subject block is added as a weekly event', async () => {
  await open()
  await userEvent.click(within(screen.getByRole('group', { name: 'Friday' })).getByRole('checkbox'))
  await userEvent.click(confirm())
  expect(await screen.findByText('Added 2 classes in 1 subject and 1 weekly event')).toBeInTheDocument()
})

test('nothing is saved on Cancel', async () => {
  await open()
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(store.data.items).toEqual([])
  expect(store.data.areas).toEqual([])
  expect(screen.getByRole('button', { name: 'Type it in' })).toBeInTheDocument()
})

test('Confirm is disabled while a ticked row has no subject or ends before it starts', async () => {
  await open()
  const monday = within(screen.getByRole('group', { name: 'Monday' }))
  await userEvent.clear(monday.getByLabelText('Subject'))
  expect(confirm()).toBeDisabled()
  await userEvent.type(monday.getByLabelText('Subject'), 'XY11')
  expect(confirm()).toBeEnabled()
  fireEvent.change(monday.getByLabelText('End'), { target: { value: '08:00' } })
  expect(confirm()).toBeDisabled()
  await userEvent.click(monday.getByRole('checkbox'))
  expect(confirm()).toBeEnabled()
})

test('a save that fails partway says so, and pressing Confirm again finishes without copies', async () => {
  await open()
  failNext = 'items'
  await userEvent.click(confirm())
  expect(await screen.findByRole('alert')).toHaveTextContent('Not everything was saved')
  await userEvent.click(confirm())
  expect(await screen.findByText('Added 2 classes in 1 subject')).toBeInTheDocument()
  expect(store.data.areas).toHaveLength(1)
  expect(store.data.items).toHaveLength(2)
})

test('a semester that has ended is said plainly', async () => {
  await open()
  fireEvent.change(screen.getByLabelText('Semester starts'), { target: { value: '2026-08-24' } })
  fireEvent.change(screen.getByLabelText('Semester ends'), { target: { value: '2026-12-17' } })
  await userEvent.click(confirm())
  expect(await screen.findByText(/will not show as upcoming/)).toBeInTheDocument()
})

test.each([
  [{ error: 'not_timetable' }, "We couldn't find a timetable in that file. Try a clearer photo, or type it in."],
  [{ error: 'unsupported' }, 'Use a JPG, PNG, WebP, HEIC or PDF.'],
  [{ error: 'too_large' }, 'That file is over 5 MB. Try a smaller photo.'],
])('%o', async (answer, message) => {
  vi.stubGlobal('fetch', reply(answer))
  choose()
  expect(await screen.findByRole('alert')).toHaveTextContent(message)
  expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument()
})

test('a file over 5 MB is not uploaded at all', async () => {
  choose(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.jpg'))
  expect(await screen.findByRole('alert')).toHaveTextContent('over 5 MB')
  expect(fetch).not.toHaveBeenCalled()
})

test('Cancel while reading stops the request', async () => {
  const hang = vi.fn((_url: string, init?: RequestInit) => new Promise<Response>((_, reject) =>
    init!.signal!.addEventListener('abort', () => reject(new DOMException('', 'AbortError')))))
  vi.stubGlobal('fetch', hang)
  choose()
  expect(screen.getByText(/up to a minute/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(hang.mock.calls[0][1]!.signal!.aborted).toBe(true)
  await waitFor(() => expect(screen.getByLabelText('Photo or PDF of your timetable')).toBeInTheDocument())
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('Type it in opens the same screen, empty', async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Type it in' }))
  expect(confirm()).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Add a class on Tuesday' }))
  const tuesday = within(screen.getByRole('group', { name: 'Tuesday' }))
  await userEvent.type(tuesday.getByLabelText('Subject'), 'Pretend Physics')
  fireEvent.change(tuesday.getByLabelText('Start'), { target: { value: '09:00' } })
  fireEvent.change(tuesday.getByLabelText('End'), { target: { value: '09:55' } })
  fireEvent.change(screen.getByLabelText('Semester starts'), { target: { value: '2027-01-04' } })
  fireEvent.change(screen.getByLabelText('Semester ends'), { target: { value: '2027-05-07' } })
  await userEvent.click(confirm())
  expect(await screen.findByText('Added 1 class in 1 subject')).toBeInTheDocument()
})

test('a phone over Wi-Fi is told reading works on the laptop, and can still type it in', async () => {
  vi.stubGlobal('location', { hostname: '192.168.1.5' })
  await userEvent.click(screen.getByRole('button', { name: 'Type it in' }))
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.getByText('Reading a document works on the laptop for now.')).toBeInTheDocument()
  expect(screen.queryByLabelText('Photo or PDF of your timetable')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Type it in' })).toBeInTheDocument()
})

test('a row problem is tied to the field it is about', async () => {
  await open()
  const monday = within(screen.getByRole('group', { name: 'Monday' }))
  fireEvent.change(monday.getByLabelText('End'), { target: { value: '08:00' } })
  expect(monday.getByLabelText('End')).toHaveAttribute('aria-invalid', 'true')
  expect(monday.getByLabelText('End')).toHaveAccessibleDescription('Ends before it starts.')
  expect(monday.getByLabelText('Start')).not.toHaveAttribute('aria-invalid')
})
