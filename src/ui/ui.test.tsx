import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import Shell from '../app/Shell'
import { useMemoryStore } from '../data/memoryStore'
import { sampleData } from '../data/sample'
import { StoreProvider } from '../data/StoreContext'
import type { Data } from '../data/types'
import { Button, Field, Row, Sheet, ToastProvider, useToast } from '.'

function SheetDemo() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)}>Edit</Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Edit item"><Field label="Title" /></Sheet>
    </>
  )
}

it('Sheet takes focus, closes on Escape and gives focus back to its trigger', async () => {
  const user = userEvent.setup()
  render(<SheetDemo />)
  const trigger = screen.getByRole('button', { name: 'Edit' })
  await user.click(trigger)
  const dialog = screen.getByRole('dialog', { name: 'Edit item' })
  expect(dialog).toContainElement(document.activeElement as HTMLElement)
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(trigger).toHaveFocus()
})

it('Sheet closes from its close button and from a click on the backdrop, not from a click inside', async () => {
  const user = userEvent.setup()
  render(<SheetDemo />)
  await user.click(screen.getByRole('button', { name: 'Edit' }))
  await user.click(screen.getByText('Edit item'))
  await user.click(screen.getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Edit' }))
  await user.click(screen.getByRole('dialog'))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('Row with onToggle is a labelled checkbox, and the title opens it separately', async () => {
  const user = userEvent.setup()
  const onToggle = vi.fn()
  const onOpen = vi.fn()
  render(<Row title="OS assignment" meta="Due today" done={false} onToggle={onToggle} onOpen={onOpen} />)
  await user.click(screen.getByRole('checkbox', { name: 'OS assignment' }))
  expect(onToggle).toHaveBeenCalledTimes(1)
  expect(onOpen).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: /OS assignment/ }))
  expect(onOpen).toHaveBeenCalledTimes(1)
  expect(onToggle).toHaveBeenCalledTimes(1)
})

it('Row without onToggle has no checkbox but still says it is done', () => {
  render(<Row title="Lab record" done />)
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  expect(screen.getByText('Done:')).toBeInTheDocument()
})

it('Field links its error to the input', () => {
  render(<Field label="Credits" error="Enter a number" />)
  const input = screen.getByLabelText('Credits')
  expect(input).toHaveAccessibleDescription('Enter a number')
  expect(input).toHaveAttribute('aria-describedby')
  expect(input).toBeInvalid()
})

it('Field without an error is not marked invalid', () => {
  render(<Field label="Credits" />)
  expect(screen.getByLabelText('Credits')).not.toHaveAttribute('aria-invalid')
  expect(screen.getByLabelText('Credits')).not.toHaveAttribute('aria-describedby')
})

it('a toast offers undo once and then leaves; a plain toast leaves by itself', () => {
  vi.useFakeTimers()
  const undo = vi.fn()
  function Demo() {
    const toast = useToast()
    return <><button onClick={() => toast('Deleted', undo)}>delete</button><button onClick={() => toast('Saved')}>save</button></>
  }
  render(<ToastProvider><Demo /></ToastProvider>)
  fireEvent.click(screen.getByText('delete'))
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(undo).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument() // while it fades out
  act(() => vi.advanceTimersByTime(200))
  expect(screen.queryByText('Deleted')).not.toBeInTheDocument()
  fireEvent.click(screen.getByText('save'))
  expect(within(screen.getByRole('status')).getByText('Saved')).toBeInTheDocument()
  act(() => vi.advanceTimersByTime(10_000))
  expect(screen.queryByText('Saved')).not.toBeInTheDocument()
  vi.useRealTimers()
})

function ShellHarness({ data }: { data: Data }) {
  const store = useMemoryStore(data)
  return (
    <StoreProvider store={store}>
      <MemoryRouter><Shell /></MemoryRouter>
    </StoreProvider>
  )
}

function shellData() {
  const data = sampleData('2026-12-30')
  data.profile.modules = ['gym']
  data.areas = [
    { id: 't1', module: 'tracker', name: 'Reading', hidden: false, subject: null },
    { id: 't2', module: 'tracker', name: 'Secret', hidden: true, subject: null },
  ]
  return data
}

const linkNames = (el: HTMLElement) => within(el).getAllByRole('link').map(a => a.textContent)

it('the rail lists only switched-on modules and visible trackers', () => {
  render(<ShellHarness data={shellData()} />)
  expect(linkNames(screen.getByRole('navigation', { name: 'Main' }))).toEqual(['Dashboard', 'Calendar', 'Gym', 'Reading', 'Settings'])
})

it('Add on the phone bar announces quickadd:open', async () => {
  const user = userEvent.setup()
  const heard = vi.fn()
  window.addEventListener('quickadd:open', heard)
  render(<ShellHarness data={shellData()} />)
  await user.click(screen.getByRole('button', { name: 'Add' }))
  expect(heard).toHaveBeenCalledTimes(1)
  window.removeEventListener('quickadd:open', heard)
})

it('More lists the rest and closes when one is chosen', async () => {
  const user = userEvent.setup()
  render(<ShellHarness data={shellData()} />)
  await user.click(screen.getByRole('button', { name: 'More' }))
  const sheet = screen.getByRole('dialog', { name: 'More' })
  expect(linkNames(sheet)).toEqual(['Gym', 'Reading', 'Settings'])
  await user.click(within(sheet).getByRole('link', { name: 'Gym' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
