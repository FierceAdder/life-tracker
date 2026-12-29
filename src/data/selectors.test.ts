import { renderHook } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { sampleData } from './sample'
import { useVisibleItems, visibleItems } from './selectors'
import { StoreProvider } from './StoreContext'
import { newItem, type Store } from './types'

const google = () => [newItem({ module: 'contests', kind: 'contest', title: 'Round 1', source: 'google' })]

it('shows own items and Google items when everything is on', () => {
  const data = sampleData('2026-12-30')
  expect(visibleItems(data, google())).toHaveLength(data.items.length + 1)
})

it('hides items of switched-off modules and hidden trackers, and keeps the data', () => {
  const data = sampleData('2026-12-30'); const before = data.items.length
  expect(data.items.some(i => i.module === 'contests')).toBe(true)
  expect(data.items.some(i => i.module === 'tracker')).toBe(true)
  data.profile.modules = data.profile.modules.filter(m => m !== 'gym' && m !== 'contests')
  data.areas.find(a => a.module === 'tracker')!.hidden = true
  const shown = visibleItems(data, google())
  expect(shown.some(i => i.module === 'contests' || i.module === 'tracker')).toBe(false)
  expect(shown.some(i => i.module === 'college')).toBe(true)
  expect(data.items.length).toBe(before)
})

it('useVisibleItems reads the store and keeps the same array between renders', () => {
  const data = sampleData('2026-12-30')
  const store = { status: 'ready', data } as Store
  const wrapper = ({ children }: { children: ReactNode }) => createElement(StoreProvider, { store, children })
  const { result, rerender } = renderHook(() => useVisibleItems(), { wrapper })
  const first = result.current
  rerender()
  expect(first).toHaveLength(data.items.length)
  expect(result.current).toBe(first)
})
