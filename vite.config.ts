import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'
import { documentReader } from './server/cli.ts'

// Tests run in India time so that local-date bugs show up (UTC is still "yesterday" until 05:30).
process.env.TZ = 'Asia/Kolkata'

const dbTests = '**/*.integration.test.ts'

// `npm run test:db` passes --mode db and runs only the tests that need a real database.
export default defineConfig(({ mode }) => ({
  plugins: [react(), documentReader()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: mode === 'db' ? [dbTests] : configDefaults.include,
    exclude: [...configDefaults.exclude, 'e2e/**', '.worktrees/**', ...(mode === 'db' ? [] : [dbTests])],
    passWithNoTests: mode === 'db',
  },
}))
