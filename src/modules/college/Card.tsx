import { Empty, Facts, upcoming, when } from '../../app/Dashboard/cardParts'
import { useNow } from '../../app/Dashboard/useNow'
import { useVisibleItems } from '../../data/selectors'
import { useStore } from '../../data/StoreContext'
import { formatDay, formatTime, toDateStr } from '../../lib/dates'
import { cgpa } from '../../lib/grades'
import { nowNext } from '../../lib/occurrences'
import { isUrgent } from '../../lib/attention'

export default function CollegeCard() {
  const { logs, areas, profile } = useStore().data
  const items = useVisibleItems().filter(i => i.module === 'college')
  const now = useNow()
  const today = toDateStr(now)
  const next = nowNext(items.filter(i => i.kind === 'class'), logs, now).next
  const exam = upcoming(items.filter(i => i.kind === 'exam'), logs, now)[0]
  const grade = cgpa(areas, profile.semesters, profile.gradeScale).value

  const facts = [
    next && {
      key: 'class', label: 'Next class', title: next.item.title,
      meta: `${formatDay(next.date, today)}, ${formatTime(next.time!)}${next.item.place ? `, ${next.item.place}` : ''}`,
    },
    exam && { key: 'exam', label: 'Next exam', title: exam.item.title, meta: when(exam.item, exam.date, exam.time, now), urgent: isUrgent(exam.item, now) },
    grade !== null && { key: 'cgpa', label: 'CGPA', title: grade.toFixed(2) },
  ].filter(f => !!f)

  if (!facts.length) return <Empty text="Your next class, next exam and CGPA show here." add="Add your subjects" to="/m/college" />
  return <Facts list={facts} />
}
