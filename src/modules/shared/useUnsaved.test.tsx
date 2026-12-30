import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Sheet } from '../../ui'
import { useUnsaved } from './useUnsaved'

afterEach(() => vi.restoreAllMocks())

function Page({ unsaved, go }: { unsaved: boolean; go: () => void }) {
  useUnsaved(unsaved)
  return <a href="/x" onClick={e => { e.preventDefault(); go() }}>Away</a>
}

it('asks before a link leaves something unsaved', () => {
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
  const go = vi.fn()
  const { rerender } = render(<Page unsaved go={go} />)
  fireEvent.click(screen.getByText('Away'))
  expect(go).not.toHaveBeenCalled()
  ask.mockReturnValue(true)
  fireEvent.click(screen.getByText('Away'))
  expect(go).toHaveBeenCalledTimes(1)
  rerender(<Page unsaved={false} go={go} />)
  fireEvent.click(screen.getByText('Away'))
  expect(ask).toHaveBeenCalledTimes(2)
  expect(go).toHaveBeenCalledTimes(2)
})

it('a sheet that asks does so only once something was typed', () => {
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
  const close = vi.fn()
  render(<Sheet open ask title="Edit" onClose={close}><input aria-label="Name" /></Sheet>)
  fireEvent.click(screen.getByLabelText('Close'))
  expect(close).toHaveBeenCalledTimes(1)
  expect(ask).not.toHaveBeenCalled()
  fireEvent.input(screen.getByLabelText('Name'), { target: { value: 'a' } })
  fireEvent.click(screen.getByLabelText('Close'))
  expect(close).toHaveBeenCalledTimes(1)
})
