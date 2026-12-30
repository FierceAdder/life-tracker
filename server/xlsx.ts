// An Excel file as plain text, one tab-separated line per row. Uses the unzip that comes with macOS.
import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

// Both limits are there for zip bombs.
const MAX_XML = 20 * 1024 * 1024
const MAX_TEXT = 1024 * 1024

interface Tag { name: string; close: boolean; empty: boolean; attrs: Record<string, string>; after: string }

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decode = (s: string) => s.replace(/&(#x[\da-f]{1,6}|#\d{1,7}|amp|lt|gt|quot|apos);/gi, (all, e: string) => {
  if (e[0] !== '#') return entities[e.toLowerCase()] ?? all
  const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))
  return n <= 0x10ffff ? String.fromCodePoint(n) : all
})

// Tag by tag, so attribute order, self-closing tags and namespace prefixes do not matter, and bad XML cannot stall it.
function* tags(xml: string): Generator<Tag> {
  for (const [, close, name, rest, after] of xml.matchAll(/<(\/?)(?:[\w-]+:)?([\w-]+)([^<>]*)>([^<]*)/g)) {
    const attrs: Record<string, string> = {}
    // r:id is kept whole: a sheet also has a sheetId.
    for (const [, key, a, b] of rest.matchAll(/(?<![\w:-])([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[key] = decode(a ?? b)
    yield { name, close: close === '/', empty: rest.endsWith('/'), attrs, after }
  }
}

// Text of every shared string. rPh holds phonetic guides, which are not part of it.
function strings(xml: string): string[] {
  const out: string[] = []
  let phonetic = false
  for (const t of tags(xml)) {
    if (t.name === 'rPh') phonetic = !t.close && !t.empty
    else if (t.name === 'si' && !t.close) out.push('')
    else if (t.name === 't' && !t.close && !t.empty && !phonetic && out.length) out[out.length - 1] += decode(t.after)
  }
  return out
}

/** For each cell style, whether it shows a date or a time. */
function dateStyles(xml: string): boolean[] {
  const custom: Record<string, string> = {}
  const out: boolean[] = []
  let inCells = false
  for (const t of tags(xml)) {
    if (t.name === 'numFmt') custom[t.attrs.numFmtId] = t.attrs.formatCode ?? ''
    else if (t.name === 'cellXfs') inCells = !t.close
    else if (inCells && t.name === 'xf' && !t.close) {
      const id = Number(t.attrs.numFmtId)
      // Quoted words, [colours] and escaped characters are not date letters.
      const code = (custom[id] ?? '').replace(/"[^"]*"|\[[^\]]*\]|[\\_*]./g, '')
      out.push((id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[dmyhs]/i.test(code))
    }
  }
  return out
}

function serial(n: number, date1904: boolean): string | null {
  if (!(n >= 0 && n < 2_958_466)) return null
  // Under one day is a time of day, not a date in 1899.
  if (n < 1) return new Date(Math.round(n * 1440) * 60_000).toISOString().slice(11, 16)
  return new Date(Date.UTC(date1904 ? 1904 : 1899, date1904 ? 0 : 11, date1904 ? 1 : 30) + Math.floor(n) * 864e5).toISOString().slice(0, 10)
}

const column = (ref: string) => [...ref.replace(/[^A-Z]/g, '').slice(0, 3)].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1

function sheetLines(xml: string, shared: string[], dates: boolean[], date1904: boolean, room: number): string[] {
  const lines: string[] = []
  let row: string[] = []
  let cell: { at: number; type: string; style: number; value: string } | null = null
  const end = () => {
    if (!cell) return
    const { at, type, style, value } = cell
    cell = null
    const shown = type === 's' ? shared[Number(value)] ?? ''
      : type === 'b' ? (value === '1' ? 'TRUE' : value === '0' ? 'FALSE' : '')
      : type === 'e' ? ''
      : type === 'n' && value && dates[style] ? serial(Number(value), date1904) ?? value
      : value
    if (shown && at < 16_384) row[at] = shown.replace(/\s+/g, ' ')
  }
  let next = 0
  for (const t of tags(xml)) {
    if (t.name === 'c') {
      if (t.close) end()
      else {
        const at = t.attrs.r ? column(t.attrs.r) : next
        next = at + 1
        if (!t.empty) cell = { at, type: t.attrs.t ?? 'n', style: Number(t.attrs.s ?? 0), value: '' }
      }
    } else if (cell && !t.close && !t.empty && (t.name === 'v' || t.name === 't')) cell.value += decode(t.after)
    else if (t.name === 'row') {
      next = 0
      if (!t.close || !row.length) continue
      const line = Array.from(row, v => v ?? '').join('\t')
      row = []
      room -= line.length + 1
      if (room < 0) throw new Error('too much text')
      lines.push(line)
    }
  }
  return lines
}

/** null when the zip is not a spreadsheet; throws when it is one with nothing readable in it. */
export async function xlsxToText(file: Buffer): Promise<Buffer | null> {
  const dir = await mkdtemp(join(tmpdir(), 'plan-'))
  try {
    const from = join(dir, 'in.xlsx')
    await writeFile(from, file, { mode: 0o600 })
    const entry = async (name: string) => {
      // unzip reads * ? [ ] as wildcards, and the sheet names come from the file.
      if (/[*?[\]\\]/.test(name)) return null
      try {
        return (await promisify(execFile)('unzip', ['-p', from, name], { timeout: 30_000, maxBuffer: MAX_XML })).stdout
      } catch (e) {
        if ((e as { code?: unknown }).code === 11) return null // not in the zip
        throw e
      }
    }
    const workbook = await entry('xl/workbook.xml')
    if (workbook === null) return null

    const targets: Record<string, string> = {}
    for (const t of tags(await entry('xl/_rels/workbook.xml.rels') ?? '')) {
      const to = t.attrs.Target
      if (t.name === 'Relationship' && to) targets[t.attrs.Id] = to.startsWith('/') ? to.slice(1) : `xl/${to}`
    }
    const shared = strings(await entry('xl/sharedStrings.xml') ?? '')
    const dates = dateStyles(await entry('xl/styles.xml') ?? '')
    const book = [...tags(workbook)]
    const date1904 = book.some(t => t.name === 'workbookPr' && /^(1|true)$/.test(t.attrs.date1904 ?? ''))
    // shortcut: the first 50 visible sheets, one unzip each; raise if a real plan has more.
    const sheets = book.filter(t => t.name === 'sheet' && (t.attrs.state ?? 'visible') === 'visible').slice(0, 50)

    let out = ''
    for (const s of sheets) {
      const xml = await entry(targets[s.attrs['r:id']] ?? '')
      if (!xml) continue
      const lines = sheetLines(xml, shared, dates, date1904, MAX_TEXT - out.length)
      if (lines.length) out += `## ${s.attrs.name ?? ''}\n${lines.join('\n')}\n\n`
    }
    if (!out) throw new Error('empty')
    return Buffer.from(out)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
