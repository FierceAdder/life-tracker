import type { Mark } from '../data/types'

/** Marks so far. One without a score yet is left out of both sides, so it does not count as zero. */
export function markTotal(marks: Mark[]): { got: number; outOf: number; percent: number | null } {
  const scored = marks.filter(m => m.got !== null)
  // Rounded to 2 decimals: 0.1 + 0.2 must not show as 0.30000000000000004.
  const sum = (values: number[]) => Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100
  const got = sum(scored.map(m => m.got!))
  const outOf = sum(scored.map(m => m.outOf))
  return { got, outOf, percent: outOf ? Math.round((got / outOf) * 1000) / 10 : null }
}
