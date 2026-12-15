// «Grafik & Statistik»: charts in the Rasterfilm look, for the web first and for social as well.
// Data is typed or pasted (from Excel, a CSV, a list «Basel 12»), or read from an uploaded
// picture or PDF by Claude in the backend (`POST /carousel/chart`), which fills the same form.
// Everything here is pure except `drawChart`, which only paints on the canvas it is given.

import { drawLogo, fitText, wrapLines } from './engine'

export type ChartType = 'balken' | 'saeulen' | 'linie' | 'kreis' | 'punkte' | 'zahl'

export const CHART_TYPES: { id: ChartType; label: string; hint: string }[] = [
  { id: 'balken', label: 'Balken', hint: 'Rangliste, lange Beschriftungen' },
  { id: 'saeulen', label: 'Säulen', hint: 'wenige Werte, Jahre, Vergleich' },
  { id: 'linie', label: 'Linie', hint: 'Verlauf über die Zeit' },
  { id: 'kreis', label: 'Ring', hint: 'Anteile an einem Ganzen' },
  { id: 'punkte', label: 'Punkteraster', hint: '100 Punkte, «jede*r Fünfte»' },
  { id: 'zahl', label: 'Grosse Zahl', hint: 'eine Zahl, die zählt' }
]

export type ChartFormatId = 'web' | 'web32' | 'social' | 'post34' | 'quadrat' | 'story'

export const CHART_FORMATS: { id: ChartFormatId; label: string; w: number; h: number }[] = [
  { id: 'web', label: 'Web 16:10', w: 1600, h: 1000 },
  { id: 'web32', label: 'Web 3:2', w: 1800, h: 1200 },
  { id: 'social', label: 'Post 4:5', w: 1080, h: 1350 },
  { id: 'post34', label: 'Post 3:4', w: 1080, h: 1440 },
  { id: 'quadrat', label: 'Quadrat 1:1', w: 1080, h: 1080 },
  { id: 'story', label: 'Story 9:16', w: 1080, h: 1920 }
]

export type ChartBg = 'papier' | 'weiss' | 'dunkel'

export const CHART_BGS: { id: ChartBg; label: string }[] = [
  { id: 'papier', label: 'Papier' },
  { id: 'weiss', label: 'Weiss' },
  { id: 'dunkel', label: 'Dunkel' }
]

export interface ChartSeries {
  name: string
  values: (number | null)[]
}

export interface ChartTable {
  labels: string[]
  series: ChartSeries[]
}

export interface Chart extends ChartTable {
  type: ChartType
  title: string
  subtitle: string
  unit: string
  source: string
  /** Highlighted categories (drawn rows) with their colour; the rest is drawn in the main colour. */
  marks: ChartMark[]
}

/** Colours a category can be highlighted in, all from the CI: accent (pink), dark, light. */
export type MarkColor = 'akzent' | 'dunkel' | 'hell'

export interface ChartMark {
  i: number
  color: MarkColor
}

export const MARK_COLORS: { id: MarkColor; label: string }[] = [
  { id: 'akzent', label: 'Pink' },
  { id: 'dunkel', label: 'Schwarz' },
  { id: 'hell', label: 'Hell' }
]

/** The mark of category i, or null. */
export function markOf(c: Pick<Chart, 'marks'>, i: number): MarkColor | null {
  const m = (c.marks || []).find((x) => x.i === i)
  return m ? m.color : null
}

/** Next colour of a row's ★: off → Pink → Schwarz → Hell → off. */
export function cycleMark(marks: ChartMark[], i: number): ChartMark[] {
  const cur = marks.find((m) => m.i === i)
  const rest = marks.filter((m) => m.i !== i)
  if (!cur) return [...rest, { i, color: 'akzent' as MarkColor }].sort((a, b) => a.i - b.i)
  const k = MARK_COLORS.findIndex((x) => x.id === cur.color)
  const next = MARK_COLORS[k + 1]
  return next ? [...rest, { i, color: next.id }].sort((a, b) => a.i - b.i) : rest
}

/** Marks after a row moved (from → to) or was removed (to = -1): each stays with its row. */
export function followMarks(marks: ChartMark[], from: number, to: number): ChartMark[] {
  return marks
    .map((m) => ({ ...m, i: followRow(m.i, from, to) }))
    .filter((m) => m.i >= 0)
    .sort((a, b) => a.i - b.i)
}

/** Input-row marks mapped to drawn rows (empty rows are not drawn). */
export function drawnMarks(r: RawTable, marks: ChartMark[]): ChartMark[] {
  return marks.map((m) => ({ ...m, i: drawnIndex(r, m.i) })).filter((m) => m.i >= 0)
}

export function newChart(): Chart {
  return {
    type: 'balken',
    title: 'Wo Basel am meisten Velo fährt',
    subtitle: 'Anteil Velo an allen Wegen, in Prozent',
    unit: '%',
    source: 'Beispieldaten',
    marks: [],
    ...parseTable('Kleinbasel\t24\nGrossbasel Ost\t19\nGrossbasel West\t17\nRiehen\t11\nBettingen\t4')
  }
}

const THOUSANDS = /[’'‘`´\s  ]/g

/**
 * A number as people type it in Switzerland and elsewhere: «1’234.5», «1'234,5», «12 %»,
 * «CHF 12.50», «−3», «1.234.567». A single comma is a decimal comma; with both marks the
 * last one is the decimal mark. Null when there is no number.
 */
export function parseNumber(raw: string): number | null {
  let s = String(raw).replace(/[−–]/g, '-')
  const m = s.match(/-?[\d’'‘`´\s  .,]*\d[\d’'‘`´\s  .,]*/)
  if (!m) return null
  s = m[0].replace(THOUSANDS, '')
  const neg = s.startsWith('-')
  s = s.replace(/-/g, '').replace(/[.,]+$/, '')
  const lastDot = s.lastIndexOf('.'),
    lastComma = s.lastIndexOf(',')
  if (lastDot >= 0 && lastComma >= 0) {
    const dec = lastDot > lastComma ? '.' : ','
    const other = dec === '.' ? ',' : '.'
    s = s.split(other).join('').replace(dec, '.')
  } else if (lastComma >= 0) {
    s = (s.match(/,/g) || []).length > 1 ? s.replace(/,/g, '') : s.replace(',', '.')
  } else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '')
  const n = Number(s)
  if (!Number.isFinite(n) || s === '') return null
  return neg ? -n : n
}

function splitRow(line: string): string[] {
  if (line.includes('\t')) return line.split('\t')
  if (line.includes(';')) return line.split(';')
  if (line.includes('|')) return line.split('|').filter((c, i, a) => c.trim() || (i > 0 && i < a.length - 1))
  // «Basel 12» or «Basel: 12 %»: label, then one or more numbers at the end.
  const m = line.match(/^(.*?)[\s:=]+((?:-?[\d’'.,]+\s*%?\s*)+)$/)
  if (m && m[1] !== undefined && m[2] !== undefined && /\D/.test(m[1].trim() || 'x'))
    return [m[1].replace(/[:=]\s*$/, ''), ...m[2].trim().split(/\s+/)]
  return [line]
}

/**
 * A table from pasted text. Columns by tab (Excel), semicolon, pipe or «Label Wert».
 * The first column holds the labels; a first row without numbers names the series.
 */
export function parseTable(text: string): ChartTable {
  const rows = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/^ +| +$/g, ''))
    .filter((l) => l.trim())
    .map((l) => splitRow(l).map((c) => c.trim()))
  if (!rows.length) return { labels: [], series: [{ name: '', values: [] }] }
  const numeric = (c: string) => parseNumber(c) !== null && !/[a-z]{3,}/i.test(c.replace(/chf|fr\./gi, ''))
  let header: string[] | null = null
  const first = rows[0] ?? []
  if (first.length > 1 && first.slice(1).every((c) => !numeric(c))) {
    header = first
    rows.shift()
  }
  const width = Math.max(2, ...rows.map((r) => r.length), header ? header.length : 0)
  const n = width - 1
  const labels: string[] = []
  const series: ChartSeries[] = Array.from({ length: n }, (_, k) => ({
    name: header ? (header[k + 1] ?? '') : '',
    values: []
  }))
  for (const r of rows) {
    // A row that is only a number gets an empty label.
    const onlyNumber = r.length === 1 && numeric(r[0] ?? '')
    const cells = onlyNumber ? ['', ...r] : r
    const vals = cells.slice(1).map((c) => parseNumber(c))
    if (!vals.some((v) => v !== null)) continue
    labels.push(cells[0] ?? '')
    series.forEach((s, k) => s.values.push(vals[k] ?? null))
  }
  const used = series.filter((s) => s.values.some((v) => v !== null))
  return { labels, series: used.length ? used : [{ name: '', values: [] }] }
}

/** The table back as text for the form: tab-separated, header row when the series have names. */
export function tableText(t: ChartTable): string {
  const head =
    t.series.length > 1 || (t.series[0] && t.series[0].name)
      ? ['', ...t.series.map((s) => s.name)].join('\t') + '\n'
      : ''
  return (
    head +
    t.labels
      .map((l, i) => [l, ...t.series.map((s) => (s.values[i] == null ? '' : String(s.values[i])))].join('\t'))
      .join('\n')
  )
}

/** Decimals the data itself uses, at most two. */
export function decimalsOf(values: (number | null)[]): number {
  let d = 0
  for (const v of values) {
    if (v == null) continue
    const s = String(v)
    const i = s.indexOf('.')
    if (i >= 0) d = Math.max(d, s.length - i - 1)
  }
  return Math.min(2, d)
}

/**
 * Swiss number format: «12’345», decimal comma «0,9» (Bundeskanzlei); `mark` '.' for francs.
 */
export function formatNumber(n: number, decimals = 0, mark = ','): string {
  const neg = n < 0
  const fixed = Math.abs(n).toFixed(decimals)
  const [int = '0', frac] = fixed.split('.')
  const grouped = int.length > 4 ? int.replace(/\B(?=(\d{3})+(?!\d))/g, '’') : int
  return (neg ? '−' : '') + grouped + (frac ? mark + frac : '')
}

const PREFIX_UNITS = /^(chf|fr\.?|€|eur|\$|usd)$/i

/** A value with its unit: «24%», «CHF 1’200.50», «3,5 Mio.», «12 km». */
export function formatValue(n: number, unit: string, decimals = 0): string {
  const u = unit.trim()
  if (PREFIX_UNITS.test(u)) return u + ' ' + formatNumber(n, decimals, '.')
  const num = formatNumber(n, decimals)
  if (!u) return num
  if (u === '%' || u === '‰') return num + u
  return num + ' ' + u
}

export interface Scale {
  lo: number
  hi: number
  step: number
  ticks: number[]
}

/** A scale that starts at zero (or below for negative data) with round ticks. */
export function niceScale(values: (number | null)[], count = 4): Scale {
  const vs = values.filter((v): v is number => v != null)
  let lo = Math.min(0, ...vs),
    hi = Math.max(0, ...vs)
  if (lo === hi) hi = lo + 1
  const raw = (hi - lo) / count
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const f = raw / mag
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag
  lo = Math.floor(lo / step + 1e-9) * step
  hi = Math.ceil(hi / step - 1e-9) * step
  const ticks: number[] = []
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v / step) * step)
  return { lo, hi, step, ticks }
}

/**
 * Whole numbers that add up to `total` in proportion to the values (largest remainder),
 * for the ring labels in percent and the 100 dots of the dot grid.
 */
export function shares(values: (number | null)[], total = 100): number[] {
  const vs = values.map((v) => (v != null && v > 0 ? v : 0))
  const sum = vs.reduce((a, b) => a + b, 0)
  if (sum <= 0) return vs.map(() => 0)
  const exact = vs.map((v) => (v / sum) * total)
  const out = exact.map(Math.floor)
  let rest = total - out.reduce((a, b) => a + b, 0)
  const order = exact.map((e, i) => [e - Math.floor(e), i] as const).sort((a, b) => b[0] - a[0])
  for (const [, i] of order) {
    if (rest <= 0) break
    out[i] = (out[i] ?? 0) + 1
    rest--
  }
  return out
}

/** Notes for the editor where the chosen form does not fit the data. Empty when all is well. */
export function chartWarnings(c: Chart): string[] {
  const w: string[] = []
  const s0 = c.series[0]
  const vals = s0 ? s0.values.filter((v): v is number => v != null) : []
  if (!vals.length) return ['Es fehlen Zahlen. Eine Zeile pro Wert, z. B. «Basel 12».']
  if ((c.type === 'kreis' || c.type === 'punkte') && vals.some((v) => v < 0))
    w.push('Anteile können nicht negativ sein. Nimm Balken oder Säulen.')
  if ((c.type === 'kreis' || c.type === 'punkte') && c.series.length > 1)
    w.push('Ring und Punkteraster zeigen nur die erste Zahlenreihe.')
  if (c.type === 'kreis' && c.labels.length > 6)
    w.push('Mehr als sechs Anteile liest im Ring niemand mehr. Nimm Balken.')
  if (c.type === 'kreis' && c.unit.trim() === '%') {
    const sum = vals.reduce((a, b) => a + b, 0)
    if (Math.abs(sum - 100) > 1.5) w.push(`Die Anteile ergeben ${formatNumber(sum, 1)} %, nicht 100 %.`)
  }
  if (c.type === 'saeulen' && c.labels.length * c.series.length > 16)
    w.push('Sehr viele Säulen. Für einen Verlauf passt die Linie besser.')
  if (c.type === 'linie' && c.labels.length < 3) w.push('Eine Linie braucht mindestens drei Zeitpunkte.')
  if (c.type === 'balken' && c.labels.length > 15)
    w.push('Mehr als 15 Balken werden eng. Zeige die wichtigsten.')
  if (!c.source.trim()) w.push('Eine Quelle fehlt.')
  return w
}

const TYPE_NAMES: Record<ChartType, string> = {
  balken: 'Balkendiagramm',
  saeulen: 'Säulendiagramm',
  linie: 'Liniendiagramm',
  kreis: 'Ringdiagramm',
  punkte: 'Punkteraster aus 100 Punkten',
  zahl: 'Grafik mit einer grossen Zahl'
}

/** Alt text: form, title, every value, source. */
export function chartAlt(c: Chart): string {
  const parts = [TYPE_NAMES[c.type] + (c.title.trim() ? ': ' + c.title.trim() : '') + '.']
  if (c.subtitle.trim()) parts.push(c.subtitle.trim() + '.')
  const multi = c.series.length > 1
  const d = decimalsOf(c.series.flatMap((s) => s.values))
  for (const s of c.type === 'kreis' || c.type === 'punkte' ? c.series.slice(0, 1) : c.series) {
    const items = c.labels
      .map((l, i) => {
        const v = s.values[i]
        return v == null ? '' : (l ? l + ': ' : '') + formatValue(v, c.unit, d)
      })
      .filter(Boolean)
    if (items.length) parts.push((multi && s.name ? s.name + ' – ' : '') + items.join(', ') + '.')
  }
  if (c.source.trim()) parts.push('Quelle: ' + c.source.trim() + '.')
  return parts.join(' ')
}

export function chartFileName(c: Chart, format: ChartFormatId): string {
  const slug =
    c.title
      .toLowerCase()
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 50) || 'grafik'
  return `grafik-${slug}-${format}.png`
}

// ---------------------------------------------------------------- drawing

export interface ChartPalette {
  bg: string
  text: string
  /** Muted text and axis lines. */
  mute: string
  /** Bars and dots of ordinary categories. */
  main: string
  /** Highlighted category, second series. */
  accent: string
  /** Third series, empty share of the ring. */
  soft: string
}

export function chartPalette(bg: ChartBg, ink1: string, ink2: string, paper: string): ChartPalette {
  if (bg === 'dunkel')
    return {
      bg: ink1,
      text: '#FFFFFF',
      mute: 'rgba(255,255,255,0.62)',
      main: paper,
      accent: ink2,
      soft: mix(paper, ink1, 0.5)
    }
  return {
    bg: bg === 'weiss' ? '#FFFFFF' : paper,
    text: '#1A1A1A',
    mute: 'rgba(26,26,26,0.58)',
    main: ink1,
    accent: ink2,
    soft: mix(ink1, bg === 'weiss' ? '#FFFFFF' : paper, 0.55)
  }
}

/** The colour of a mark in a palette. */
export function markColor(p: ChartPalette, m: MarkColor): string {
  return m === 'akzent' ? p.accent : m === 'dunkel' ? (p.text === '#FFFFFF' ? '#FFFFFF' : '#1A1A1A') : p.soft
}

function mix(a: string, b: string, t: number): string {
  const p = (h: string) => {
    const x = h.replace('#', '')
    return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16) || 0)
  }
  const A = p(a),
    B = p(b)
  return (
    '#' +
    A.map((v, i) =>
      Math.round(v + ((B[i] ?? 0) - v) * t)
        .toString(16)
        .padStart(2, '0')
    ).join('')
  )
}

export interface ChartDraw {
  pal: ChartPalette
  /** Raster dot cell in px at 1000 px reference height; scaled to the canvas. */
  cell: number
  logo: boolean
}

type Ctx = CanvasRenderingContext2D

const font = (ctx: Ctx, weight: number, size: number) => {
  ctx.font = `${weight} ${Math.round(size)}px Roboto, sans-serif`
}

function dot(ctx: Ctx, x: number, y: number, r: number) {
  if (r < 0.5) return
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

/**
 * A bar as a raster: dots on a grid, small at the base and growing to touching at the end,
 * the Rasterfilm gradient. `dir` is the direction the bar grows in.
 */
export function rasterBar(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  cell: number,
  color: string,
  dir: 'right' | 'up' | 'left' | 'down',
  solid: boolean
) {
  if (w <= 0 || h <= 0) return
  ctx.fillStyle = color
  if (solid) {
    ctx.fillRect(x, y, w, h)
    return
  }
  const cols = Math.max(1, Math.round(w / cell)),
    rows = Math.max(1, Math.round(h / cell))
  const cw = w / cols,
    ch = h / rows,
    c = Math.min(cw, ch)
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const t =
        dir === 'right'
          ? cols > 1
            ? i / (cols - 1)
            : 1
          : dir === 'left'
            ? cols > 1
              ? 1 - i / (cols - 1)
              : 1
            : dir === 'up'
              ? rows > 1
                ? 1 - j / (rows - 1)
                : 1
              : rows > 1
                ? j / (rows - 1)
                : 1
      dot(ctx, x + (i + 0.5) * cw, y + (j + 0.5) * ch, (c / 2) * (0.42 + 0.68 * t))
    }
}

function ellipsize(ctx: Ctx, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text
  let t = text
  while (t.length > 1 && ctx.measureText(t + ' …').width > maxW) t = t.slice(0, -1)
  return t.trimEnd() + ' …'
}

function seriesColor(p: ChartPalette, k: number): string {
  return [p.main, p.accent, p.soft][k % 3] ?? p.main
}

function legend(ctx: Ctx, c: Chart, p: ChartPalette, x: number, y: number, maxW: number, s: number): number {
  if (c.series.length < 2) return 0
  font(ctx, 600, 24 * s)
  let cx = x
  const h = 34 * s
  c.series.forEach((se, k) => {
    const t = se.name || `Reihe ${k + 1}`,
      w = ctx.measureText(t).width + 40 * s
    if (cx + w > x + maxW && cx > x) return
    ctx.fillStyle = seriesColor(p, k)
    ctx.fillRect(cx, y + h / 2 - 9 * s, 18 * s, 18 * s)
    ctx.fillStyle = p.text
    ctx.textBaseline = 'middle'
    ctx.fillText(t, cx + 26 * s, y + h / 2)
    ctx.textBaseline = 'alphabetic'
    cx += w + 16 * s
  })
  return h + 14 * s
}

/** Draws the chart at W × H: title, subtitle, the chart in the raster look, source and logo. */
export function drawChart(ctx: Ctx, c: Chart, d: ChartDraw, W: number, H: number) {
  const p = d.pal
  const s = Math.min(W, H * 1.25) / 1250
  const pad = Math.round(64 * s * (W > H ? 1.15 : 1))
  const cell = Math.max(4, d.cell * 2.2 * s)
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = p.bg
  ctx.fillRect(0, 0, W, H)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  // Story: keep out of Instagram's bars (top 250, bottom 340 of 1920), the background fills all.
  const story = H / W > 1.7
  const T = story ? Math.round((250 / 1920) * H) : 0,
    Bt = story ? Math.round((340 / 1920) * H) : 0

  // Head
  let y = pad + T
  const logoS = d.logo ? Math.round(78 * s) : 0
  const headW = W - pad * 2 - (logoS ? logoS + 24 * s : 0)
  if (c.title.trim()) {
    const lh = 1.12
    const f = fitText(
      ctx,
      c.title.trim(),
      '900',
      headW,
      H * 0.2,
      Math.round(68 * s),
      Math.round(36 * s),
      lh
    ) as {
      size: number
      lines: string[]
    }
    ctx.fillStyle = p.text
    f.lines.forEach((l, i) => ctx.fillText(l, pad, y + f.size * (0.86 + i * lh)))
    y += f.lines.length * f.size * lh + 12 * s
  }
  if (c.subtitle.trim()) {
    font(ctx, 500, 30 * s)
    ctx.fillStyle = p.mute
    const lines = (wrapLines(ctx, c.subtitle.trim(), headW) as string[]).slice(0, 2)
    lines.forEach((l, i) => ctx.fillText(l, pad, y + 30 * s * (0.86 + i * 1.25)))
    y += lines.length * 30 * s * 1.25 + 8 * s
  }
  if (logoS) drawLogo(ctx, W - pad - logoS, T + pad - 6 * s, logoS, '#000000', '#FFFFFF')
  y += 28 * s
  y += legend(ctx, c, p, pad, y, W - pad * 2, s)

  // Foot
  const footH = 52 * s
  const foot = [c.source.trim() ? 'Quelle: ' + c.source.trim() : '', 'Grafik: Bajour']
    .filter(Boolean)
    .join(' · ')
  font(ctx, 500, 22 * s)
  ctx.fillStyle = p.mute
  ctx.fillText(ellipsize(ctx, foot, W - pad * 2), pad, H - Bt - pad + 8 * s)

  const box = { x: pad, y, w: W - pad * 2, h: H - Bt - pad - footH - y }
  if (box.h < 80 * s) return
  const parts = { ctx, c, p, s, cell, box }
  if (c.type === 'balken') drawBars(parts)
  else if (c.type === 'saeulen') drawColumns(parts)
  else if (c.type === 'linie') drawLine(parts)
  else if (c.type === 'kreis') drawRing(parts)
  else if (c.type === 'punkte') drawDotGrid(parts)
  else drawBigNumber(parts)
}

interface Parts {
  ctx: Ctx
  c: Chart
  p: ChartPalette
  s: number
  cell: number
  box: { x: number; y: number; w: number; h: number }
}

function drawBars({ ctx, c, p, s, cell, box }: Parts) {
  const n = c.labels.length,
    k = c.series.length
  if (!n) return
  const all = c.series.flatMap((se) => se.values)
  const sc = niceScale(all)
  const dec = decimalsOf(all)
  const rowH = box.h / n
  const labelSize = Math.max(16 * s, Math.min(30 * s, rowH * 0.34))
  font(ctx, 600, labelSize)
  const labelW = Math.min(box.w * 0.36, Math.max(...c.labels.map((l) => ctx.measureText(l).width)) + 24 * s)
  const valSize = labelSize * 0.95
  font(ctx, 800, valSize)
  const valW =
    Math.max(...all.map((v) => (v == null ? 0 : ctx.measureText(formatValue(v, c.unit, dec)).width))) + 18 * s
  const x0 = box.x + labelW,
    w = box.w - labelW - valW
  const zero = x0 + ((0 - sc.lo) / (sc.hi - sc.lo)) * w
  const barH = Math.min(rowH * 0.7, 120 * s)
  for (let i = 0; i < n; i++) {
    const cy = box.y + rowH * (i + 0.5)
    font(ctx, 600, labelSize)
    ctx.fillStyle = p.text
    ctx.textBaseline = 'middle'
    ctx.fillText(ellipsize(ctx, c.labels[i] ?? '', labelW - 20 * s), box.x, cy)
    for (let j = 0; j < k; j++) {
      const v = c.series[j]?.values[i]
      if (v == null) continue
      const bh = barH / k,
        by = cy - barH / 2 + j * bh
      const xv = x0 + ((v - sc.lo) / (sc.hi - sc.lo)) * w
      const mk = k === 1 ? markOf(c, i) : null
      const hl = !!mk
      const col = k > 1 ? seriesColor(p, j) : mk ? markColor(p, mk) : p.main
      rasterBar(
        ctx,
        Math.min(zero, xv),
        by + bh * 0.06,
        Math.abs(xv - zero),
        bh * 0.88,
        cell,
        col,
        v < 0 ? 'left' : 'right',
        hl
      )
      font(ctx, 800, k > 1 ? valSize * 0.8 : valSize)
      ctx.fillStyle = mk && mk !== 'hell' ? markColor(p, mk) : p.text
      const t = formatValue(v, c.unit, dec)
      if (v < 0) {
        ctx.textAlign = 'right'
        ctx.fillText(t, xv - 10 * s, by + bh / 2)
        ctx.textAlign = 'left'
      } else ctx.fillText(t, xv + 10 * s, by + bh / 2)
    }
    ctx.textBaseline = 'alphabetic'
  }
  if (sc.lo < 0) {
    ctx.fillStyle = p.mute
    ctx.fillRect(zero - 1 * s, box.y, 2 * s, box.h)
  }
}

function drawColumns({ ctx, c, p, s, cell, box }: Parts) {
  const n = c.labels.length,
    k = c.series.length
  if (!n) return
  const all = c.series.flatMap((se) => se.values)
  const sc = niceScale(all)
  const dec = decimalsOf(all)
  const colW = box.w / n
  const labelSize = Math.max(15 * s, Math.min(28 * s, colW * 0.22))
  font(ctx, 600, labelSize)
  const rotate = c.labels.some((l) => ctx.measureText(l).width > colW * 0.95)
  const labelH = rotate
    ? Math.min(box.h * 0.3, Math.max(...c.labels.map((l) => ctx.measureText(l).width)) * 0.72 + 20 * s)
    : labelSize * 2
  const valSize = Math.min(labelSize * 1.05, 30 * s)
  const top = box.y + valSize * 1.6,
    bottom = box.y + box.h - labelH
  const h = bottom - top
  const zero = bottom - ((0 - sc.lo) / (sc.hi - sc.lo)) * h
  const groupW = Math.min(colW * 0.74, 200 * s * k)
  for (let i = 0; i < n; i++) {
    const cx = box.x + colW * (i + 0.5)
    for (let j = 0; j < k; j++) {
      const v = c.series[j]?.values[i]
      if (v == null) continue
      const bw = groupW / k,
        bx = cx - groupW / 2 + j * bw
      const yv = bottom - ((v - sc.lo) / (sc.hi - sc.lo)) * h
      const mk = k === 1 ? markOf(c, i) : null
      const hl = !!mk
      const col = k > 1 ? seriesColor(p, j) : mk ? markColor(p, mk) : p.main
      rasterBar(
        ctx,
        bx + bw * 0.06,
        Math.min(zero, yv),
        bw * 0.88,
        Math.abs(zero - yv),
        cell,
        col,
        v < 0 ? 'down' : 'up',
        hl
      )
      font(ctx, 800, k > 1 ? valSize * 0.75 : valSize)
      ctx.fillStyle = mk && mk !== 'hell' ? markColor(p, mk) : p.text
      ctx.textAlign = 'center'
      ctx.fillText(formatValue(v, c.unit, dec), bx + bw / 2, v < 0 ? yv + valSize * 1.1 : yv - valSize * 0.45)
      ctx.textAlign = 'left'
    }
    font(ctx, 600, labelSize)
    ctx.fillStyle = p.text
    const l = c.labels[i] ?? ''
    if (rotate) {
      ctx.save()
      ctx.translate(cx, bottom + 14 * s)
      ctx.rotate(-Math.PI / 4)
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(ellipsize(ctx, l, labelH * 1.3), 0, 0)
      ctx.restore()
    } else {
      ctx.textAlign = 'center'
      ctx.fillText(l, cx, bottom + labelSize * 1.35)
      ctx.textAlign = 'left'
    }
  }
  ctx.fillStyle = p.mute
  ctx.fillRect(box.x, zero - 1 * s, box.w, 2 * s)
}

function drawLine({ ctx, c, p, s, cell, box }: Parts) {
  const n = c.labels.length
  if (!n) return
  const all = c.series.flatMap((se) => se.values)
  const sc = niceScale(all, 4)
  const dec = decimalsOf(all)
  const tickSize = 22 * s
  font(ctx, 500, tickSize)
  const tickW =
    Math.max(...sc.ticks.map((t) => ctx.measureText(formatValue(t, c.unit, decimalsOf([sc.step]))).width)) +
    16 * s
  font(ctx, 800, 28 * s)
  const lastW =
    Math.max(
      ...c.series.map((se) => {
        const v = se.values[n - 1]
        return v == null ? 0 : ctx.measureText(formatValue(v, c.unit, dec)).width
      })
    ) +
    24 * s
  const x0 = box.x + tickW,
    x1 = box.x + box.w - lastW,
    top = box.y + 10 * s,
    bottom = box.y + box.h - tickSize * 2.2
  const X = (i: number) => (n > 1 ? x0 + (i / (n - 1)) * (x1 - x0) : (x0 + x1) / 2)
  const Y = (v: number) => bottom - ((v - sc.lo) / (sc.hi - sc.lo)) * (bottom - top)
  // Grid
  for (const t of sc.ticks) {
    const ty = Y(t)
    ctx.fillStyle = p.mute
    ctx.globalAlpha = t === 0 ? 0.9 : 0.35
    ctx.fillRect(x0, ty - 0.75 * s, x1 - x0, 1.5 * s)
    ctx.globalAlpha = 1
    font(ctx, 500, tickSize)
    ctx.textBaseline = 'middle'
    ctx.fillText(formatValue(t, c.unit, decimalsOf([sc.step])), box.x, ty)
    ctx.textBaseline = 'alphabetic'
  }
  // X labels, thinned out so they do not collide
  font(ctx, 600, tickSize)
  const widest = Math.max(...c.labels.map((l) => ctx.measureText(l).width)) + 20 * s
  const every = Math.max(1, Math.ceil(widest / Math.max(1, (x1 - x0) / Math.max(1, n - 1))))
  ctx.fillStyle = p.text
  ctx.textAlign = 'center'
  for (let i = 0; i < n; i += 1) {
    if (i % every !== 0 && i !== n - 1) continue
    if (i !== n - 1 && n - 1 - i < every && i % every === 0 && i !== 0) continue
    ctx.fillText(c.labels[i] ?? '', X(i), bottom + tickSize * 1.6)
  }
  ctx.textAlign = 'left'
  // Area under a single series: rows of dots growing towards the line
  const one = c.series.length === 1
  c.series.forEach((se, k) => {
    const col = seriesColor(p, k)
    const pts = se.values.map((v, i) => (v == null ? null : ([X(i), Y(v)] as const)))
    if (one) {
      ctx.fillStyle = p.soft
      const zeroY = Y(Math.max(sc.lo, 0))
      for (let gx = x0 + cell / 2; gx < x1; gx += cell) {
        const t = n > 1 ? ((gx - x0) / (x1 - x0)) * (n - 1) : 0
        const a = pts[Math.floor(t)],
          b = pts[Math.min(n - 1, Math.ceil(t))]
        if (!a || !b) continue
        const ly = a[1] + (b[1] - a[1]) * (t - Math.floor(t))
        for (let gy = zeroY - cell / 2; gy > ly + cell * 0.3; gy -= cell) {
          const f = (zeroY - gy) / Math.max(1, zeroY - ly)
          dot(ctx, gx, gy, (cell / 2) * (0.15 + 0.6 * f))
        }
      }
    }
    // The line as a chain of dots
    ctx.fillStyle = col
    const r = Math.max(2.5 * s, cell * 0.36)
    for (let i = 0; i < n - 1; i++) {
      const a = pts[i],
        b = pts[i + 1]
      if (!a || !b) continue
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]),
        steps = Math.max(1, Math.round(len / (r * 2.1)))
      for (let t = 0; t < steps; t++)
        dot(ctx, a[0] + ((b[0] - a[0]) * t) / steps, a[1] + ((b[1] - a[1]) * t) / steps, r)
    }
    pts.forEach((pt, i) => {
      if (!pt) return
      const mk = one ? markOf(c, i) : null
      const hl = !!mk
      const last = i === n - 1
      if (hl || last || n <= 12) {
        ctx.fillStyle = mk ? markColor(p, mk) : col
        dot(ctx, pt[0], pt[1], r * (hl || last ? 2.2 : 1.5))
      }
      if (hl || last) {
        const v = se.values[i] as number
        font(ctx, 800, 28 * s)
        ctx.fillStyle = mk && mk !== 'hell' ? markColor(p, mk) : p.text
        if (last) {
          ctx.textBaseline = 'middle'
          ctx.fillText(formatValue(v, c.unit, dec), pt[0] + r * 3, pt[1])
          ctx.textBaseline = 'alphabetic'
        } else {
          ctx.textAlign = 'center'
          ctx.fillText(formatValue(v, c.unit, dec), pt[0], pt[1] - r * 3.4)
          ctx.textAlign = 'left'
        }
      }
    })
  })
}

function ringColors(p: ChartPalette, n: number, marks: ChartMark[]): string[] {
  const base = [p.main, p.accent, p.soft, mix(p.accent, p.bg, 0.5), mix(p.main, p.bg, 0.78), p.text]
  const marked = (marks || []).filter((m) => m.i >= 0 && m.i < n)
  if (marked.length) {
    // Marked shares take their colour; the others take the colours no mark uses, in turn.
    const used = new Set(marked.map((m) => markColor(p, m.color)))
    // A light pink next to a pink mark would read as marked too.
    if (marked.some((m) => m.color === 'akzent')) used.add(mix(p.accent, p.bg, 0.5))
    const rest = base.filter((c) => !used.has(c))
    let k = 0
    return Array.from({ length: n }, (_, i) => {
      const m = marked.find((x) => x.i === i)
      return m ? markColor(p, m.color) : (rest[k++ % Math.max(1, rest.length)] ?? p.main)
    })
  }
  return Array.from({ length: n }, (_, i) => base[i % base.length] ?? p.main)
}

function legendList(
  ctx: Ctx,
  c: Chart,
  p: ChartPalette,
  s: number,
  colors: string[],
  texts: string[],
  x: number,
  y: number,
  w: number,
  h: number
) {
  const n = texts.length
  const size = Math.max(18 * s, Math.min(34 * s, (h / Math.max(1, n)) * 0.42))
  const lh = Math.min(size * 2.1, h / Math.max(1, n))
  const y0 = y + (h - lh * n) / 2
  texts.forEach((t, i) => {
    const cy = y0 + lh * (i + 0.5)
    ctx.fillStyle = colors[i] ?? p.main
    dot(ctx, x + size * 0.5, cy, size * 0.45)
    font(ctx, 800, size)
    ctx.fillStyle = p.text
    ctx.textBaseline = 'middle'
    const v = t.split('\u0000')
    const val = v[1] ?? ''
    const vw = ctx.measureText(val).width
    ctx.fillText(val, x + size * 1.5, cy)
    font(ctx, 500, size)
    ctx.fillText(ellipsize(ctx, v[0] ?? '', w - size * 2 - vw - 14 * s), x + size * 1.5 + vw + 14 * s, cy)
    ctx.textBaseline = 'alphabetic'
  })
  void c
}

function drawRing({ ctx, c, p, s, cell, box }: Parts) {
  const se = c.series[0]
  if (!se) return
  const vals = se.values.map((v) => (v != null && v > 0 ? v : 0))
  const sum = vals.reduce((a, b) => a + b, 0)
  if (sum <= 0) return
  const pct = shares(vals, 100)
  const colors = ringColors(p, vals.length, c.marks)
  const wide = box.w > box.h * 1.2
  const R = wide ? Math.min(box.h / 2, box.w * 0.27) : Math.min(box.w / 2, box.h * 0.32)
  const cx = wide ? box.x + R : box.x + box.w / 2,
    cy = wide ? box.y + box.h / 2 : box.y + R
  const r0 = R * 0.52
  // Polar grid of dots: each dot takes the colour of the share its angle falls into.
  const ends: number[] = []
  let acc = 0
  for (const v of vals) ends.push((acc += v) / sum)
  const g = Math.max(4, cell * 0.95)
  for (let rr = r0 + g / 2; rr < R; rr += g) {
    const steps = Math.max(12, Math.round((2 * Math.PI * rr) / g))
    for (let t = 0; t < steps; t++) {
      const f = (t + 0.5) / steps
      const i = ends.findIndex((e) => f <= e + 1e-9)
      ctx.fillStyle = colors[i < 0 ? vals.length - 1 : i] ?? p.main
      const a = -Math.PI / 2 + f * Math.PI * 2
      dot(ctx, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, g * 0.46)
    }
  }
  // Centre: the first marked or the largest share
  const first = (c.marks || []).find((m) => m.i >= 0 && m.i < vals.length)
  const main = first ? first.i : vals.indexOf(Math.max(...vals))
  font(ctx, 900, r0 * 0.62)
  ctx.fillStyle = p.text
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText((pct[main] ?? 0) + '%', cx, cy)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const dec = decimalsOf(se.values)
  const texts = c.labels.map((l, i) => {
    const v = se.values[i]
    const shown =
      c.unit.trim() === '%' || !c.unit.trim() ? (pct[i] ?? 0) + '%' : formatValue(v ?? 0, c.unit, dec)
    return l + '\u0000' + shown
  })
  if (wide)
    legendList(ctx, c, p, s, colors, texts, cx + R + 60 * s, box.y, box.x + box.w - (cx + R + 60 * s), box.h)
  else
    legendList(ctx, c, p, s, colors, texts, box.x, cy + R + 30 * s, box.w, box.y + box.h - (cy + R + 30 * s))
}

function drawDotGrid({ ctx, c, p, s, box }: Parts) {
  const se = c.series[0]
  if (!se) return
  const counts = shares(se.values, 100)
  const colors = ringColors(p, counts.length, c.marks)
  const wide = box.w > box.h * 1.2
  const side = wide ? Math.min(box.h, box.w * 0.52) : Math.min(box.w, box.h * 0.62)
  const gx = box.x + (wide ? 0 : (box.w - side) / 2),
    gy = box.y
  const g = side / 10
  let idx = 0
  const owner: number[] = []
  counts.forEach((n, i) => {
    for (let t = 0; t < n; t++) owner.push(i)
  })
  for (let j = 0; j < 10; j++)
    for (let i = 0; i < 10; i++) {
      const o = owner[idx++]
      ctx.fillStyle = o === undefined ? p.soft : (colors[o] ?? p.main)
      dot(ctx, gx + (i + 0.5) * g, gy + (j + 0.5) * g, g * 0.4)
    }
  const texts = c.labels.map((l, i) => l + '\u0000' + (counts[i] ?? 0) + ' von 100')
  if (wide)
    legendList(
      ctx,
      c,
      p,
      s,
      colors,
      texts,
      gx + side + 60 * s,
      box.y,
      box.x + box.w - (gx + side + 60 * s),
      side
    )
  else
    legendList(
      ctx,
      c,
      p,
      s,
      colors,
      texts,
      box.x,
      gy + side + 30 * s,
      box.w,
      box.y + box.h - (gy + side + 30 * s)
    )
}

function drawBigNumber({ ctx, c, p, s, cell, box }: Parts) {
  const se = c.series[0]
  if (!se) return
  const first = (c.marks || []).find((m) => se.values[m.i] != null)
  const i = first ? first.i : se.values.findIndex((v) => v != null)
  const v = se.values[i]
  if (v == null) return
  const t = formatValue(v, c.unit, decimalsOf([v]))
  // Dots growing from the bottom, the motif behind the number
  ctx.fillStyle = p.soft
  const g = cell * 1.6
  const rows = Math.floor((box.h * 0.45) / g)
  for (let j = 0; j < rows; j++)
    for (let x = box.x + g / 2; x < box.x + box.w; x += g)
      dot(ctx, x, box.y + box.h - (j + 0.5) * g, (g / 2) * (0.9 - (0.85 * j) / Math.max(1, rows)))
  let size = Math.min(box.h * 0.5, 360 * s)
  font(ctx, 900, size)
  while (ctx.measureText(t).width > box.w && size > 40 * s) {
    size -= 8 * s
    font(ctx, 900, size)
  }
  ctx.fillStyle = p.accent
  const ny = box.y + size * 0.9
  ctx.fillText(t, box.x - size * 0.04, ny)
  const label = c.labels[i] ?? ''
  if (label) {
    const f = fitText(
      ctx,
      label,
      '700',
      box.w * 0.9,
      box.h * 0.3,
      Math.round(52 * s),
      Math.round(26 * s),
      1.2
    ) as {
      size: number
      lines: string[]
    }
    const lw = Math.max(...f.lines.map((l) => ctx.measureText(l).width))
    const ly = ny + 30 * s
    ctx.fillStyle = p.bg
    ctx.fillRect(box.x - 10 * s, ly, lw + 20 * s, f.lines.length * f.size * 1.2 + 16 * s)
    ctx.fillStyle = p.text
    f.lines.forEach((l, k) => ctx.fillText(l, box.x, ly + 8 * s + f.size * (0.92 + k * 1.2)))
  }
}

/** Examples for the portfolio: made-up numbers, marked as such in the source line. */
export const CHART_EXAMPLES: {
  key: string
  title: string
  chart: Chart
  format: ChartFormatId
  bg: ChartBg
}[] = [
  {
    key: 'balken',
    title: 'Balken, Web 16:10',
    format: 'web',
    bg: 'papier',
    chart: { ...newChart(), marks: [{ i: 0, color: 'akzent' }] }
  },
  {
    key: 'linie',
    title: 'Linie, Web 16:10',
    format: 'web',
    bg: 'weiss',
    chart: {
      type: 'linie',
      title: 'Wie sich die Mieten entwickeln',
      subtitle: 'Mittlere Miete einer 3-Zimmer-Wohnung, CHF pro Monat',
      unit: 'CHF',
      source: 'Beispieldaten',
      marks: [],
      ...parseTable(
        '2016\t1390\n2017\t1405\n2018\t1420\n2019\t1446\n2020\t1462\n2021\t1480\n2022\t1512\n2023\t1561\n2024\t1604\n2025\t1638'
      )
    }
  },
  {
    key: 'saeulen',
    title: 'Säulen mit zwei Reihen, Social 4:5',
    format: 'social',
    bg: 'papier',
    chart: {
      type: 'saeulen',
      title: 'Ja oder Nein?',
      subtitle: 'Stimmen in Prozent, nach Wohnviertel',
      unit: '%',
      source: 'Beispieldaten',
      marks: [],
      ...parseTable('\tJa\tNein\nKleinbasel\t58\t42\nGrossbasel\t47\t53\nRiehen\t39\t61')
    }
  },
  {
    key: 'kreis',
    title: 'Ring, Social 4:5',
    format: 'social',
    bg: 'dunkel',
    chart: {
      type: 'kreis',
      title: 'So kommt Basel zur Arbeit',
      subtitle: 'Anteile der Wege in Prozent',
      unit: '%',
      source: 'Beispieldaten',
      marks: [{ i: 0, color: 'akzent' }],
      ...parseTable('Velo\t31\nTram & Bus\t29\nZu Fuss\t22\nAuto\t18')
    }
  },
  {
    key: 'punkte',
    title: 'Punkteraster, Social 4:5',
    format: 'social',
    bg: 'papier',
    chart: {
      type: 'punkte',
      title: 'Jede*r Vierte wohnt allein',
      subtitle: 'Von 100 Haushalten …',
      unit: '%',
      source: 'Beispieldaten',
      marks: [{ i: 0, color: 'akzent' }],
      ...parseTable('Allein\t26\nZu zweit\t38\nFamilie\t29\nWG\t7')
    }
  },
  {
    key: 'zahl',
    title: 'Grosse Zahl, Story 9:16',
    format: 'story',
    bg: 'papier',
    chart: {
      type: 'zahl',
      title: 'Leere Wohnungen',
      subtitle: 'Leerstand in Basel-Stadt',
      unit: '%',
      source: 'Beispieldaten',
      marks: [{ i: 0, color: 'akzent' }],
      ...parseTable('so wenig wie seit zehn Jahren nicht mehr\t0,9')
    }
  }
]

// ---------------------------------------------------------------- table editor

/**
 * The data as the editor's input fields hold it: one text per cell, so a value can be typed
 * freely («1’2» on the way to «1’250», «ca. 30», «k. A.») and is read as a number only for drawing.
 */
export interface RawTable {
  labels: string[]
  names: string[]
  /** cells[row][series] */
  cells: string[][]
}

export function rawFromTable(t: ChartTable): RawTable {
  const d = decimalsOf(t.series.flatMap((s) => s.values))
  return {
    labels: t.labels.slice(),
    names: t.series.map((s) => s.name),
    cells: t.labels.map((_, i) =>
      t.series.map((s) => {
        const v = s.values[i]
        return v == null ? '' : formatNumber(v, Math.min(d, decimalsOf([v]) || 0)).replace(/’/g, '')
      })
    )
  }
}

/** The chart table from the input fields; rows without a label and without a value are left out. */
export function tableFromRaw(r: RawTable): ChartTable {
  const labels: string[] = []
  const series: ChartSeries[] = r.names.map((name) => ({ name: name.trim(), values: [] }))
  r.labels.forEach((label, i) => {
    const row = r.cells[i] ?? []
    if (!label.trim() && row.every((c) => !c.trim())) return
    labels.push(label.trim())
    series.forEach((s, k) => s.values.push(parseNumber(row[k] ?? '')))
  })
  return { labels, series: series.length ? series : [{ name: '', values: labels.map(() => null) }] }
}

/** Cells that hold text but no number: drawn as a gap, marked in the editor. */
export function notNumbers(r: RawTable): [number, number][] {
  const out: [number, number][] = []
  r.cells.forEach((row, i) =>
    row.forEach((c, k) => {
      if (c.trim() && parseNumber(c) === null) out.push([i, k])
    })
  )
  return out
}

export function setCell(r: RawTable, row: number, col: number, value: string): RawTable {
  return {
    ...r,
    cells: r.cells.map((cells, i) => (i === row ? cells.map((c, k) => (k === col ? value : c)) : cells))
  }
}

export function setLabel(r: RawTable, row: number, value: string): RawTable {
  return { ...r, labels: r.labels.map((l, i) => (i === row ? value : l)) }
}

export function setName(r: RawTable, col: number, value: string): RawTable {
  return { ...r, names: r.names.map((n, k) => (k === col ? value : n)) }
}

export function addRow(r: RawTable): RawTable {
  return { ...r, labels: [...r.labels, ''], cells: [...r.cells, r.names.map(() => '')] }
}

export function removeRow(r: RawTable, row: number): RawTable {
  return {
    ...r,
    labels: r.labels.filter((_, i) => i !== row),
    cells: r.cells.filter((_, i) => i !== row)
  }
}

/** Moves a row one up (-1) or down (+1); unchanged at the edges. */
export function moveRow(r: RawTable, row: number, dir: -1 | 1): RawTable {
  const to = row + dir
  if (to < 0 || to >= r.labels.length) return r
  const swap = <T>(a: T[]): T[] => {
    const b = a.slice()
    const t = b[row] as T
    b[row] = b[to] as T
    b[to] = t
    return b
  }
  return { ...r, labels: swap(r.labels), cells: swap(r.cells) }
}

/** Where index i ends up when the row at `from` is taken out and put in at `to`. */
export function movedIndex(i: number, from: number, to: number): number {
  if (i === from) return to
  if (from < to && i > from && i <= to) return i - 1
  if (from > to && i >= to && i < from) return i + 1
  return i
}

/** The row at `from` dragged to `to`; the rows between close up. */
export function moveRowTo(r: RawTable, from: number, to: number): RawTable {
  const n = r.labels.length
  if (from === to || from < 0 || to < 0 || from >= n || to >= n) return r
  const move = <T>(a: T[]): T[] => {
    const b = a.slice()
    const [x] = b.splice(from, 1)
    b.splice(to, 0, x as T)
    return b
  }
  return { ...r, labels: move(r.labels), cells: move(r.cells) }
}

/** Marks after a row was dragged from `from` to `to`: each stays with its row. */
export function moveMarks(marks: ChartMark[], from: number, to: number): ChartMark[] {
  return marks.map((m) => ({ ...m, i: movedIndex(m.i, from, to) })).sort((a, b) => a.i - b.i)
}

export const MAX_EDIT_SERIES = 4

export function addSeries(r: RawTable): RawTable {
  if (r.names.length >= MAX_EDIT_SERIES) return r
  return { ...r, names: [...r.names, ''], cells: r.cells.map((c) => [...c, '']) }
}

export function removeSeries(r: RawTable, col: number): RawTable {
  if (r.names.length <= 1) return r
  return {
    ...r,
    names: r.names.filter((_, k) => k !== col),
    cells: r.cells.map((c) => c.filter((_, k) => k !== col))
  }
}

/** Pasted text that is a table (Excel, CSV): more than one cell, worth replacing the whole table. */
export function isTablePaste(text: string): boolean {
  return /\t|\n/.test(text.trim())
}

/** Index in the drawn table of input row `row` (rows left empty are skipped); -1 if it is not drawn. */
export function drawnIndex(r: RawTable, row: number): number {
  if (row < 0 || row >= r.labels.length) return -1
  const kept = (i: number) => !!(r.labels[i] ?? '').trim() || (r.cells[i] ?? []).some((c) => c.trim())
  if (!kept(row)) return -1
  let n = 0
  for (let i = 0; i < row; i++) if (kept(i)) n++
  return n
}

/** Where the highlighted input row is after a row moved (from → to) or was removed (to = -1). */
export function followRow(highlight: number, from: number, to: number): number {
  if (highlight < 0) return highlight
  if (to === -1) return highlight === from ? -1 : highlight > from ? highlight - 1 : highlight
  if (highlight === from) return to
  if (highlight === to) return from
  return highlight
}
