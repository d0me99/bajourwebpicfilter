// «Basel in Zahlen»: a handful of current figures from the open data portal of Basel-Stadt
// (data.bs.ch, Opendatasoft, read-only, no key) for the weekly series post. Each figure is one
// small query; a figure whose dataset is late or broken is left out, the others still come.

import type { ElectionFetch } from './elections'

/** The datasets read here (data.bs.ch ids). */
export const FACT_DATASETS = {
  rhein: '100046', // Rheinmesswerte kontinuierlich (temperature every 15 minutes)
  velo: '100013', // Verkehrszähldaten Velos und Fussgänger (hourly per counter)
  klima: '100254', // Tägliche Klimadaten der NBCN-Station Basel-Binningen
  bevoelkerung: '100125' // Wohnbevölkerung nach Bezirk (monthly)
} as const

export interface BaselFact {
  key: string
  label: string
  value: number
  decimals: number
  unit: string
  text: string
  /** «data.bs.ch, Amt für Umwelt und Energie». */
  source: string
  /** ISO date the figure refers to (its last day). */
  date: string
}

const ZONE = 'Europe/Zurich'

export function recordsQuery(
  base: string,
  id: string,
  params: Record<string, string>
): string {
  const q = new URLSearchParams({ timezone: ZONE, ...params })
  return `${base.replace(/\/$/, '')}/api/explore/v2.1/catalog/datasets/${id}/records?${q}`
}

export function datasetUrl(base: string, id: string): string {
  return `${base.replace(/\/$/, '')}/api/explore/v2.1/catalog/datasets/${id}`
}

function results(answer: unknown): Record<string, unknown>[] {
  const r = (answer as { results?: unknown } | null)?.results
  return Array.isArray(r)
    ? (r.filter((x) => x && typeof x === 'object') as Record<string, unknown>[])
    : []
}

function num(v: unknown): number | null {
  const n =
    typeof v === 'number'
      ? v
      : typeof v === 'string' && v.trim()
        ? Number(v)
        : NaN
  return Number.isFinite(n) ? n : null
}

/** «2026-12-14» of a timestamp, in Basel's time. */
export function localDay(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10)
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(d)
}

const MONTHS = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember'
]

/** The hour (0 … 23) of a timestamp in Basel's time. */
export function localHour(iso: string): number {
  const h = new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONE,
    hour: '2-digit',
    hourCycle: 'h23'
  }).format(new Date(iso))
  return Number(h)
}

/** «14. Dezember» (with the year when `year`). */
export function dayLabel(day: string, year = false): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day)
  if (!m) return day
  return `${Number(m[3])}. ${MONTHS[Number(m[2]) - 1]}${year ? ' ' + m[1] : ''}`
}

/** «8. bis 14. Dezember 2026». */
export function rangeLabel(from: string, to: string): string {
  const sameMonth = from.slice(0, 7) === to.slice(0, 7)
  const a = sameMonth
    ? `${Number(from.slice(8, 10))}.`
    : dayLabel(from, from.slice(0, 4) !== to.slice(0, 4))
  return `${a} bis ${dayLabel(to, true)}`
}

/** Moves an ISO day by `n` days. */
export function addDays(day: string, n: number): string {
  const d = new Date(day + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** «data.bs.ch, Amt für Umwelt und Energie» from a dataset's metadata. */
export function sourceOf(meta: unknown): string {
  const p = (meta as { metas?: { default?: { publisher?: unknown } } } | null)
    ?.metas?.default?.publisher
  return typeof p === 'string' && p.trim()
    ? `data.bs.ch, ${p.trim()}`
    : 'data.bs.ch'
}

/** The newest Rhine temperature (one record, newest first). */
export function rheinFact(answer: unknown, source: string): BaselFact | null {
  const r = results(answer)[0]
  const t = num(r?.['rus_w_o_s3_te'])
  const at = String(r?.['endezeitpunkt'] ?? r?.['startzeitpunkt'] ?? '')
  if (t === null || !at) return null
  const time = new Intl.DateTimeFormat('de-CH', {
    timeZone: ZONE,
    hour: '2-digit',
    minute: '2-digit'
  })
    .format(new Date(at))
    .replace(':', '.')
  return {
    key: 'rhein',
    label: 'So warm ist der Rhein',
    value: Math.round(t * 10) / 10,
    decimals: 1,
    unit: '°C',
    text: `Gemessen am ${dayLabel(localDay(at))} um ${time} Uhr.`,
    source,
    date: localDay(at)
  }
}

/** «354 Wettsteinbrücke» → «Wettsteinbrücke». */
export function siteName(raw: string): string {
  return raw.replace(/^\s*\d+\s*/, '').trim()
}

/** The busiest bike counter of the week (sum per counter, the largest first). */
export function veloFact(
  answer: unknown,
  from: string,
  to: string,
  source: string
): BaselFact | null {
  const r = results(answer)[0]
  const n = num(r?.['n'])
  const name = siteName(String(r?.['sitename'] ?? ''))
  if (n === null || n <= 0 || !name) return null
  return {
    key: 'velo',
    label: `Velos an der Zählstelle ${name} in einer Woche`,
    value: n,
    decimals: 0,
    unit: 'Velos',
    text: `Die Zählstelle mit den meisten Velos, beide Richtungen, ${rangeLabel(from, to)}.`,
    source,
    date: to
  }
}

/** The last seven days of the climate station: the warmest moment, the rain and the sun. */
export function klimaFacts(answer: unknown, source: string): BaselFact[] {
  const days = results(answer)
    .map((r) => ({
      day: String(r['date'] ?? '').slice(0, 10),
      tmax: num(r['tre200dx']),
      rain: num(r['rre150d0']),
      sun: num(r['sre000d0'])
    }))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.day))
    .sort((a, b) => (a.day < b.day ? -1 : 1))
  if (days.length < 7) return []
  const week = days.slice(-7)
  const from = (week[0] as { day: string }).day,
    to = (week[6] as { day: string }).day
  const range = rangeLabel(from, to)
  const out: BaselFact[] = []
  const warm = week
    .filter((d) => d.tmax !== null)
    .sort((a, b) => (b.tmax as number) - (a.tmax as number))[0]
  if (warm)
    out.push({
      key: 'waerme',
      label: 'Der wärmste Moment der Woche',
      value: warm.tmax as number,
      decimals: 1,
      unit: '°C',
      text: `Am ${dayLabel(warm.day)}, gemessen in Basel-Binningen.`,
      source,
      date: to
    })
  if (week.every((d) => d.rain !== null)) {
    const rain = week.reduce((s, d) => s + (d.rain as number), 0)
    out.push({
      key: 'regen',
      label: 'So viel Regen fiel in einer Woche',
      value: Math.round(rain * 10) / 10,
      decimals: rain % 1 ? 1 : 0,
      unit: 'mm',
      text: `Liter pro Quadratmeter, ${range}, Basel-Binningen.`,
      source,
      date: to
    })
  }
  if (week.every((d) => d.sun !== null)) {
    const h = week.reduce((s, d) => s + (d.sun as number), 0) / 60
    out.push({
      key: 'sonne',
      label: 'So lange schien die Sonne in einer Woche',
      value: Math.round(h * 10) / 10,
      decimals: 1,
      unit: 'Stunden',
      text: `${range}, Basel-Binningen.`,
      source,
      date: to
    })
  }
  return out
}

/** Residents of the canton: the newest month and the change to the one before. */
export function bevoelkerungFact(
  answer: unknown,
  source: string
): BaselFact | null {
  const rows = results(answer)
    .map((r) => ({ day: localDay(String(r['datum'] ?? '')), n: num(r['n']) }))
    .filter((r) => r.n !== null && r.n > 0)
  const now = rows[0],
    before = rows[1]
  if (!now) return null
  const diff = before ? (now.n as number) - (before.n as number) : null
  const month = dayLabel(now.day, true).replace(/^\d+\.\s*/, '')
  return {
    key: 'bevoelkerung',
    label: 'So viele Menschen wohnen in Basel-Stadt',
    value: now.n as number,
    decimals: 0,
    unit: '',
    text:
      `Stand Ende ${month}` +
      (diff === null
        ? '.'
        : diff === 0
          ? ', gleich viele wie im Vormonat.'
          : `, ${diff > 0 ? 'plus' : 'minus'} ${Math.abs(diff).toLocaleString('de-CH').replace(/[’']/g, '’')} gegenüber dem Vormonat.`),
    source,
    date: now.day
  }
}

/** All figures; each one is fetched on its own and dropped when it fails. */
export async function loadBaselFacts(
  get: ElectionFetch,
  base: string
): Promise<BaselFact[]> {
  const src = async (id: string) =>
    sourceOf(await get(datasetUrl(base, id)).catch(() => null))
  const tasks: Promise<BaselFact | BaselFact[] | null>[] = [
    (async () =>
      rheinFact(
        await get(
          recordsQuery(base, FACT_DATASETS.rhein, {
            select: 'startzeitpunkt,endezeitpunkt,rus_w_o_s3_te',
            where: 'rus_w_o_s3_te is not null',
            order_by: 'startzeitpunkt desc',
            limit: '1'
          })
        ),
        await src(FACT_DATASETS.rhein)
      ))(),
    (async () => {
      const last = results(
        await get(
          recordsQuery(base, FACT_DATASETS.velo, {
            select: 'max(datetimefrom) as last',
            where: 'traffictype="Velo"',
            limit: '1'
          })
        )
      )[0]?.['last']
      if (typeof last !== 'string') return null
      // The last full day: the newest hour may be the evening of an unfinished day.
      const newest = localDay(last)
      const to = localHour(last) >= 23 ? newest : addDays(newest, -1)
      const from = addDays(to, -6)
      return veloFact(
        await get(
          recordsQuery(base, FACT_DATASETS.velo, {
            select: 'sitename,sum(total) as n',
            where: `traffictype="Velo" and datetimefrom >= date'${from}' and datetimefrom < date'${addDays(to, 1)}'`,
            group_by: 'sitename',
            order_by: 'n desc',
            limit: '1'
          })
        ),
        from,
        to,
        await src(FACT_DATASETS.velo)
      )
    })(),
    (async () =>
      klimaFacts(
        await get(
          recordsQuery(base, FACT_DATASETS.klima, {
            select: 'date,tre200dx,rre150d0,sre000d0',
            order_by: 'date desc',
            limit: '7'
          })
        ),
        await src(FACT_DATASETS.klima)
      ))(),
    (async () =>
      bevoelkerungFact(
        await get(
          recordsQuery(base, FACT_DATASETS.bevoelkerung, {
            select: 'datum,sum(anzahl) as n',
            group_by: 'datum',
            order_by: 'datum desc',
            limit: '2'
          })
        ),
        await src(FACT_DATASETS.bevoelkerung)
      ))()
  ]
  const settled = await Promise.allSettled(tasks)
  const out: BaselFact[] = []
  for (const s of settled) {
    if (s.status !== 'fulfilled' || !s.value) continue
    out.push(...(Array.isArray(s.value) ? s.value : [s.value]))
  }
  return out
}
