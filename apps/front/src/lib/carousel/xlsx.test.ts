import { deflateRawSync, inflateRawSync } from 'node:zlib'
import { utf8, zipStore } from './zip'
import {
  firstSheetPath,
  parseSharedStrings,
  parseSheet,
  percentStyles,
  readXlsxRows,
  zipEntries
} from './xlsx'

const inflate = async (d: Uint8Array) => new Uint8Array(inflateRawSync(d))

/** A ZIP whose entries are deflated (method 8), as Excel writes them. */
function zipDeflated(files: { name: string; xml: string }[]): Uint8Array {
  const zip = zipStore(
    files.map((f) => ({ name: f.name, data: new Uint8Array(deflateRawSync(utf8(f.xml))) }))
  )
  for (const e of zipEntries(zip)) zip[e.offset + 8] = 8
  const v = new DataView(zip.buffer)
  for (let i = 0; i < zip.length - 4; i++) if (v.getUint32(i, true) === 0x02014b50) zip[i + 10] = 8
  return zip
}

const WORKBOOK =
  '<workbook><sheets><sheet name="Daten" sheetId="1" r:id="rId3"/><sheet name="Notizen" sheetId="2" r:id="rId1"/></sheets></workbook>'
const RELS =
  '<Relationships><Relationship Id="rId1" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Target="worksheets/sheet1.xml"/></Relationships>'
const SHARED =
  '<sst><si><t>Antwort</t></si><si><t>Anteil</t></si><si><r><t>Eher </t></r><r><t xml:space="preserve">ja</t></r></si><si><t>Ja &amp; Nein</t></si></sst>'
const STYLES =
  '<styleSheet><numFmts count="1"><numFmt numFmtId="164" formatCode="0.0%"/></numFmts><cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="9"/></cellXfs></styleSheet>'
const SHEET =
  '<worksheet><sheetData>' +
  '<row r="2"><c r="B2" t="s"><v>0</v></c><c r="C2" t="s"><v>1</v></c></row>' +
  '<row r="3"><c r="B3" t="s"><v>2</v></c><c r="C3" s="1"><v>0.17899999999999999</v></c></row>' +
  '<row r="4"><c r="B4" t="inlineStr"><is><t>Nein</t></is></c><c r="C4"><v>12.5</v></c></row>' +
  '<row r="5"><c r="B5" t="s"><v>3</v></c><c r="C5" s="2"><v>0.5</v></c></row>' +
  '</sheetData></worksheet>'

describe('xlsx', () => {
  it('reads shared strings with rich text and entities', () => {
    expect(parseSharedStrings(SHARED)).toEqual(['Antwort', 'Anteil', 'Eher ja', 'Ja & Nein'])
  })

  it('finds the percent styles', () => {
    expect([...percentStyles(STYLES)]).toEqual([1, 2])
  })

  it('places cells by reference and shows percent cells as percent', () => {
    expect(parseSheet(SHEET, parseSharedStrings(SHARED), percentStyles(STYLES))).toEqual([
      [],
      ['', 'Antwort', 'Anteil'],
      ['', 'Eher ja', '17.9 %'],
      ['', 'Nein', '12.5'],
      ['', 'Ja & Nein', '50 %']
    ])
  })

  it('takes the first sheet in workbook order', () => {
    expect(firstSheetPath(WORKBOOK, RELS)).toBe('xl/worksheets/sheet1.xml')
  })

  it('reads the first sheet of a deflated workbook end to end', async () => {
    const zip = zipDeflated([
      { name: 'xl/workbook.xml', xml: WORKBOOK },
      { name: 'xl/_rels/workbook.xml.rels', xml: RELS },
      { name: 'xl/sharedStrings.xml', xml: SHARED },
      { name: 'xl/styles.xml', xml: STYLES },
      { name: 'xl/worksheets/sheet1.xml', xml: SHEET },
      { name: 'xl/worksheets/sheet2.xml', xml: '<worksheet><sheetData/></worksheet>' }
    ])
    const rows = await readXlsxRows(zip, inflate)
    expect(rows[2]).toEqual(['', 'Eher ja', '17.9 %'])
  })

  it('says when a file is no xlsx', () => {
    expect(() => zipEntries(utf8('Quartier;Anteil'))).toThrow('Keine Excel-Datei')
  })
})
