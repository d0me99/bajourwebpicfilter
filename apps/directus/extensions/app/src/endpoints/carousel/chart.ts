// «Grafik & Statistik»: Claude reads the numbers of a chart, table or statistic from an
// uploaded picture or PDF, so the editor can redraw it in the Rasterfilm look. Prompt and
// answer validation are pure functions here; the route is in index.ts.

import { InvalidAnswerError } from './prompts'

export const CHART_TYPES = [
  'balken',
  'saeulen',
  'linie',
  'kreis',
  'punkte',
  'zahl'
] as const
export type ChartType = (typeof CHART_TYPES)[number]

export interface ChartSeries {
  name: string
  values: (number | null)[]
}

export interface ChartAnswer {
  type: ChartType
  title: string
  subtitle: string
  unit: string
  source: string
  labels: string[]
  series: ChartSeries[]
  /** True when values were read off bar lengths or a line instead of printed numbers. */
  estimated: boolean
}

export const MAX_LABELS = 40
export const MAX_SERIES = 4

export type ChartUpload =
  | {
      kind: 'image'
      mediaType: 'image/jpeg' | 'image/png' | 'image/webp'
      data: string
    }
  | { kind: 'pdf'; mediaType: 'application/pdf'; data: string }

const UPLOAD_DATA_URL =
  /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/

/** A picture (≤ 3 MB) or a PDF (≤ 8 MB) as a data URL; null for anything else. */
export function parseUploadDataUrl(value: unknown): ChartUpload | null {
  if (typeof value !== 'string') return null
  const m = value.match(UPLOAD_DATA_URL)
  if (!m?.[1] || !m[2]) return null
  const bytes = (m[2].length * 3) / 4
  if (m[1] === 'application/pdf')
    return bytes > 8_000_000
      ? null
      : { kind: 'pdf', mediaType: 'application/pdf', data: m[2] }
  if (bytes > 3_000_000) return null
  return {
    kind: 'image',
    mediaType: m[1] as 'image/jpeg' | 'image/png' | 'image/webp',
    data: m[2]
  }
}

export const CHART_SYSTEM_PROMPT =
  'Du liest Zahlen aus Grafiken, Tabellen und Statistiken für die Redaktion von Bajour, ' +
  'einem Basler Online-Magazin. Die Redaktion zeichnet die Grafik danach neu. ' +
  'Du gibst nur Zahlen wieder, die in der Vorlage stehen oder klar ablesbar sind. Du erfindest ' +
  'nichts, rundest nicht und ergänzt keine fehlenden Werte.'

/** The user prompt; `hint` is the editor's note on what to take (e.g. «nur Tabelle 2»). */
export function buildChartPrompt(hint: string): string {
  const note = hint.trim().slice(0, 300)
  return [
    'Lies die wichtigste Grafik, Tabelle oder Statistik in dieser Vorlage aus.',
    note ? `Hinweis der Redaktion: «${note}»` : '',
    '',
    'Antworte nur mit JSON in dieser Form:',
    '{"type": "balken|saeulen|linie|kreis|punkte|zahl", "title": "…", "subtitle": "…", "unit": "…",',
    ' "source": "…", "labels": ["…"], "series": [{"name": "…", "values": [12.5, null]}], "estimated": false}',
    '',
    'Regeln:',
    '- type: die Darstellung, die zu den Daten passt: linie für Verläufe über die Zeit, kreis für',
    '  Anteile an einem Ganzen (höchstens 6), saeulen für wenige Kategorien oder Jahre, balken für',
    '  Ranglisten und lange Beschriftungen, zahl für eine einzelne Kennzahl.',
    '- title: kurzer deutscher Titel, der sagt, was die Zahlen zeigen (höchstens 70 Zeichen).',
    '- subtitle: was gemessen wird und in welcher Einheit, z. B. «Anteil in Prozent, 2024».',
    '- unit: die Einheit der Werte, z. B. «%», «CHF», «Mio.», «km» oder leer.',
    '- source: die Quelle, wie sie in der Vorlage steht (z. B. «Statistisches Amt Basel-Stadt»), sonst leer.',
    `- labels: die Kategorien oder Zeitpunkte in der Reihenfolge der Vorlage, höchstens ${MAX_LABELS}.`,
    `- series: eine Zahlenreihe pro Datenreihe (höchstens ${MAX_SERIES}), je ein Wert pro Label,`,
    '  als Zahl ohne Einheit und ohne Tausendertrennzeichen, null wenn der Wert fehlt.',
    '- estimated: true, wenn du Werte aus Balkenlängen oder einer Linie abgelesen hast statt aus',
    '  gedruckten Zahlen.',
    '- Schreibe auf Deutsch mit Schweizer Rechtschreibung (ss statt ß).'
  ]
    .filter((l, i, a) => l !== '' || a[i - 1] !== '')
    .join('\n')
}

function text(value: unknown, max: number): string {
  return typeof value === 'string'
    ? value.replace(/\s+/g, ' ').replace(/ß/g, 'ss').trim().slice(0, max)
    : ''
}

function num(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string') {
    const n = Number(value.replace(/[’'\s]/g, '').replace(',', '.'))
    return value.trim() !== '' && Number.isFinite(n) ? n : null
  }
  return null
}

/** Validates Claude's answer; throws InvalidAnswerError when there are no numbers at all. */
export function parseChartAnswer(answer: unknown): ChartAnswer {
  if (typeof answer !== 'object' || answer === null)
    throw new InvalidAnswerError('chart')
  const a = answer as Record<string, unknown>
  const labels = (Array.isArray(a['labels']) ? a['labels'] : [])
    .slice(0, MAX_LABELS)
    .map((l) => (typeof l === 'number' ? String(l) : text(l, 60)))
  const series = (Array.isArray(a['series']) ? a['series'] : [])
    .slice(0, MAX_SERIES)
    .map((s): ChartSeries => {
      const o =
        typeof s === 'object' && s !== null
          ? (s as Record<string, unknown>)
          : {}
      const raw = Array.isArray(o['values']) ? o['values'] : []
      return {
        name: text(o['name'], 40),
        values: labels.map((_, i) => num(raw[i]))
      }
    })
    .filter((s) => s.values.some((v) => v !== null))
  if (!labels.length || !series.length) throw new InvalidAnswerError('chart')
  const type = CHART_TYPES.includes(a['type'] as ChartType)
    ? (a['type'] as ChartType)
    : 'balken'
  return {
    type,
    title: text(a['title'], 90),
    subtitle: text(a['subtitle'], 140),
    unit: text(a['unit'], 12),
    source: text(a['source'], 120),
    labels,
    series,
    estimated: a['estimated'] === true
  }
}
