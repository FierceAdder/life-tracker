// Shared by every screen and both stores. Only the coordinator changes this file.
export type DateStr = string            // 'YYYY-MM-DD', local
export type ModuleId = 'college' | 'contests' | 'events' | 'goals' | 'quests' | 'habits' | 'gym' | 'plans'
export type ModuleKey = ModuleId | 'tracker'
export type ItemKind = 'class' | 'assignment' | 'exam' | 'resource' | 'contest' | 'event' | 'goal' | 'quest' | 'habit' | 'task'
export type LogStatus = 'done' | 'missed' | 'cancelled'

export interface Repeat { days: number[]; until: DateStr | null }  // weekly; 0 = Sunday
export interface Item {
  id: string; module: ModuleKey; areaId: string | null; kind: ItemKind; title: string
  date: DateStr | null; endDate: DateStr | null       // for repeats, date is the first day
  time: number | null; endTime: number | null         // minutes since midnight
  repeat: Repeat | null; done: boolean
  place: string; url: string; note: string
  progress: { have: number; target: number; unit: string } | null
  source: 'user' | 'google'
  goal?: GoalDetail                                   // goals only; missing on goals made before it existed
}
export interface GoalStep { id: string; text: string; done: boolean }
export interface GoalDetail {
  aspect: string                                      // the part of life it belongs to, '' = none
  from: number                                        // where the count started; above the target for things that go down
  steps: GoalStep[]
  history: { date: DateStr; have: number }[]          // the count at the end of each day it changed, oldest first
}
export interface Area {                               // a subject, or a person's own tracker
  id: string; module: 'college' | 'tracker'; name: string; hidden: boolean
  subject: { semester: number; credits: number; grade: string | null; code?: string; marks?: Mark[] } | null  // credits 0 = non-credit; code = short name such as CI53
}
export interface Mark { id: string; name: string; got: number | null; outOf: number }  // a mid-sem or internal; got null = not marked yet
export interface ItemLog { id: string; itemId: string; date: DateStr; status: LogStatus } // id = `${itemId}:${date}`
export interface GradePoint { grade: string; points: number }
export interface Semester { number: number; start: DateStr | null; end: DateStr | null; manual: { sgpa: number; credits: number } | null }
export interface SetEntry { exerciseId: string; weight: number; reps: number; done: boolean }
export interface Exercise { id: string; name: string; muscles: string[] }
export interface Routine { id: string; name: string; exercises: { exerciseId: string; sets: number; reps?: string }[] }  // reps as written, such as 8-12
/** Which routine when. By weekday (0 = Sunday, null = rest), or one after another whenever the person trains. */
export interface GymPlan { kind: 'week' | 'order'; week: (string | null)[]; order: string[] }
/** One thing to do in an imported plan. from = to: on that day. from < to: any time between. Both null: no date. */
export interface PlanTask {
  id: string; text: string; note: string
  part: string                                        // the heading it stood under, such as Week 1; '' = none
  from: DateStr | null; to: DateStr | null
  weekdays: number[]                                  // not empty = on these days (0 = Sunday) from `from` until `to` (null = no end)
  done: DateStr[]                                     // the days it was ticked; at most one unless it repeats
}
/** goalId = the goal made from it, if any. ended = put away: kept, but its tasks no longer show. */
export interface Plan { id: string; title: string; goal: string; goalId: string | null; start: DateStr; ended: boolean; tasks: PlanTask[] }
export interface Workout { id: string; routineId: string | null; name: string; date: DateStr; startedAt: number; endedAt: number | null; sets: SetEntry[] }
export interface LaptopCard { i: string; x: number; y: number; w: number; h: number }
export interface PhoneCard { i: string; size: 'small' | 'large' }
export interface Profile {
  name: string; setupDone: boolean; modules: ModuleId[]
  gradeScale: GradePoint[]; attendance: { on: boolean; target: number }
  semesters: Semester[]; currentSemester: number
  weightUnit: 'kg' | 'lb'; customExercises: Exercise[]
  layout: { laptop: LaptopCard[]; phone: PhoneCard[] } | null   // null = default
  googleCalendars: { id: string; name: string; module: ModuleId; shown: boolean; added?: boolean }[]  // added = by link, so not in Google's own list
  gymPlan: GymPlan | null
  plansKnown?: boolean                                // saved since Plans exists, so a missing 'plans' in modules means switched off
}
export interface Data { profile: Profile; items: Item[]; areas: Area[]; logs: ItemLog[]; routines: Routine[]; workouts: Workout[]; plans: Plan[] }
export type Collection = 'items' | 'areas' | 'logs' | 'routines' | 'workouts' | 'plans'
export interface Store {
  status: 'loading' | 'ready' | 'offline'; data: Data
  save<C extends Collection>(c: C, row: Data[C][number]): Promise<void>   // insert or replace by id; rejects on failure
  remove(c: Collection, id: string): Promise<void>                        // removing an item removes its logs; removing an area removes its items
  saveProfile(patch: Partial<Profile>): Promise<void>
}

export const DEFAULT_PROFILE: Profile = {
  name: '',
  setupDone: false,
  modules: ['college', 'contests', 'events', 'goals', 'quests', 'habits', 'gym', 'plans'],
  gradeScale: [
    { grade: 'O', points: 10 }, { grade: 'A+', points: 9 }, { grade: 'A', points: 8 }, { grade: 'B+', points: 7 },
    { grade: 'B', points: 6 }, { grade: 'C', points: 5 }, { grade: 'P', points: 4 }, { grade: 'F', points: 0 },
  ],
  attendance: { on: false, target: 75 },
  semesters: [],
  currentSemester: 1,
  weightUnit: 'kg',
  customExercises: [],
  layout: null,
  googleCalendars: [],
  gymPlan: null,
}

// Not crypto.randomUUID: browsers offer that only on https or localhost, so it fails on a phone opening the dev server over Wi-Fi.
export function newId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')
}

export function newItem(patch: Partial<Item> & Pick<Item, 'module' | 'kind' | 'title'>): Item {
  return {
    id: newId(), areaId: null, date: null, endDate: null, time: null, endTime: null,
    repeat: null, done: false, place: '', url: '', note: '', progress: null, source: 'user',
    ...patch,
  }
}
