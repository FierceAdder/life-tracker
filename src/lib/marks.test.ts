import { markTotal } from './marks'

const mark = (got: number | null, outOf: number) => ({ id: `${got}/${outOf}`, name: 'x', got, outOf })

it('adds up what is marked and leaves the rest out', () => {
  expect(markTotal([mark(24, 30), mark(0.1, 10), mark(0.2, 10), mark(null, 50)])).toEqual({ got: 24.3, outOf: 50, percent: 48.6 })
  expect(markTotal([mark(null, 30)])).toEqual({ got: 0, outOf: 0, percent: null })
})
