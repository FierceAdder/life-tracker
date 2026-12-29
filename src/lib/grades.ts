import type { Area, GradePoint, Semester } from '../data/types'

export interface GradeResult { value: number | null; credits: number; pending: number }
interface Totals { points: number; credits: number; pending: number }

function totals(subjects: Area[], scale: GradePoint[]): Totals {
  const sum: Totals = { points: 0, credits: 0, pending: 0 }
  for (const { module, subject } of subjects) {
    if (module !== 'college' || !subject || subject.credits <= 0) continue
    const grade = scale.find(g => g.grade === subject.grade)
    if (!grade) {
      sum.pending++
      continue
    }
    sum.points += grade.points * subject.credits
    sum.credits += subject.credits
  }
  return sum
}

// The epsilon keeps an exact half from rounding down when a decimal SGPA entered by hand lands just below it.
function result({ points, credits, pending }: Totals): GradeResult {
  return { value: credits ? Math.round((points * 100) / credits + 1e-9) / 100 : null, credits, pending }
}

/** Covers exactly the subjects passed in: pick one semester's before calling. */
export function sgpa(subjects: Area[], scale: GradePoint[]): GradeResult {
  return result(totals(subjects, scale))
}

/** A semester entered by hand replaces its subjects. Averages over credits, never over SGPAs. */
export function cgpa(areas: Area[], semesters: Semester[], scale: GradePoint[]): GradeResult {
  const numbers = new Set([...semesters.map(s => s.number), ...areas.flatMap(a => a.subject?.semester ?? [])])
  const sum: Totals = { points: 0, credits: 0, pending: 0 }
  for (const number of numbers) {
    const manual = semesters.find(s => s.number === number)?.manual
    const part = manual
      ? { points: manual.sgpa * manual.credits, credits: manual.credits, pending: 0 }
      : totals(areas.filter(a => a.subject?.semester === number), scale)
    sum.points += part.points
    sum.credits += part.credits
    sum.pending += part.pending
  }
  return result(sum)
}
