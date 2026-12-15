// Reading an existing chart or table without AI: the words that OCR (Tesseract, for pictures) or
// pdf.js (for PDFs with text) found, each with its box, become labels, values, title and unit for
// «Grafik & Statistik». Spreadsheets (CSV) come in as rows. Pure and typed: the browser glue that
// runs Tesseract and pdf.js lives in `chartimport.ts`.
//
// How a chart is read:
// 1. words are cleaned (swatch glyphs, stray «%» and «|» from bar edges go) and joined into chunks:
//    words on one line with no wide gap between them («Eher ja», «12 345»);
// 2. a value axis goes: numbers in one column (or one row) that step evenly, left of (or below)
//    every other number;
// 3. the title is the wide text above every value, a «Quelle: …» line the source;
// 4. values and labels are paired by the first layout that fits:
//    - «zeilen»: label and values on one line (bar charts, tables), header row names the series;
//    - «achse»: labels in a row below the values (columns, lines), by horizontal position;
//    - «legende»: one legend entry per value, by the colour of the swatch and of the bar;
//    - «reihenfolge»: values left to right, labels in reading order (to check by hand).

import { parseNumber, type ChartSeries, type ChartType } from './chart'

export interface OcrWord {
  text: string
  x0: number
  y0: number
  x1: number
  y1: number
  /** 0 … 100; pdf.js text counts as 100. */
  conf?: number
}

/** The colour at a point of the same picture the words were read from, null outside it. */
export type ColorAt = (x: number, y: number) => [number, number, number] | null

export type ReadHow = 'zeilen' | 'achse' | 'legende' | 'reihenfolge'

export interface ReadChart {
  title: string
  unit: string
  source: string
  labels: string[]
  series: ChartSeries[]
  type: ChartType | null
  how: ReadHow
}

export interface Chunk {
  text: string
  x0: number
  y0: number
  x1: number
  y1: number
  /** The number when the chunk is one, else null. Years («2024») count as text. */
  num: number | null
  pct: boolean
}

const UNIT_PREFIX = /^(chf|fr\.?|€|\$|eur|usd)\s*/i
const NUMBER_ONLY = /^[-−–+]?[\d’'‘`´.,\s  ]*\d[\d’'‘`´.,\s  ]*$/

/** The number in a chunk of text that is nothing but a number (with %, ‰ or a currency), else null. */
export function chunkNumber(text: string): { num: number | null; pct: boolean } {
  const t = text.trim()
  const pct = /[%‰]\s*$/.test(t)
  const core = t
    .replace(/\s*(%|‰|prozent)\s*$/i, '')
    .replace(UNIT_PREFIX, '')
    .replace(/\s*(chf|fr\.?|mio\.?|mrd\.?|€|\$)$/i, '')
    .replace(/^\((.*)\)$/, '$1')
  if (!NUMBER_ONLY.test(core)) return { num: null, pct: false }
  if (/^(1[89]|20)\d\d$/.test(core) && !pct) return { num: null, pct: false }
  return { num: parseNumber(core), pct }
}

/** OCR noise out: glyphs of legend swatches and bar edges, single stray letters. */
export function cleanWords(words: OcrWord[]): OcrWord[] {
  const out: OcrWord[] = []
  for (const w of words) {
    const raw = String(w.text || '')
    const lead = (raw.match(/^[^\p{L}\p{N}\-−+(€$]+/u) || [''])[0]
    const text = raw
      .slice(lead.length)
      .replace(/[\s|=_~•■□▪●◼◻▮*,;:]+$/u, '')
      .trim()
    if (!/[\p{L}\p{N}]/u.test(text)) continue
    const conf = w.conf ?? 100
    if (text.length === 1 && !/\d/.test(text) && conf < 60) continue
    // A glyph cut off the front («=Nein», the legend swatch) moves the left edge with it.
    const x0 = w.x0 + ((w.x1 - w.x0) * lead.length) / Math.max(1, raw.length)
    out.push({ ...w, text, x0 })
  }
  return out
}

const heightOf = (b: { y0: number; y1: number }) => Math.max(1, b.y1 - b.y0)
const midY = (b: { y0: number; y1: number }) => (b.y0 + b.y1) / 2
const midX = (b: { x0: number; x1: number }) => (b.x0 + b.x1) / 2

/** Words grouped into lines (top to bottom), each line left to right. */
export function wordLines(words: OcrWord[]): OcrWord[][] {
  const lines: { y: number; h: number; words: OcrWord[] }[] = []
  for (const w of [...words].sort((a, b) => midY(a) - midY(b))) {
    const line = lines.find((l) => Math.abs(l.y - midY(w)) < Math.max(l.h, heightOf(w)) * 0.45)
    if (line) {
      line.words.push(w)
      line.y = (line.y * (line.words.length - 1) + midY(w)) / line.words.length
      line.h = Math.max(line.h, heightOf(w))
    } else lines.push({ y: midY(w), h: heightOf(w), words: [w] })
  }
  return lines.sort((a, b) => a.y - b.y).map((l) => l.words.sort((a, b) => a.x0 - b.x0))
}

/**
 * Words joined into chunks: neighbours on one line closer than about one letter height. Numbers
 * are kept apart from text, so «Basel 12» on a tight line is still a label and a value.
 */
export function chunksOf(words: OcrWord[]): Chunk[] {
  const out: Chunk[] = []
  for (const line of wordLines(words)) {
    let cur: OcrWord[] = []
    const flush = () => {
      if (!cur.length) return
      const text = cur.map((w) => w.text).join(' ')
      const { num, pct } = chunkNumber(text)
      out.push({
        text,
        x0: Math.min(...cur.map((w) => w.x0)),
        y0: Math.min(...cur.map((w) => w.y0)),
        x1: Math.max(...cur.map((w) => w.x1)),
        y1: Math.max(...cur.map((w) => w.y1)),
        num,
        pct
      })
      cur = []
    }
    for (const w of line) {
      const prev = cur[cur.length - 1]
      if (prev) {
        const gap = w.x0 - prev.x1
        const h = Math.max(heightOf(prev), heightOf(w))
        const kindChange = (chunkNumber(prev.text).num === null) !== (chunkNumber(w.text).num === null)
        // «12 345»: digits after digits with a narrow gap are one number.
        if (gap > h * 0.9 || (kindChange && gap > h * 0.25)) flush()
      }
      cur.push(w)
    }
    flush()
  }
  return out
}

function evenSteps(values: number[]): boolean {
  if (values.length < 3) return false
  const steps = values.slice(1).map((v, i) => v - (values[i] ?? 0))
  const first = steps[0] ?? 0
  if (first === 0) return false
  const range = Math.abs((values[values.length - 1] ?? 0) - (values[0] ?? 0))
  return steps.every((s) => Math.abs(s - first) <= range * 0.02 + 1e-9)
}

/**
 * The chunks of a value axis: three or more numbers in one column (aligned on their right edge)
 * or one row, stepping evenly, with every other number to their right (or above them).
 */
export function axisChunks(chunks: Chunk[]): Set<Chunk> {
  const nums = chunks.filter((c) => c.num !== null)
  const axis = new Set<Chunk>()
  const tryGroup = (group: Chunk[], vertical: boolean) => {
    if (group.length < 3) return
    const sorted = [...group].sort((a, b) => (vertical ? midY(a) - midY(b) : midX(a) - midX(b)))
    if (!evenSteps(sorted.map((c) => c.num as number))) return
    const others = nums.filter((c) => !group.includes(c))
    const beside = vertical
      ? others.every((c) => c.x0 >= Math.max(...group.map((g) => g.x1)) - 2)
      : others.every((c) => c.y1 <= Math.min(...group.map((g) => g.y0)) + 2)
    if (!beside || !others.length) return
    group.forEach((c) => axis.add(c))
  }
  const clusters = (key: (c: Chunk) => number, tol: (c: Chunk) => number) => {
    const groups: Chunk[][] = []
    for (const c of [...nums].sort((a, b) => key(a) - key(b))) {
      const g = groups.find((gr) => Math.abs(key(gr[0] as Chunk) - key(c)) <= tol(c))
      if (g) g.push(c)
      else groups.push([c])
    }
    return groups
  }
  for (const g of clusters(
    (c) => c.x1,
    (c) => heightOf(c) * 0.8
  ))
    tryGroup(g, true)
  for (const g of clusters(midY, (c) => heightOf(c) * 0.5)) tryGroup(g, false)
  return axis
}

const overlapY = (a: Chunk, b: Chunk) =>
  Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)) / Math.min(heightOf(a), heightOf(b))

const colorDist = (a: [number, number, number], b: [number, number, number]) =>
  Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])

/**
 * First colour clearly apart from the background that holds for a few points along the path: a thin
 * grid line or an anti-aliased edge does not count, a bar or a swatch does. Null when none.
 */
function firstInk(
  colorAt: ColorAt,
  bg: [number, number, number],
  points: [number, number][]
): [number, number, number] | null {
  const cs = points.map((p) => colorAt(p[0], p[1]))
  const ink = (c: [number, number, number] | null) => !!c && colorDist(c, bg) >= 24
  for (let i = 0; i + 3 < cs.length; i++) {
    const run = cs.slice(i, i + 4)
    if (!run.every(ink)) continue
    const mid = run[2] as [number, number, number]
    if (run.every((c) => colorDist(c as [number, number, number], mid) < 40)) return mid
  }
  return null
}

/**
 * The background: the most common colour on a grid over the area of the given chunks (a corner can
 * be a frame line, as in many exported charts).
 */
export function backgroundOf(chunks: Chunk[], colorAt: ColorAt): [number, number, number] {
  const x0 = Math.min(...chunks.map((c) => c.x0)),
    x1 = Math.max(...chunks.map((c) => c.x1)),
    y0 = Math.min(...chunks.map((c) => c.y0)),
    y1 = Math.max(...chunks.map((c) => c.y1))
  const seen = new Map<string, { c: [number, number, number]; n: number }>()
  for (let i = 0; i <= 24; i++)
    for (let j = 0; j <= 24; j++) {
      const c = colorAt(x0 + ((x1 - x0) * i) / 24, y0 + ((y1 - y0) * j) / 24)
      if (!c) continue
      const key = c.map((v) => v >> 4).join(',')
      const e = seen.get(key)
      if (e) e.n++
      else seen.set(key, { c, n: 1 })
    }
  let best: { c: [number, number, number]; n: number } = { c: [255, 255, 255], n: 0 }
  for (const e of seen.values()) if (e.n > best.n) best = e
  return best.c
}

/** Pairs every value with a legend entry by colour: swatch left of the entry, bar below the value. */
export function pairByColor(values: Chunk[], legend: Chunk[], colorAt: ColorAt): number[] | null {
  const bg = backgroundOf([...values, ...legend], colorAt)
  const swatch = legend.map((l) => {
    const h = heightOf(l),
      y = Math.round(midY(l))
    const path: [number, number][] = []
    for (let x = Math.round(l.x0) - 2; x >= l.x0 - h * 2.5; x--) path.push([x, y])
    return firstInk(colorAt, bg, path)
  })
  const bar = values.map((v) => {
    const h = heightOf(v),
      x = Math.round(midX(v))
    const path: [number, number][] = []
    for (let y = Math.round(v.y1) + 1; y <= v.y1 + h * 4; y++) path.push([x, y])
    return firstInk(colorAt, bg, path)
  })
  if (swatch.some((c) => !c) || bar.some((c) => !c)) return null
  const pairs: { v: number; l: number; d: number }[] = []
  values.forEach((_, v) =>
    legend.forEach((__, l) => pairs.push({ v, l, d: colorDist(bar[v] as never, swatch[l] as never) }))
  )
  pairs.sort((a, b) => a.d - b.d)
  const out: number[] = values.map(() => -1)
  const used = new Set<number>()
  for (const p of pairs) {
    if (out[p.v] !== -1 || used.has(p.l)) continue
    if (p.d > 90) return null
    out[p.v] = p.l
    used.add(p.l)
  }
  return out.every((l) => l >= 0) ? out : null
}

function unitOf(values: Chunk[], words: string): string {
  if (values.length && values.filter((v) => v.pct).length * 2 >= values.length) return '%'
  if (/\bchf\b|\bfr\./i.test(words)) return 'CHF'
  return ''
}

/** Rows: label and values on one line, values put into columns by position, header names them. */
function readRows(values: Chunk[], texts: Chunk[]): { labels: string[]; series: ChartSeries[] } | null {
  const rows: { label: string; vals: Chunk[]; y0: number }[] = []
  for (const v of values) {
    const row = rows.find((r) => r.vals.some((o) => overlapY(o, v) > 0.5))
    if (row) row.vals.push(v)
    else rows.push({ label: '', vals: [v], y0: v.y0 })
  }
  const used = new Set<Chunk>()
  let withLabel = 0
  for (const r of rows) {
    const firstX = Math.min(...r.vals.map((v) => v.x0))
    const left = texts
      .filter((t) => t.x1 <= firstX + 2 && r.vals.some((v) => overlapY(t, v) > 0.5))
      .sort((a, b) => a.x0 - b.x0)
    if (left.length) withLabel++
    left.forEach((t) => used.add(t))
    r.label = left.map((t) => t.text).join(' ')
    r.vals.sort((a, b) => a.x0 - b.x0)
  }
  if (rows.length < 2 || withLabel < rows.length * 0.7) return null
  rows.sort((a, b) => a.y0 - b.y0)
  // One value per row (bars end where their value is): a single series, wherever the numbers stand.
  if (rows.every((r) => r.vals.length === 1))
    return {
      labels: rows.map((r) => r.label),
      series: [{ name: '', values: rows.map((r) => (r.vals[0] as Chunk).num) }]
    }
  // Columns: value positions across all rows, by overlap of their horizontal extent.
  const cols: { x0: number; x1: number }[] = []
  for (const v of [...values].sort((a, b) => a.x0 - b.x0)) {
    const c = cols.find((k) => v.x0 <= k.x1 + 2 && v.x1 >= k.x0 - 2)
    if (c) {
      c.x0 = Math.min(c.x0, v.x0)
      c.x1 = Math.max(c.x1, v.x1)
    } else cols.push({ x0: v.x0, x1: v.x1 })
  }
  cols.sort((a, b) => a.x0 - b.x0)
  const top = Math.min(...rows.map((r) => r.y0))
  const header = texts.filter((t) => !used.has(t) && t.y1 <= top + 2)
  const series: ChartSeries[] = cols.map((col) => {
    const name = header.filter((t) => t.x0 <= col.x1 + 8 && t.x1 >= col.x0 - 8).sort((a, b) => b.y1 - a.y1)[0]
    return { name: name ? name.text : '', values: [] }
  })
  for (const r of rows)
    cols.forEach((col, k) => {
      const v = r.vals.find((x) => x.x0 <= col.x1 + 2 && x.x1 >= col.x0 - 2)
      ;(series[k] as ChartSeries).values.push(v ? v.num : null)
    })
  return { labels: rows.map((r) => r.label), series }
}

/** Category labels in one row below the values; each value goes to the label nearest beneath it. */
function readAxis(
  values: Chunk[],
  texts: Chunk[]
): { labels: string[]; series: ChartSeries[]; rest: Chunk[] } | null {
  const lowest = Math.max(...values.map((v) => v.y1))
  const below = texts.filter((t) => t.y0 >= lowest - 2)
  if (below.length < 2) return null
  // The row of labels: the chunks sharing a line with most others among those below.
  const row = below
    .map((t) => below.filter((o) => overlapY(o, t) > 0.4))
    .sort((a, b) => b.length - a.length)[0] as Chunk[]
  if (row.length < 2) return null
  const labels = [...row].sort((a, b) => a.x0 - b.x0)
  const groups: Chunk[][] = labels.map(() => [])
  const spacing = (labels[labels.length - 1] as Chunk).x1 - (labels[0] as Chunk).x0
  const tol = spacing / labels.length / 1.6
  for (const v of values) {
    let best = -1,
      bd = Infinity
    labels.forEach((l, i) => {
      const d = Math.abs(midX(l) - midX(v))
      if (d < bd) {
        bd = d
        best = i
      }
    })
    if (best < 0 || bd > tol + (labels[best] as Chunk).x1 - (labels[best] as Chunk).x0) return null
    ;(groups[best] as Chunk[]).push(v)
  }
  const n = Math.max(...groups.map((g) => g.length))
  if (groups.some((g) => g.length === 0) && n === 1) return null
  const series: ChartSeries[] = Array.from({ length: n }, () => ({ name: '', values: [] }))
  for (const g of groups) {
    g.sort((a, b) => a.x0 - b.x0)
    series.forEach((s, k) => s.values.push(g[k] ? (g[k] as Chunk).num : null))
  }
  return { labels: labels.map((l) => l.text), series, rest: texts.filter((t) => !row.includes(t)) }
}

const readingOrder = (a: Chunk, b: Chunk) => (overlapY(a, b) > 0.5 ? a.x0 - b.x0 : a.y0 - b.y0)

/** Labels, values, title, unit and source from the words found in a chart or table. */
export function readChartWords(words: OcrWord[], colorAt?: ColorAt): ReadChart | null {
  const chunks = chunksOf(cleanWords(words))
  const axis = axisChunks(chunks)
  let values = chunks.filter((c) => c.num !== null && !axis.has(c))
  if (!values.length) return null
  let texts = chunks.filter((c) => c.num === null)
  const allText = chunks.map((c) => c.text).join(' ')

  const sourceChunk = texts.find((t) => /^(quelle|source|daten)\b/i.test(t.text))
  const source = sourceChunk ? sourceChunk.text.replace(/^(quelle|source|daten)\s*:?\s*/i, '') : ''
  texts = texts.filter((t) => t !== sourceChunk)

  // Title: the widest text above every value, at least two words.
  const width = Math.max(...chunks.map((c) => c.x1)) - Math.min(...chunks.map((c) => c.x0))
  const topValue = Math.min(...values.map((v) => v.y0), ...[...axis].map((a) => a.y0))
  const titleChunk = texts
    .filter((t) => t.y1 <= topValue && t.text.includes(' ') && t.x1 - t.x0 > width * 0.25)
    .sort((a, b) => a.y0 - b.y0)[0]
  const title = titleChunk ? titleChunk.text : ''
  texts = texts.filter((t) => t !== titleChunk)
  const unit = unitOf(values, allText)
  const base = { title, unit, source }

  const rows = readRows(values, texts)
  if (rows) return { ...base, ...rows, type: rows.series.length === 1 ? 'balken' : 'saeulen', how: 'zeilen' }

  values = [...values].sort((a, b) => a.x0 - b.x0)
  const ax = readAxis(values, texts)
  if (ax) {
    // Several values per label: the series are named by a legend with as many entries.
    const legend = ax.rest.filter((t) => t.y0 >= topValue || t.x0 >= Math.max(...values.map((v) => v.x1)))
    if (ax.series.length > 1 && legend.length === ax.series.length)
      [...legend].sort(readingOrder).forEach((t, k) => ((ax.series[k] as ChartSeries).name = t.text))
    return { ...base, labels: ax.labels, series: ax.series, type: 'saeulen', how: 'achse' }
  }

  const legend = [...texts].sort(readingOrder)
  if (legend.length === values.length) {
    const byColor = colorAt ? pairByColor(values, legend, colorAt) : null
    const order = byColor ?? values.map((_, i) => i)
    return {
      ...base,
      labels: order.map((l) => (legend[l] as Chunk).text),
      series: [{ name: '', values: values.map((v) => v.num) }],
      type: 'saeulen',
      how: byColor ? 'legende' : 'reihenfolge'
    }
  }
  return {
    ...base,
    labels: values.map((_, i) => (legend[i] ? (legend[i] as Chunk).text : '')),
    series: [{ name: '', values: values.map((v) => v.num) }],
    type: null,
    how: 'reihenfolge'
  }
}

/** Status line for the editor: how the values were paired, and that they need checking. */
export function readStatus(r: ReadChart, from: string): string {
  const n = r.labels.length
  const how: Record<ReadHow, string> = {
    zeilen: 'Beschriftung und Wert je Zeile',
    achse: 'Beschriftungen unter den Werten',
    legende: 'Legende über die Farben zugeordnet',
    reihenfolge:
      'Werte von links nach rechts, Beschriftungen der Reihe nach. Die Zuordnung bitte genau prüfen'
  }
  return (
    n +
    (n === 1 ? ' Wert' : ' Werte') +
    ' aus «' +
    from +
    '» gelesen (' +
    how[r.how] +
    '). Prüfe Zahlen und Beschriftungen mit der Vorlage, bevor die Grafik online geht.'
  )
}

// ——— Spreadsheets ———

/** Rows of a CSV, with its delimiter (tab, semicolon or comma) found in the first line, quotes respected. */
export function csvRows(text: string): string[][] {
  const src = String(text || '').replace(/^﻿/, '')
  // The delimiter that splits the first lines most often (a title line above the table has none).
  const head = src.split(/\r?\n/).slice(0, 8)
  const count = (ch: string) => Math.max(...head.map((l) => l.replace(/"[^"]*"/g, '').split(ch).length - 1))
  const delim = ['\t', ';', ','].sort((a, b) => count(b) - count(a))[0] as string
  const rows: string[][] = []
  let row: string[] = [],
    cell = '',
    quoted = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i] as string
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"' && cell === '') quoted = true
    else if (ch === delim) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c.trim()))
}

/**
 * Rows of a sheet as text for `parseTable` (tab-separated), a title (a first row with one text cell
 * above the table, «Wohnbevölkerung nach Quartier, 2024») and «%» when the values are percent.
 */
export function rowsToImport(rows: string[][]): { title: string; text: string; unit: string } {
  const clean = rows.map((r) => r.map((c) => String(c ?? '').trim())).filter((r) => r.some((c) => c))
  let title = ''
  const first = clean[0]
  if (first) {
    const filled = first.filter((c) => c)
    if (filled.length === 1 && chunkNumber(filled[0] as string).num === null && clean.length > 2) {
      title = filled[0] as string
      clean.shift()
    }
  }
  // Leading empty columns (a table that starts at B3) are dropped.
  const lead = Math.min(...clean.map((r) => r.findIndex((c) => c !== '')).filter((i) => i >= 0))
  const text = clean.map((r) => r.slice(Number.isFinite(lead) ? lead : 0).join('\t')).join('\n')
  // Percent cells («49.8 %», as Excel shows them) make the unit.
  const nums = clean.flatMap((r) => r.slice(1)).filter((c) => chunkNumber(c).num !== null)
  const unit = nums.length && nums.filter((c) => /%\s*$/.test(c)).length * 2 > nums.length ? '%' : ''
  return { title, text, unit }
}
