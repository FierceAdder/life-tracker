// @vitest-environment node
// Builds a small real .xlsx with the system zip.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { xlsxToText } from './xlsx'

function zipped(files: Record<string, string>): Buffer {
  const dir = mkdtempSync(join(tmpdir(), 'xlsx-test-'))
  try {
    for (const [name, xml] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, 'in', name)), { recursive: true })
      writeFileSync(join(dir, 'in', name), xml)
    }
    execFileSync('zip', ['-q', '-r', join(dir, 'out.xlsx'), '.'], { cwd: join(dir, 'in') })
    return readFileSync(join(dir, 'out.xlsx'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const sheet = (rows: string) => `<worksheet><sheetData>${rows}</sheetData></worksheet>`
const book = (props = '') => ({
  'xl/workbook.xml': `<workbook>${props}<sheets>
    <sheet name="Week 1 &amp; 2" sheetId="1" r:id="rId2"/><sheet r:id="rId1" sheetId="2" name="Notes"/>
    <sheet name="Secret" sheetId="3" state="hidden" r:id="rId3"/></sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': `<Relationships><Relationship Target="worksheets/sheet1.xml" Id="rId1"/>
    <Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/><Relationship Id="rId3" Target="worksheets/sheet3.xml"/></Relationships>`,
  'xl/sharedStrings.xml': '<sst><si><t>Task</t></si><si><r><t>Read </t></r><r><rPr><b/></rPr><t xml:space="preserve">&lt;ch. 1&gt; &#233;</t></r><rPh><t>no</t></rPh></si><si><t/></si></sst>',
  'xl/styles.xml': `<styleSheet><numFmts><numFmt formatCode="d\\-mmm\\-yy" numFmtId="164"/><numFmt numFmtId="165" formatCode="0.0 &quot;days&quot;"/></numFmts>
    <cellStyleXfs><xf numFmtId="14"/></cellStyleXfs><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="165"/><xf numFmtId="20"/></cellXfs></styleSheet>`,
  'xl/worksheets/sheet1.xml': sheet('<row><c t="inlineStr"><is><t>Bring water</t></is></c></row>'),
  'xl/worksheets/sheet2.xml': sheet(`
    <row r="1"><c r="A1" t="s"><v>0</v></c><c s="0" r="B1"/><c t="s" r="C1"><v>1</v></c></row>
    <row r="2"><c r="A2" s="1"><v>46391</v></c><c r="B2" s="2"><v>46392.5</v></c><c r="C2" s="3"><v>3</v></c><c r="D2" s="4"><v>0.25</v></c></row>
    <row r="3"/>
    <row r="4"><c r="B4" t="b"><v>1</v></c><c r="C4" t="str"><f>A1&amp;"s"</f><v>Tasks</v></c><c r="D4" t="s"><v>2</v></c></row>`),
  'xl/worksheets/sheet3.xml': sheet('<row><c t="str"><v>hidden</v></c></row>'),
})

test('reads sheets in workbook order, with strings, dates, gaps and formulas', async () => {
  expect(String(await xlsxToText(zipped(book())))).toBe(
    '## Week 1 & 2\nTask\t\tRead <ch. 1> é\n2027-01-04\t2027-01-05\t3\t06:00\n\tTRUE\tTasks\n\n## Notes\nBring water\n\n')
})

test('honours the 1904 date system', async () => {
  expect(String(await xlsxToText(zipped(book('<workbookPr date1904="1"/>'))))).toContain('2031-01-05\t2031-01-06')
})

test('tells other zips from empty or broken spreadsheets', async () => {
  expect(await xlsxToText(zipped({ 'word/document.xml': '<w/>' }))).toBeNull()
  await expect(xlsxToText(zipped({ 'xl/workbook.xml': '<workbook/>' }))).rejects.toThrow('empty')
  await expect(xlsxToText(Buffer.from('PK\x03\x04 nonsense'))).rejects.toThrow()
})

test('stops a sheet that would blow up into far more text than it holds', async () => {
  const files = { ...book(), 'xl/worksheets/sheet2.xml': sheet('<row><c r="XFD1" t="str"><v>x</v></c></row>'.repeat(100)) }
  await expect(xlsxToText(zipped(files))).rejects.toThrow('too much text')
})

