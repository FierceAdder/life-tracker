// Rebuilds src/modules/gym/exercises.json. Run by hand: node scripts/build-exercises.mjs
// Source: yuhonas/free-exercise-db (Unlicense). The app only reads the committed JSON.
import { writeFile } from 'node:fs/promises'

const source = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json'
const response = await fetch(source)
if (!response.ok) throw new Error(`Download failed: HTTP ${response.status}`)
const entries = await response.json()
if (!Array.isArray(entries) || entries.length === 0) throw new Error('Expected a list of exercises')

const text = value => typeof value === 'string' && value.trim() !== ''
const seen = new Set()
const exercises = entries.map((entry, index) => {
  const { id, name, primaryMuscles } = entry ?? {}
  if (!text(id) || !text(name) || !Array.isArray(primaryMuscles) || !primaryMuscles.every(text) || seen.has(id))
    throw new Error(`Bad or repeated entry at position ${index}`)
  seen.add(id)
  return { id, name: name.trim(), muscles: primaryMuscles }
})
exercises.sort((a, b) => a.name.localeCompare(b.name, 'en'))

// One exercise per line keeps later diffs readable.
await writeFile(
  new URL('../src/modules/gym/exercises.json', import.meta.url),
  `[\n${exercises.map(e => JSON.stringify(e)).join(',\n')}\n]\n`,
)
console.log(`Wrote ${exercises.length} exercises`)
