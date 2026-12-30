import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'
// @ts-ignore Vite's native config loader wants the extension; tsc does not allow it here.
import { timetable } from './server/timetable.ts'
// @ts-ignore As above.
import { workoutPlan } from './server/workoutPlan.ts'
// @ts-ignore As above.
import { planReader } from './server/plan.ts'

// Tests run in India time so that local-date bugs show up (UTC is still "yesterday" until 05:30).
process.env.TZ = 'Asia/Kolkata'

const dbTests = '**/*.integration.test.ts'

// `npm run test:db` passes --mode db and runs only the tests that need a real database.
export default defineConfig(({ mode }) => ({
  plugins: [react(), timetable(), workoutPlan(), planReader()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: mode === 'db' ? [dbTests] : configDefaults.include,
    exclude: [...configDefaults.exclude, 'e2e/**', '.worktrees/**', ...(mode === 'db' ? [] : [dbTests])],
    passWithNoTests: mode === 'db',
  },
}))
