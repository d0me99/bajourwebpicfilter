// Reading the first sheet of an Excel file (.xlsx) in the browser, without a library: an .xlsx is
// a ZIP of XML files. Unzipping needs «inflate», which the caller passes in (the browser's
// DecompressionStream in `chartimport.ts`, node's zlib in the tests), so everything here is pure.
// Cells formatted as percent hold fractions (0.498) and come out as the percent people see («49.8 %»).

export interface ZipDirEntry {
  name: string
  method: number
  offset: number
  size: number
}

export type Inflate = (data: Uint8Array) => Promise<Uint8Array>

const u16 = (b: Uint8Array, i: number) => (b[i] ?? 0) | ((b[i + 1] ?? 0) << 8)
const u32 = (b: Uint8Array, i: number) => (u16(b, i) | (u16(b, i + 2) << 16)) >>> 0

function text(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(bytes)
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i] ?? 0)
  return decodeURIComponent(escape(bin))
}

/** The entries of a ZIP, from its central directory. Throws when the bytes are no ZIP. */
export function zipEntries(b: Uint8Array): ZipDirEntry[] {
  let end = -1
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65_557); i--)
    if (u32(b, i) === 0x06054b50) {
      end = i
      break
    }
  if (end < 0) throw new Error('Keine Excel-Datei (.xlsx).')
  const count = u16(b, end + 10)
  let p = u32(b, end + 16)
  const out: ZipDirEntry[] = []
  for (let k = 0; k < count && u32(b, p) === 0x02014b50; k++) {
    const nameLen = u16(b, p + 28),
      extra = u16(b, p + 30),
      comment = u16(b, p + 32)
    out.push({
      name: text(b.subarray(p + 46, p + 46 + nameLen)),
      method: u16(b, p + 10),
      size: u32(b, p + 20),
      offset: u32(b, p + 42)
    })
    p += 46 + nameLen + extra + comment
  }
  return out
}

/** The bytes of one entry, inflated when compressed. */
export async function zipRead(b: Uint8Array, e: ZipDirEntry, inflate: Inflate): Promise<Uint8Array> {
  const start = e.offset + 30 + u16(b, e.offset + 26) + u16(b, e.offset + 28)
  const raw = b.subarray(start, start + e.size)
  if (e.method === 0) return raw
  if (e.method === 8) return inflate(raw)
  throw new Error('Diese Excel-Datei ist auf eine unbekannte Art gepackt.')
}

function decode(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&')
}

const attr = (tag: string, name: string) => {
  const m = tag.match(new RegExp('\\s' + name + '="([^"]*)"'))
  return m ? decode(m[1] as string) : null
}

/** The shared strings: every <si>, its <t> runs joined (rich text has several). */
export function parseSharedStrings(xml: string): string[] {
  return [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    [...(m[1] as string).matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
      .map((t) => decode(t[1] as string))
      .join('')
  )
}

/** Style indexes whose number format is a percentage (built-in 9 and 10, or a custom code with «%»). */
export function percentStyles(xml: string): Set<number> {
  const custom = new Set<number>()
  for (const m of xml.matchAll(/<numFmt\s[^>]*>/g)) {
    const id = Number(attr(m[0], 'numFmtId')),
      code = attr(m[0], 'formatCode') || ''
    if (code.replace(/"[^"]*"|\\./g, '').includes('%')) custom.add(id)
  }
  const out = new Set<number>()
  const xfs = (xml.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/) || [])[1] || ''
  ;[...xfs.matchAll(/<xf\s[^>]*?\/?>/g)].forEach((m, i) => {
    const id = Number(attr(m[0], 'numFmtId'))
    if (id === 9 || id === 10 || custom.has(id)) out.add(i)
  })
  return out
}

function colIndex(ref: string): number {
  let n = 0
  for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

/** A percent as people read it: 0.498 → «49.8 %», without floating-point tails. */
function percentText(v: string): string {
  const n = Number(v) * 100
  return Number.isFinite(n) ? String(Math.round(n * 1e6) / 1e6) + ' %' : v
}

/** A sheet as rows of cell texts, columns placed by their reference (B2 lands in column 1). */
export function parseSheet(xml: string, shared: string[], percent: Set<number> = new Set()): string[][] {
  const rows: string[][] = []
  for (const r of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>|<row\b[^>]*\/>/g)) {
    const rowNo = Number(attr(r[0], 'r')) || rows.length + 1
    const row: string[] = []
    for (const c of (r[1] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const tag = '<c' + c[1],
        body = c[2] || ''
      const ref = attr(tag, 'r')
      const col = ref ? colIndex(ref) : row.length
      const t = attr(tag, 't')
      const v = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1]
      let val = ''
      if (t === 's') val = shared[Number(v)] ?? ''
      else if (t === 'inlineStr')
        val = [...body.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
          .map((x) => decode(x[1] as string))
          .join('')
      else if (t === 'b') val = v === '1' ? 'WAHR' : 'FALSCH'
      else if (v !== undefined) {
        val = decode(v)
        if (t !== 'str' && t !== 'e' && percent.has(Number(attr(tag, 's')))) val = percentText(val)
      }
      while (row.length < col) row.push('')
      row[col] = val
    }
    while (rows.length < rowNo - 1) rows.push([])
    rows.push(row)
  }
  return rows
}

/** The path of the workbook's first sheet, from workbook.xml and its relations. */
export function firstSheetPath(workbook: string, rels: string): string {
  const sheet = (workbook.match(/<sheet\s[^>]*>/) || [])[0]
  const id = sheet ? attr(sheet, 'r:id') : null
  for (const m of rels.matchAll(/<Relationship\s[^>]*>/g))
    if (attr(m[0], 'Id') === id) {
      const target = (attr(m[0], 'Target') || '').replace(/^\/?xl\//, '').replace(/^\//, '')
      return 'xl/' + target
    }
  return 'xl/worksheets/sheet1.xml'
}

/** The first sheet of an .xlsx as rows of cell texts. */
export async function readXlsxRows(bytes: Uint8Array, inflate: Inflate): Promise<string[][]> {
  const entries = zipEntries(bytes)
  const get = async (name: string) => {
    const e = entries.find((x) => x.name === name)
    return e ? text(await zipRead(bytes, e, inflate)) : ''
  }
  const path = firstSheetPath(await get('xl/workbook.xml'), await get('xl/_rels/workbook.xml.rels'))
  const sheet = await get(path)
  if (!sheet) throw new Error('In dieser Excel-Datei wurde keine Tabelle gefunden.')
  return parseSheet(
    sheet,
    parseSharedStrings(await get('xl/sharedStrings.xml')),
    percentStyles(await get('xl/styles.xml'))
  )
}
