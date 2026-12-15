// Recurring graphic posts («Serien») in the Rasterfilm look: the voting Sunday results, the
// weekly «Kulturtipp» and the Friday «Bajour, was lauft?». Filled in by hand (nothing comes
// from an article), drawn at 1080 × 1350 and exported as PNGs. The same formats serve the
// sales team: «Sales» swaps the colours for the partner green and adds «präsentiert von …».

import type { Inset } from './formats'
import { formatNumber, parseNumber, rasterBar } from './chart'
import { drawLines, drawLogo, fitText } from './engine'

export const SERIES_W = 1080
export const SERIES_H = 1350

export const SERIES = [
  {
    id: 'abstimmung',
    name: 'Abstimmungssonntag',
    hint: 'Resultate als Ja/Nein-Balken, eine Slide pro Ebene'
  },
  { id: 'kulturtipp', name: 'Kulturtipp', hint: 'Ein Anlass: Titelbild, Details, Frage an die Community' },
  {
    id: 'waslauft',
    name: '«Bajour, was lauft?»',
    hint: 'Freitag: die Anlässe des Wochenendes, einer pro Slide'
  },
  {
    id: 'wahl',
    name: 'Wahlsonntag',
    hint: 'Pro Wahl ein Duell mit Porträts oder «Gewählt ist …», in Prozent oder Stimmen'
  },
  { id: 'zitat', name: 'Zitat-Kachel', hint: 'Ein Zitat pro Slide, mit Porträt im Raster oder ohne Foto' },
  {
    id: 'zahlen',
    name: 'Basel in Zahlen',
    hint: 'Eine Zahl pro Slide, mit Quelle; aktuelle Werte von data.bs.ch laden'
  },
  {
    id: 'kampagne',
    name: 'Kampagne',
    hint: 'Fortschritt im Raster: «732 von 1000 Members», für Gönner- und Abo-Kampagnen'
  }
] as const
export type SeriesKind = (typeof SERIES)[number]['id']

export const SENDERS = [
  { id: 'redaktion', name: 'Redaktion' },
  { id: 'sales', name: 'Sales (Partner)' }
] as const
export type Sender = (typeof SENDERS)[number]['id']

/** The partner green of the sales posts (measured on their Instagram posts) and its companions. */
export const SALES_COLORS = { accent: '#A8EEA6', dark: '#1A1A1A', bg: '#ECFBEA' }

export const SERIES_LABELS: Record<SeriesKind, string> = {
  abstimmung: 'Abstimmungssonntag',
  kulturtipp: 'Kulturtipp',
  waslauft: '«Bajour, was lauft?»',
  wahl: 'Wahlsonntag',
  zitat: 'Zitat',
  zahlen: 'Basel in Zahlen',
  kampagne: 'Werde Member'
}

/** «Zitat-Kachel»: one quote with the speaker and an optional portrait. */
export interface SeriesQuote {
  text: string
  name: string
  /** «Grossrätin SP», «Wirt im Kleinbasel». */
  role: string
  photo: number
}

/** «Kampagne»: the count so far and the goal, as typed («732», «1’000»). */
export interface Campaign {
  current: string
  target: string
  /** «Members», «Abos», «Franken». */
  unit: string
  /** Box above the number: «Unser Ziel». */
  heading: string
  /** A sentence below the dots. */
  text: string
}

/** «Basel in Zahlen»: one figure per slide. */
export interface Fact {
  /** As typed or loaded: «16,4», «12’345». */
  value: string
  /** «°C», «Velos», «%». */
  unit: string
  /** What the number is: «So warm ist der Rhein». */
  label: string
  text: string
  /** «Quelle: data.bs.ch, Amt für Umwelt und Energie». */
  source: string
}

export interface CampaignProgress {
  current: number
  target: number
  /** 0 … 100, may pass 100 when the goal is beaten. */
  share: number
}

/** Count and goal read as numbers; null while one of them is missing or the goal is zero. */
export function campaignProgress(c: Pick<Campaign, 'current' | 'target'>): CampaignProgress | null {
  const current = parseNumber(String(c.current || ''))
  const target = parseNumber(String(c.target || ''))
  if (current === null || target === null || target <= 0 || current < 0) return null
  return { current, target, share: (current / target) * 100 }
}

export interface SeriesEvent {
  title: string
  text: string
  when: string
  where: string
  price: string
  /** «Freitag», «Ganzes Wochenende» … (Was lauft only). */
  day: string
  /** Index into the post's photos, -1 for none. */
  photo: number
}

/** One vote as typed: its title and the yes share in percent, as text («38,2», «38.2 %»). */
export interface VoteRow {
  title: string
  yes: string
}

export interface VoteGroup {
  heading: string
  rows: VoteRow[]
  /** Coat of arms (index into the post's photos), drawn large and faint; -1 or missing for none. */
  emblem?: number
}

// --- Elections («Wahlsonntag») ------------------------------------------------------------

export interface Candidate {
  name: string
  party: string
  /** Percent or votes as typed («49,2», «12’345»). */
  value: string
  /** Portrait (index into the post's photos), -1 for none. */
  photo: number
}

/** «duell»: candidates side by side with a bar; «gewaehlt»: the first candidate is elected. */
export type RaceMode = 'duell' | 'gewaehlt'
export type RaceUnit = 'prozent' | 'stimmen'

export interface Race {
  /** «Regierungsrat Basel-Landschaft, 2. Wahlgang». */
  heading: string
  mode: RaceMode
  unit: RaceUnit
  candidates: Candidate[]
  /** Small line at the foot: «Absolutes Mehr: 21’345», «Stimmbeteiligung 41 %». */
  note: string
  emblem?: number
  /** «gewaehlt»: how many candidates at the top are elected (several seats: «Gewählt sind»). Default 1. */
  elected?: number
}

/** One majority election as `GET /carousel/elections?id=` returns it (data.bs.ch). */
export interface ElectionRaceData {
  heading: string
  date: string
  seats: number
  absoluteMajority: number
  turnout: number | null
  candidates: { name: string; party: string; votes: number; elected: boolean; incumbent: boolean }[]
}

/**
 * A race from loaded results: nobody elected → «duell» of the three strongest (second round
 * needed); one seat → «Gewählt ist» with the others below; several seats → «Gewählt sind» with
 * everybody, the elected first. Values are votes; the note carries seats, majority and turnout.
 */
export function raceFromElection(e: ElectionRaceData): Race {
  const cands = [...(e.candidates || [])].sort(
    (a, b) => Number(b.elected) - Number(a.elected) || b.votes - a.votes
  )
  const elected = cands.filter((c) => c.elected).length
  const seats = Math.max(1, e.seats || 1)
  const pick = elected === 0 ? cands.slice(0, 3) : seats === 1 ? cands.slice(0, 6) : cands.slice(0, 12)
  const note = [
    elected === 0 && e.absoluteMajority > 0 ? 'Absolutes Mehr verfehlt: es gibt einen 2. Wahlgang' : '',
    elected > 0 && elected < seats ? `${elected} von ${seats} Sitzen besetzt` : '',
    e.absoluteMajority > 0 ? `Absolutes Mehr ${formatNumber(e.absoluteMajority, 0)}` : '',
    e.turnout !== null && e.turnout !== undefined ? `Stimmbeteiligung ${formatShare(e.turnout, 1)}` : ''
  ]
    .filter(Boolean)
    .join(' · ')
  return {
    heading: e.heading,
    mode: elected === 0 ? 'duell' : 'gewaehlt',
    unit: 'stimmen',
    candidates: pick.map((c) => ({ name: c.name, party: c.party, value: String(c.votes), photo: -1 })),
    note,
    elected: Math.max(1, elected)
  }
}

export interface RaceCandidate {
  name: string
  party: string
  value: number
  /** Share of the shown candidates in percent (votes) or the typed percent. */
  share: number
  /** «51,2 %» or «12’345 Stimmen». */
  label: string
  photo: number
}

/** The filled candidates with their shares and labels, the winner first for «gewaehlt». */
export function raceCandidates(r: Race): { list: RaceCandidate[]; winner: number } {
  const filled = (r.candidates || [])
    .map((c) => ({ c, n: parseNumber(String(c.value || '')) }))
    .filter(({ c, n }) => String(c.name || '').trim() && n !== null) as { c: Candidate; n: number }[]
  const votes = r.unit === 'stimmen'
  const total = filled.reduce((sum, x) => sum + x.n, 0)
  const dec = votes ? 0 : filled.some(({ n }) => Math.round(n * 10) % 10 !== 0) ? 1 : 0
  const list = filled.map(({ c, n }) => ({
    name: c.name.trim(),
    party: String(c.party || '').trim(),
    value: n,
    share: votes ? (total > 0 ? (n / total) * 100 : 0) : Math.max(0, Math.min(100, n)),
    label: votes ? `${formatNumber(Math.round(n), 0)} Stimmen` : formatShare(n, dec),
    photo: c.photo ?? -1
  }))
  if (!list.length) return { list, winner: -1 }
  if (r.mode === 'gewaehlt') return { list, winner: 0 }
  let winner = 0
  list.forEach((x, i) => {
    if (x.value > (list[winner] as RaceCandidate).value) winner = i
  })
  // A tie has no winner.
  const top = list.filter((x) => x.value === (list[winner] as RaceCandidate).value).length
  return { list, winner: top > 1 ? -1 : winner }
}

/** «Name, Partei». */
export function candidateLine(c: Pick<RaceCandidate, 'name' | 'party'>): string {
  return c.party ? `${c.name}, ${c.party}` : c.name
}

export interface SeriesPost {
  kind: SeriesKind
  sender: Sender
  partner: string
  /** Box on top of the cover; empty: the series' name («Abstimmungssonntag», «Wahlsonntag» …). */
  label?: string
  /** Cover: title (Kulturtipp: the event's name is used when empty) and a line below it. */
  title: string
  sub: string
  /** Cover photo, -1 for none. */
  photo: number
  votes: VoteGroup[]
  /** Elections («wahl»). */
  races?: Race[]
  events: SeriesEvent[]
  quotes?: SeriesQuote[]
  campaign?: Campaign
  facts?: Fact[]
  /** Question on the last slide; empty leaves the slide out. */
  cta: string
}

export interface Vote {
  title: string
  yes: number
  no: number
}

/** Yes and no shares to one decimal, clamped, always adding up to 100. */
export function votePair(yes: number): { yes: number; no: number } {
  const y = Math.max(0, Math.min(100, Math.round((Number.isFinite(yes) ? yes : 0) * 10) / 10))
  return { yes: y, no: Math.round((100 - y) * 10) / 10 }
}

/** The rows that have a title and a number, as votes («38,2», «38.2 %», «38» all read). */
export function groupVotes(g: VoteGroup): Vote[] {
  const out: Vote[] = []
  for (const r of g.rows || []) {
    const title = String(r.title || '').trim()
    const n = parseNumber(String(r.yes || ''))
    if (title && n !== null) out.push({ title, ...votePair(n) })
  }
  return out
}

/** One decimal when any share has one, else none: «38 %» or «38,2 %» throughout a slide. */
export function voteDecimals(votes: Vote[]): number {
  return votes.some((v) => Math.round(v.yes * 10) % 10 !== 0) ? 1 : 0
}

/** «38,2 %» (Swiss decimal comma, as in «Grafik & Statistik»). */
export function formatShare(n: number, decimals: number): string {
  return formatNumber(n, decimals) + ' %'
}

/**
 * Pasted text → rows: «Vorlage 38», «Vorlage: 38 %», «Vorlage; 38,4», «Vorlage⇥38,4» … one per
 * line. The title keeps its quotation marks if typed; trailing colons go. A line without a number
 * keeps its title with an empty share.
 */
export function parseVotes(text: string): VoteRow[] {
  const out: VoteRow[] = []
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const m = line.match(/^(.*?)[\s:;,\t-]*(\d{1,3}(?:[.,]\d+)?)\s*%?\s*$/)
    const title = (m ? (m[1] ?? '') : line).trim().replace(/[\s:;,-]+$/, '')
    if (!title) continue
    out.push({ title, yes: m ? (m[2] ?? '') : '' })
  }
  return out
}

// --- Results from the BFS («VoteInfo», GET /carousel/votes) ------------------------------

/** One vote as the backend sends it (`votes.ts` in the extension bundle). */
export interface VoteDayVote {
  title: string
  fullTitle: string
  yes: number | null
  final: boolean
  accepted: boolean | null
  tieBreak: boolean
}
export interface VoteDayGroup {
  key: string
  heading: string
  votes: VoteDayVote[]
}
export interface VoteDay {
  date: string
  updated: string
  groups: VoteDayGroup[]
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

/** «20261129» → «29. November 2026». */
export function voteDayLabel(date: string): string {
  const m = String(date || '').match(/^(\d{4})-?(\d{2})-?(\d{2})$/)
  if (!m) return ''
  return `${Number(m[3])}. ${MONTHS[Number(m[2]) - 1] ?? ''} ${m[1]}`
}

/** How far counting is: «ausgezählt», «Zwischenstand» or «offen» per vote. */
export type VoteState = 'final' | 'partial' | 'open'
export function voteState(v: VoteDayVote): VoteState {
  return v.yes === null ? 'open' : v.final ? 'final' : 'partial'
}
export const VOTE_STATE_LABEL: Record<VoteState, string> = {
  final: 'ausgezählt',
  partial: 'Zwischenstand',
  open: 'noch offen'
}

/** Counts over the groups shown in the post, or over all groups when none is chosen. */
export function voteProgress(
  day: VoteDay,
  keys: string[] = []
): Record<VoteState, number> & { total: number } {
  const out = { final: 0, partial: 0, open: 0, total: 0 }
  for (const g of day.groups) {
    if (keys.length && !keys.includes(g.key)) continue
    for (const v of g.votes) {
      out[voteState(v)]++
      out.total++
    }
  }
  return out
}

/** «20261129» for a date in Swiss time. */
export function swissDay(now: Date): string {
  const parts = new Intl.DateTimeFormat('de-CH', {
    timeZone: 'Europe/Zurich',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(now)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return get('year') + get('month') + get('day')
}

/**
 * A line for the overview: whether the results shown are today's, and what is still missing.
 * On a Sunday without today's files, says that the BFS has not published anything yet.
 */
export function voteDayHeadline(day: VoteDay, now: Date, keys: string[] = []): string {
  const today = swissDay(now)
  const sunday =
    new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Zurich', weekday: 'short' }).format(now) === 'Sun'
  const p = voteProgress(day, keys)
  const label = voteDayLabel(day.date)
  if (day.date === today) {
    if (!p.total) return `Heute, ${label}: noch keine Vorlagen in den BFS-Daten.`
    if (p.final === p.total) return `Heute, ${label}: alle ${p.total} Vorlagen ausgezählt.`
    return `Heute, ${label}: ${p.final} von ${p.total} Vorlagen ausgezählt, ${p.partial} mit Zwischenstand, ${p.open} noch offen.`
  }
  const latest = `Neueste Resultate beim BFS: ${label}.`
  return sunday ? `Für heute hat das BFS noch keine Resultate veröffentlicht. ${latest}` : latest
}

/** Groups switched on after loading: the cantonal votes of BS and BL, then Switzerland. */
export function defaultVoteKeys(day: VoteDay): string[] {
  const has = (k: string) => day.groups.some((g) => g.key === k)
  return ['BS', 'BL', 'CH'].filter(has)
}

const pct = (n: number) => (Math.round(n * 10) / 10).toFixed(1).replace('.', ',')

/**
 * The chosen groups as levels of the post: «Titel 38,2» per line, in the order of `keys`.
 * Tie-break questions do not fit a yes/no bar; they become a note. So do votes not yet counted.
 */
export function voteDayGroups(day: VoteDay, keys: string[]): { groups: VoteGroup[]; notes: string[] } {
  const groups: VoteGroup[] = []
  const notes: string[] = []
  for (const key of keys) {
    const g = day.groups.find((x) => x.key === key)
    if (!g) continue
    const rows: VoteRow[] = []
    for (const v of g.votes) {
      if (v.yes === null) {
        notes.push(`${g.heading}: «${v.title}» ist noch nicht ausgezählt.`)
        continue
      }
      if (v.tieBreak) {
        notes.push(
          `${g.heading}: ${v.title} – ${pct(v.yes)} % für die Initiative, ${pct(100 - v.yes)} % für den Gegenvorschlag (nicht als Ja/Nein-Balken übernommen).`
        )
        continue
      }
      if (!v.final) notes.push(`${g.heading}: «${v.title}» ist noch nicht fertig ausgezählt (Zwischenstand).`)
      rows.push({ title: v.title, yes: pct(v.yes) })
    }
    if (rows.length) groups.push({ heading: g.heading, rows })
  }
  return { groups, notes }
}

/** «Wann? …», «Wo? …», «Wieviel? …» for the lines that are filled in. */
export function eventInfo(ev: Pick<SeriesEvent, 'when' | 'where' | 'price'>): [string, string][] {
  const rows: [string, string][] = [
    ['Wann?', ev.when],
    ['Wo?', ev.where],
    ['Wieviel?', ev.price]
  ]
  return rows.map(([k, v]) => [k, String(v || '').trim()] as [string, string]).filter(([, v]) => v)
}

export type SeriesSlide =
  | { type: 'cover'; label: string; title: string; sub: string; list: string[]; photo: number }
  | { type: 'vote'; heading: string; votes: Vote[]; decimals: number; emblem: number }
  | {
      type: 'race'
      heading: string
      mode: RaceMode
      list: RaceCandidate[]
      winner: number
      /** «gewaehlt»: the first `elected` of the list are elected. */
      elected: number
      note: string
      emblem: number
    }
  | { type: 'event'; event: SeriesEvent }
  | { type: 'quote'; quote: SeriesQuote }
  | {
      type: 'progress'
      heading: string
      current: number
      target: number
      share: number
      unit: string
      text: string
    }
  | { type: 'fact'; fact: Fact; index: number; total: number }
  | { type: 'cta'; text: string }

/** The slides of a post, in order. Empty events and vote groups are left out. */
export function seriesSlides(post: SeriesPost): SeriesSlide[] {
  const label = String(post.label || '').trim() || SERIES_LABELS[post.kind]
  const events = post.events.filter((e) => e.title.trim())
  const out: SeriesSlide[] = []
  if (post.kind === 'abstimmung') {
    out.push({
      type: 'cover',
      label,
      title: post.title.trim(),
      sub: post.sub.trim(),
      list: [],
      photo: post.photo
    })
    for (const g of post.votes) {
      const votes = groupVotes(g)
      if (votes.length)
        out.push({
          type: 'vote',
          heading: g.heading.trim(),
          votes,
          decimals: voteDecimals(votes),
          emblem: g.emblem ?? -1
        })
    }
  } else if (post.kind === 'wahl') {
    out.push({
      type: 'cover',
      label,
      title: post.title.trim(),
      sub: post.sub.trim(),
      list: [],
      photo: post.photo
    })
    for (const r of post.races || []) {
      const { list, winner } = raceCandidates(r)
      if (!list.length) continue
      const elected = r.mode === 'gewaehlt' ? Math.max(1, Math.min(list.length, r.elected ?? 1)) : 1
      out.push({
        type: 'race',
        heading: r.heading.trim(),
        mode: r.mode,
        list: r.mode === 'duell' ? list.slice(0, 3) : list.slice(0, elected > 1 ? 12 : 6),
        winner,
        elected,
        note: String(r.note || '').trim(),
        emblem: r.emblem ?? -1
      })
    }
  } else if (post.kind === 'zitat') {
    // A quote card stands alone: a cover only when a title is typed.
    if (post.title.trim())
      out.push({
        type: 'cover',
        label,
        title: post.title.trim(),
        sub: post.sub.trim(),
        list: [],
        photo: post.photo
      })
    for (const q of post.quotes || [])
      if (q.text.trim())
        out.push({
          type: 'quote',
          quote: { ...q, text: q.text.trim(), name: q.name.trim(), role: q.role.trim() }
        })
  } else if (post.kind === 'zahlen') {
    const facts = (post.facts || []).filter((f) => String(f.value).trim())
    out.push({
      type: 'cover',
      label,
      title: post.title.trim(),
      sub: post.sub.trim(),
      list: facts.length > 1 ? facts.map((f) => f.label.trim()).filter(Boolean) : [],
      photo: post.photo
    })
    facts.forEach((f, i) => out.push({ type: 'fact', fact: f, index: i, total: facts.length }))
  } else if (post.kind === 'kampagne') {
    const c = post.campaign
    if (post.title.trim() || post.photo >= 0)
      out.push({
        type: 'cover',
        label,
        title: post.title.trim(),
        sub: post.sub.trim(),
        list: [],
        photo: post.photo
      })
    const pr = c ? campaignProgress(c) : null
    if (c && pr)
      out.push({
        type: 'progress',
        heading: c.heading.trim(),
        unit: c.unit.trim(),
        text: c.text.trim(),
        ...pr
      })
  } else if (post.kind === 'kulturtipp') {
    const ev = events[0]
    out.push({
      type: 'cover',
      label,
      title: post.title.trim() || (ev ? ev.title.trim() : ''),
      sub: post.sub.trim(),
      list: [],
      photo: post.photo
    })
    if (ev) out.push({ type: 'event', event: ev })
  } else {
    out.push({
      type: 'cover',
      label,
      title: post.title.trim(),
      sub: post.sub.trim(),
      list: events.map((e) => e.title.trim()),
      photo: post.photo
    })
    for (const ev of events) out.push({ type: 'event', event: ev })
  }
  if (post.cta.trim()) out.push({ type: 'cta', text: post.cta.trim() })
  return out
}

/** Instagram caption: the content in words, the hashtags of the series, the partner for sales. */
export function seriesCaption(post: SeriesPost): string {
  const events = post.events.filter((e) => e.title.trim())
  const parts: string[] = []
  if (post.kind === 'abstimmung') {
    parts.push(post.title.trim() || 'Das sind die Resultate vom Abstimmungssonntag.')
    for (const g of post.votes) {
      const votes = groupVotes(g)
      if (!votes.length) continue
      const dec = voteDecimals(votes)
      parts.push(
        [
          g.heading.trim(),
          ...votes.map((v) => `${v.title}: ${formatShare(v.yes, dec)} Ja, ${formatShare(v.no, dec)} Nein`)
        ]
          .filter(Boolean)
          .join('\n')
      )
    }
    parts.push('#abstimmungen #basel #bajour')
  } else if (post.kind === 'wahl') {
    parts.push(post.title.trim() || 'Das sind die Resultate vom Wahlsonntag.')
    for (const r of post.races || []) {
      const { list, winner } = raceCandidates(r)
      if (!list.length) continue
      const head = r.heading.trim()
      const many = r.mode === 'gewaehlt' ? Math.min(list.length, r.elected ?? 1) : 1
      const lead =
        many > 1
          ? `Gewählt sind ${list
              .slice(0, many)
              .map((c) => candidateLine(c))
              .join('; ')}.`
          : winner >= 0 && (r.mode === 'gewaehlt' || list.length > 1)
            ? `Gewählt ist ${candidateLine(list[winner] as RaceCandidate)}.`
            : ''
      parts.push(
        [head, lead, ...list.map((c) => `${candidateLine(c)}: ${c.label}`), String(r.note || '').trim()]
          .filter(Boolean)
          .join('\n')
      )
    }
    parts.push('#wahlen #basel #bajour')
  } else if (post.kind === 'kulturtipp') {
    const ev = events[0]
    if (ev) {
      parts.push([ev.title.trim(), ev.text.trim()].filter(Boolean).join(': '))
      const info = eventInfo(ev)
        .map(([k, v]) => `${k} ${v}`)
        .join('\n')
      if (info) parts.push(info)
    }
    parts.push('#kulturtipp #agendabasel #bajour')
  } else if (post.kind === 'zitat') {
    for (const q of post.quotes || []) {
      if (!q.text.trim()) continue
      const who = [q.name.trim(), q.role.trim()].filter(Boolean).join(', ')
      parts.push(`«${q.text.trim()}»${who ? `\n– ${who}` : ''}`)
    }
    if (post.sub.trim()) parts.push(post.sub.trim())
    parts.push('#basel #bajour')
  } else if (post.kind === 'zahlen') {
    parts.push(post.title.trim() || 'Basel in Zahlen:')
    const facts = (post.facts || []).filter((f) => String(f.value).trim())
    for (const f of facts)
      parts.push(
        [
          `${f.label.trim() || 'Zahl'}: ${factValue(f)}`,
          f.text.trim(),
          f.source.trim() ? `(Quelle: ${f.source.trim().replace(/^Quelle:\s*/i, '')})` : ''
        ]
          .filter(Boolean)
          .join(' ')
      )
    parts.push('#baselinzahlen #basel #bajour')
  } else if (post.kind === 'kampagne') {
    const c = post.campaign
    const pr = c ? campaignProgress(c) : null
    if (post.title.trim()) parts.push(post.title.trim())
    if (c && pr)
      parts.push(
        `${formatNumber(pr.current, 0)} von ${formatNumber(pr.target, 0)}${c.unit.trim() ? ' ' + c.unit.trim() : ''}` +
          ` – ${pr.share >= 100 ? 'Ziel erreicht. Danke!' : `noch ${formatNumber(Math.max(0, pr.target - pr.current), 0)} bis zum Ziel.`}`
      )
    if (c && c.text.trim()) parts.push(c.text.trim())
    parts.push('#bajour #basel #member')
  } else {
    parts.push(post.sub.trim() || 'Das läuft dieses Wochenende in Basel:')
    if (events.length)
      parts.push(events.map((e) => `– ${e.title.trim()}${e.day ? ` (${e.day.trim()})` : ''}`).join('\n'))
    parts.push('Was hast du für Pläne? Lass es uns wissen.')
    parts.push('#baslerwochenende #basel #bajour')
  }
  if (post.sender === 'sales' && post.partner.trim())
    parts.push(`In Zusammenarbeit mit ${post.partner.trim()}.`)
  return parts.filter(Boolean).join('\n\n')
}

/** One figure as `GET /carousel/facts` returns it (data.bs.ch). */
export interface FactData {
  key: string
  label: string
  value: number
  decimals: number
  unit: string
  text: string
  source: string
  date: string
}

/** A loaded figure as an editable fact, the number in Swiss format («212’379», «7,9»). */
export function factFromData(f: FactData): Fact {
  return {
    value: formatNumber(f.value, f.decimals),
    unit: f.unit,
    label: f.label,
    text: f.text,
    source: f.source
  }
}

/** A fact's number with its unit: «16,4 °C», «12’345 Velos», «41 %». */
export function factValue(f: Pick<Fact, 'value' | 'unit'>): string {
  const v = String(f.value || '').trim(),
    u = String(f.unit || '').trim()
  return u ? `${v} ${u}` : v
}

/** File name of one slide: «kulturtipp-01.png». */
export function seriesFileName(kind: SeriesKind, index: number): string {
  return `${kind}-${String(index + 1).padStart(2, '0')}.png`
}

/** A fresh post of a series, with examples that show what goes where. */
export function newSeriesPost(kind: SeriesKind, sender: Sender = 'redaktion'): SeriesPost {
  const ev = (title: string, day: string): SeriesEvent => ({
    title,
    text: '',
    when: '',
    where: '',
    price: '',
    day,
    photo: -1
  })
  return {
    kind,
    sender,
    partner: '',
    label: '',
    title:
      kind === 'abstimmung' || kind === 'wahl'
        ? 'Die Resultate'
        : kind === 'zahlen'
          ? 'Die Woche in Zahlen'
          : kind === 'kampagne'
            ? 'Unabhängiger Journalismus für Basel'
            : '',
    sub: kind === 'waslauft' ? 'dieses Wochenende in Basel' : kind === 'abstimmung' ? '' : '',
    photo: -1,
    votes:
      kind === 'abstimmung'
        ? [
            { heading: 'Basel-Stadt', rows: [{ title: '', yes: '' }] },
            { heading: 'Schweiz', rows: [{ title: '', yes: '' }] }
          ]
        : [],
    races:
      kind === 'wahl'
        ? [
            {
              heading: '',
              mode: 'duell',
              unit: 'prozent',
              candidates: [
                { name: '', party: '', value: '', photo: -1 },
                { name: '', party: '', value: '', photo: -1 }
              ],
              note: ''
            }
          ]
        : [],
    events:
      kind === 'kulturtipp'
        ? [ev('', '')]
        : kind === 'waslauft'
          ? [ev('', 'Freitag'), ev('', 'Samstag')]
          : [],
    quotes: kind === 'zitat' ? [{ text: '', name: '', role: '', photo: -1 }] : [],
    campaign:
      kind === 'kampagne'
        ? { current: '', target: '1000', unit: 'Members', heading: 'Unser Ziel', text: '' }
        : undefined,
    facts: kind === 'zahlen' ? [{ value: '', unit: '', label: '', text: '', source: '' }] : [],
    cta:
      kind === 'zitat'
        ? ''
        : kind === 'zahlen'
          ? 'Welche Zahl überrascht dich? Schreib es in die Kommentare!'
          : kind === 'kampagne'
            ? 'Werde jetzt Member: Link in Bio'
            : kind === 'abstimmung'
              ? 'Hast du so abgestimmt? Schreib es in die Kommentare!'
              : kind === 'wahl'
                ? 'Hättest du so gewählt? Schreib es in die Kommentare!'
                : kind === 'kulturtipp'
                  ? "Und wo zieht es dich heute hin? Schreib's in die Kommentare!"
                  : 'Was hast du für Pläne? Lass es uns wissen!'
  }
}

// --- Drawing -----------------------------------------------------------------------------

export interface SeriesPalette {
  /** Slide background. */
  bg: string
  /** Type and solid bars. */
  dark: string
  /** Label boxes and dots. */
  accent: string
  /** Text on the accent colour. */
  onAccent: string
  /** Text on the dark colour. */
  onDark: string
}

/** Colours for a sender: the redaction uses the bajour inks, sales the partner green. */
export function seriesPalette(sender: Sender, ink1: string, ink2: string, paper: string): SeriesPalette {
  if (sender === 'sales')
    return {
      bg: SALES_COLORS.bg,
      dark: SALES_COLORS.dark,
      accent: SALES_COLORS.accent,
      onAccent: SALES_COLORS.dark,
      onDark: '#FFFFFF'
    }
  return { bg: paper, dark: ink1, accent: ink2, onAccent: '#FFFFFF', onDark: '#FFFFFF' }
}

export interface SeriesDraw {
  pal: SeriesPalette
  sender: Sender
  partner: string
  /** Paints photo `index` rastered into the rectangle; false when there is none. */
  photo: (index: number, x: number, y: number, w: number, h: number) => boolean
  /** Credit line of photo `index` («Bild: …»), empty when unknown. */
  credit: (index: number) => string
  /** Story: room kept free at the top and bottom (formats.ts `formatInset`). */
  inset?: Inset
  /** Paints photo `index` unrastered, whole and faint (a coat of arms); false when there is none. */
  emblem?: (index: number, x: number, y: number, w: number, h: number) => boolean
}

type Ctx = CanvasRenderingContext2D

/** Text on a box, one box per line (the bajour «Balken»). Returns the height used. */
export function boxLines(
  ctx: Ctx,
  lines: string[],
  x: number,
  y: number,
  size: number,
  weight: string,
  bg: string,
  fg: string,
  lh = 1.18
): number {
  ctx.font = `${weight} ${size}px Roboto, sans-serif`
  ctx.textBaseline = 'middle'
  const h = Math.round(size * lh),
    padX = Math.round(size * 0.28)
  lines.forEach((t, i) => {
    const w = ctx.measureText(t).width
    ctx.fillStyle = bg
    ctx.fillRect(x, y + i * h, w + padX * 2, h)
    ctx.fillStyle = fg
    ctx.fillText(t, x + padX, y + i * h + h / 2 + size * 0.04)
  })
  ctx.textBaseline = 'alphabetic'
  return lines.length * h
}

/** The raster motif: dots on a grid that grow along x from `r0` to `r1` (0 … 1 of a cell). */
export function dotField(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  cell: number,
  r0: number,
  r1: number
) {
  ctx.fillStyle = color
  const cols = Math.max(1, Math.floor(w / cell)),
    rows = Math.max(1, Math.floor(h / cell))
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const t = cols > 1 ? i / (cols - 1) : 1
      const r = (cell / 2) * (r0 + (r1 - r0) * t)
      if (r < 0.6) continue
      ctx.beginPath()
      ctx.arc(x + (i + 0.5) * cell, y + (j + 0.5) * cell, r, 0, Math.PI * 2)
      ctx.fill()
    }
}

/** Dots that grow from nothing at the top of the area to full size at its bottom. */
export function dotRows(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, cell: number) {
  ctx.fillStyle = color
  const cols = Math.floor(w / cell),
    rows = Math.max(1, Math.floor(h / cell))
  for (let j = 0; j < rows; j++) {
    const r = (cell / 2) * (0.05 + 0.85 * (rows > 1 ? j / (rows - 1) : 1))
    if (r < 0.6) continue
    for (let i = 0; i < cols; i++) {
      ctx.beginPath()
      ctx.arc(x + (i + 0.5) * cell, y + (j + 0.5) * cell, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

function wrapFit(
  ctx: Ctx,
  text: string,
  weight: string,
  maxW: number,
  maxH: number,
  max: number,
  min: number,
  lh: number
) {
  let r = fitText(ctx, text, weight, maxW, maxH, max, min, lh) as { size: number; lines: string[] }
  // A single long word («Appellationsgerichtspräsidiums») is never broken: shrink until it fits.
  const wide = () => {
    ctx.font = `${weight} ${r.size}px Roboto, sans-serif`
    return r.lines.some((l) => ctx.measureText(l).width > maxW)
  }
  while (r.size > 18 && wide()) {
    const s = r.size - 2
    r = fitText(ctx, text, weight, maxW, maxH, s, Math.min(min, s), lh) as { size: number; lines: string[] }
  }
  return r
}

function logo(ctx: Ctx, x: number, y: number, s: number) {
  drawLogo(ctx, x, y, s, '#000000', '#FFFFFF')
}

function presented(ctx: Ctx, d: SeriesDraw, W: number, H: number) {
  if (d.sender !== 'sales' || !d.partner.trim()) return
  const t = `präsentiert von ${d.partner.trim()}`
  ctx.font = '700 30px Roboto, sans-serif'
  const w = ctx.measureText(t).width + 40
  ctx.fillStyle = d.pal.accent
  ctx.fillRect((W - w) / 2, H - 92, w, 50)
  ctx.fillStyle = d.pal.onAccent
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillText(t, W / 2, H - 66)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
}

export function creditTag(ctx: Ctx, text: string, x: number, y: number) {
  if (!text) return
  ctx.font = '500 20px Roboto, sans-serif'
  const w = ctx.measureText(text).width + 16
  ctx.fillStyle = 'rgba(0,0,0,0.75)'
  ctx.fillRect(x, y - 30, w, 30)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillText(text, x + 8, y - 9)
}

/** Initials in a dotted square: the placeholder when a candidate has no portrait. */
function monogram(ctx: Ctx, name: string, x: number, y: number, w: number, h: number, P: SeriesPalette) {
  ctx.fillStyle = P.dark
  ctx.fillRect(x, y, w, h)
  dotField(ctx, x, y + h * 0.45, w, h * 0.55, P.accent, 30, 0.1, 0.9)
  const ini = name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
  ctx.fillStyle = P.onDark
  ctx.font = `900 ${Math.round(Math.min(w, h) * 0.34)}px Roboto, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(ini, x + w / 2, y + h * 0.42)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
}

/**
 * An election: «duell» puts the candidates side by side, portrait, «Name, Partei», value and one
 * bar split between them (the leader solid, the others the raster gradient); «gewaehlt» shows the
 * elected candidate large under a «Gewählt ist» banner, the others listed below.
 */
function drawRace(
  ctx: Ctx,
  s: Extract<SeriesSlide, { type: 'race' }>,
  d: SeriesDraw,
  W: number,
  H: number,
  T: number,
  B: number,
  pad: number,
  emblem: (i: number) => void
) {
  const P = d.pal
  const noCol = P.accent === '#FFFFFF' || P.accent === P.bg ? P.dark : P.accent
  emblem(s.emblem)
  const band = Math.min(200, Math.round((B - T) * 0.14))
  dotRows(ctx, 0, B - band, W, H - B + band, P.accent, 30)
  logo(ctx, W - pad - 96, T + pad - 10, 96)
  ctx.fillStyle = P.dark
  const fh = wrapFit(ctx, s.heading || 'Wahl', '900', W - pad * 2 - 120, 170, 72, 40, 1.08)
  drawLines(ctx, fh, pad, T + pad + fh.size, 1.08)
  let y = T + pad + fh.lines.length * fh.size * 1.08 + 36
  const bw = W - pad * 2
  const bottom = B - band - (s.note ? 70 : 30)

  if (s.mode === 'gewaehlt' && s.elected > 1) {
    // Several seats: everybody in one list, the elected bold with a solid bar, a rule below them.
    y += boxLines(ctx, ['Gewählt sind'], pad - 12, y, 54, '900', P.accent, P.onAccent) + 30
    const n = s.list.length
    const rowH = Math.max(52, Math.min(96, (bottom - y - 24) / n))
    const fs = Math.round(Math.min(36, rowH * 0.42))
    const max = Math.max(...s.list.map((c) => c.value), 1)
    s.list.forEach((c, i) => {
      const ry = y + i * rowH + (i >= s.elected ? 24 : 0)
      const on = i < s.elected
      ctx.fillStyle = P.dark
      ctx.font = `${on ? 900 : 500} ${fs}px Roboto, sans-serif`
      const label = c.label.replace(' Stimmen', '')
      const lw = ctx.measureText(label).width
      let line = candidateLine(c)
      while (line.length > 4 && ctx.measureText(line).width > bw - lw - 30) line = line.slice(0, -2) + '…'
      ctx.fillText(line, pad, ry + fs)
      ctx.textAlign = 'right'
      ctx.fillText(label, pad + bw, ry + fs)
      ctx.textAlign = 'left'
      const bh = Math.max(8, Math.round(rowH * 0.16))
      rasterBar(ctx, pad, ry + fs + 10, (bw * c.value) / max, bh, bh / 2, on ? P.dark : noCol, 'right', on)
    })
    if (s.elected < n) {
      ctx.fillStyle = P.dark
      ctx.fillRect(pad, y + s.elected * rowH + 4, bw, 3)
    }
  } else if (s.mode === 'gewaehlt') {
    const el = s.list[0] as RaceCandidate
    y += boxLines(ctx, ['Gewählt ist'], pad - 12, y, 54, '900', P.accent, P.onAccent) + 18
    const rest = s.list.slice(1)
    const listH = rest.length ? 40 + (rest.length + 1) * 62 : 0
    const ph = Math.max(220, Math.min(Math.round((B - T) * 0.42), bottom - y - listH - 150))
    if (!(el.photo >= 0 && d.photo(el.photo, pad, y, bw, ph))) monogram(ctx, el.name, pad, y, bw, ph, P)
    else creditTag(ctx, d.credit(el.photo), pad, y + ph)
    y += ph - 30
    const nf = wrapFit(ctx, el.name, '900', bw - 40, 150, 76, 44, 1.1)
    y += boxLines(ctx, nf.lines, pad - 12, y, nf.size, '900', P.dark, P.onDark, 1.1)
    const sub = [el.party, el.label].filter(Boolean).join(' · ')
    if (sub) y += boxLines(ctx, [sub], pad - 12, y, 40, '700', P.bg, P.dark, 1.3)
    if (rest.length) {
      y += 30
      const max = Math.max(...s.list.map((c) => c.value), 1)
      s.list.forEach((c, i) => {
        const ry = y + i * 62
        ctx.fillStyle = P.dark
        ctx.font = `${i === 0 ? 900 : 500} 32px Roboto, sans-serif`
        ctx.fillText(candidateLine(c), pad, ry + 32)
        ctx.textAlign = 'right'
        ctx.fillText(c.label, pad + bw, ry + 32)
        ctx.textAlign = 'left'
        rasterBar(ctx, pad, ry + 42, (bw * c.value) / max, 12, 6, i === 0 ? P.dark : noCol, 'right', i === 0)
      })
    }
  } else {
    const n = s.list.length,
      gap = 28,
      colW = (bw - gap * (n - 1)) / n
    const barH = 72,
      valSize = n > 2 ? 52 : 64
    const ph = Math.max(200, Math.min(colW * 1.45, bottom - y - barH - valSize - 230))
    s.list.forEach((c, i) => {
      const x = pad + i * (colW + gap)
      if (!(c.photo >= 0 && d.photo(c.photo, x, y, colW, ph))) monogram(ctx, c.name, x, y, colW, ph, P)
      else creditTag(ctx, d.credit(c.photo), x, y + ph)
      let ty = y + ph - 24
      const nf = wrapFit(ctx, c.name, '900', colW - 30, 110, n > 2 ? 40 : 50, 26, 1.1)
      ty += boxLines(ctx, nf.lines, x - 8, ty, nf.size, '900', P.dark, P.onDark, 1.1)
      if (c.party) boxLines(ctx, [c.party], x - 8, ty, n > 2 ? 26 : 30, '700', P.bg, P.dark, 1.3)
      ctx.fillStyle = P.dark
      // The value fits its column («12’345 Stimmen» in three columns).
      let vs = valSize
      ctx.font = `${i === s.winner ? 900 : 500} ${vs}px Roboto, sans-serif`
      while (vs > 24 && ctx.measureText(c.label).width > colW - 8) {
        vs -= 2
        ctx.font = `${i === s.winner ? 900 : 500} ${vs}px Roboto, sans-serif`
      }
      ctx.textAlign = n === 2 && i === 1 ? 'right' : 'left'
      ctx.fillText(c.label, n === 2 && i === 1 ? x + colW : x, y + ph + 150)
      ctx.textAlign = 'left'
    })
    // One bar split between the candidates in proportion to their values.
    const by = y + ph + 180
    const sum = s.list.reduce((a, c) => a + c.share, 0) || 1
    let x = pad
    s.list.forEach((c, i) => {
      const w = i === n - 1 ? pad + bw - x : Math.round((bw * c.share) / sum)
      const col = i % 2 === 0 ? P.dark : noCol
      rasterBar(ctx, x, by, w, barH, barH / 3, col, i === 0 ? 'right' : 'left', i === s.winner)
      x += w
    })
    if (n === 2) {
      ctx.fillStyle = P.dark
      ctx.fillRect(pad + bw / 2 - 2, by - 10, 4, barH + 20)
    }
  }
  if (s.note) {
    ctx.fillStyle = P.dark
    let ns = 30
    ctx.font = `500 ${ns}px Roboto, sans-serif`
    while (ns > 18 && ctx.measureText(s.note).width > W - pad * 2) {
      ns -= 1
      ctx.font = `500 ${ns}px Roboto, sans-serif`
    }
    ctx.fillText(s.note, pad, B - band - 30)
  }
}

/**
 * A quote card: the portrait rastered across the top (or a large dotted quotation mark without
 * one), the quote in black type, the speaker in boxes below it.
 */
function drawQuote(
  ctx: Ctx,
  q: SeriesQuote,
  d: SeriesDraw,
  W: number,
  H: number,
  T: number,
  B: number,
  pad: number
) {
  const P = d.pal
  const mark = P.accent === '#FFFFFF' || P.accent === P.bg ? P.dark : P.accent
  const phH = Math.round((B - T) * 0.44)
  const photo = q.photo >= 0 && d.photo(q.photo, 0, 0, W, T + phH)
  let y: number
  if (photo) {
    creditTag(ctx, d.credit(q.photo), 0, T + phH)
    y = T + phH + 40
  } else {
    y = T + pad + 100
    dotRows(ctx, 0, B - 200, W, H - B + 200, P.accent, 30)
  }
  logo(ctx, W - pad - 96, T + pad - 10, 96)
  const markH = Math.round(W * 0.15)
  const who = [q.name, q.role].filter(Boolean)
  const whoH = (q.name ? 55 : 0) + (q.role ? 45 : 0)
  const foot = (d.sender === 'sales' && d.partner.trim() ? 110 : 50) + (photo ? 0 : 160)
  const room = B - foot - whoH - 30 - y - markH
  ctx.fillStyle = P.dark
  const f = wrapFit(ctx, q.text + '»', '900', W - pad * 2, room, photo ? 68 : 92, 30, 1.16)
  const textH = f.lines.length * f.size * 1.16
  // Without a portrait the quote sits in the middle of the free space.
  if (!photo) y += Math.max(0, (room - textH) / 2)
  ctx.fillStyle = mark
  ctx.font = `900 ${Math.round(W * 0.2)}px Roboto, sans-serif`
  ctx.fillText('«', pad - 10, y + W * 0.13)
  y += markH
  ctx.fillStyle = P.dark
  ctx.font = `900 ${f.size}px Roboto, sans-serif`
  drawLines(ctx, f, pad, y + f.size, 1.16)
  y += textH + 30
  if (!who.length) return
  if (q.name) y += boxLines(ctx, [q.name], pad - 12, y, 42, '900', P.dark, P.onDark, 1.3)
  if (q.role) boxLines(ctx, [q.role], pad - 12, y, 34, '500', P.accent, P.onAccent, 1.3)
}

/**
 * Campaign progress: the count large, «von 1000 Members» beside it and a field of dots, one per
 * step of the goal: reached ones solid, the next few growing out of nothing, the rest tiny.
 */
function drawProgress(
  ctx: Ctx,
  s: Extract<SeriesSlide, { type: 'progress' }>,
  d: SeriesDraw,
  W: number,
  _H: number,
  T: number,
  B: number,
  pad: number
) {
  const P = d.pal
  logo(ctx, W - pad - 96, T + pad - 10, 96)
  let y = T + pad
  if (s.heading) y += boxLines(ctx, [s.heading], pad - 12, y, 54, '900', P.accent, P.onAccent) + 40
  else y += 110
  ctx.fillStyle = P.dark
  const big = formatNumber(s.current, 0)
  let bs = 240
  ctx.font = `900 ${bs}px Roboto, sans-serif`
  while (bs > 90 && ctx.measureText(big).width > W - pad * 2) {
    bs -= 6
    ctx.font = `900 ${bs}px Roboto, sans-serif`
  }
  ctx.fillText(big, pad - 6, y + bs * 0.8)
  y += bs * 0.86
  const of = `von ${formatNumber(s.target, 0)}${s.unit ? ' ' + s.unit : ''}`
  ctx.font = `700 ${Math.round(bs * 0.26)}px Roboto, sans-serif`
  ctx.fillText(of, pad, y + bs * 0.26)
  y += bs * 0.26 + 50
  // 100 dots, one per percent; past 100 % every dot is solid.
  const cols = 10,
    rows = 10
  const foot = d.sender === 'sales' && d.partner.trim() ? 110 : 40
  const textH = s.text ? 120 : 0
  const size = Math.min(W - pad * 2, B - foot - textH - 70 - y)
  const cell = size / cols
  const filled = Math.max(0, Math.min(100, s.share))
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const n = j * cols + i
      // The dot at the edge of the progress grows with the fraction; after it, three shrink away.
      const r =
        n + 1 <= filled
          ? 0.46
          : n < filled
            ? 0.12 + 0.34 * (filled - n)
            : Math.max(0.07, 0.16 - 0.03 * (n - Math.ceil(filled)))
      ctx.fillStyle = n < filled ? P.dark : P.accent === P.bg ? P.dark : P.accent
      ctx.beginPath()
      ctx.arc(pad + (i + 0.5) * cell, y + (j + 0.5) * cell, cell * r, 0, Math.PI * 2)
      ctx.fill()
    }
  y += size + 30
  ctx.fillStyle = P.dark
  const pct = `${formatNumber(Math.round(s.share), 0)} %`
  ctx.font = '900 44px Roboto, sans-serif'
  ctx.fillText(pct, pad, y + 36)
  const left = Math.max(0, s.target - s.current)
  ctx.font = '500 36px Roboto, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText(
    left > 0 ? `noch ${formatNumber(left, 0)}${s.unit ? ' ' + s.unit : ''}` : 'Ziel erreicht!',
    W - pad,
    y + 36
  )
  ctx.textAlign = 'left'
  if (s.text) {
    const f = wrapFit(ctx, s.text, '500', W - pad * 2, B - foot - (y + 70), 38, 24, 1.25)
    drawLines(ctx, f, pad, y + 70 + f.size, 1.25)
  }
}

/** One figure: the number as large as it fits, its unit, what it means and the source at the foot. */
function drawFact(
  ctx: Ctx,
  s: Extract<SeriesSlide, { type: 'fact' }>,
  d: SeriesDraw,
  W: number,
  H: number,
  T: number,
  B: number,
  pad: number
) {
  const P = d.pal,
    f = s.fact
  const band = Math.min(300, Math.round((B - T) * 0.22))
  dotRows(ctx, 0, B - band, W, H - B + band, P.accent, 30)
  logo(ctx, W - pad - 96, T + pad - 10, 96)
  let y = T + pad
  if (s.total > 1)
    y += boxLines(ctx, [`${s.index + 1}/${s.total}`], pad - 12, y, 44, '900', P.accent, P.onAccent) + 60
  else y += 120
  const label = f.label.trim()
  const foot = (d.sender === 'sales' && d.partner.trim() ? 110 : 40) + (f.source.trim() ? 50 : 0)
  // Measure label, number and text first, then centre the block above the dots.
  const fl = label ? wrapFit(ctx, label, '900', W - pad * 2 - 40, 220, 72, 40, 1.1) : null
  const flH = fl ? fl.lines.length * fl.size * 1.1 + 40 : 0
  const v = String(f.value).trim(),
    u = f.unit.trim()
  let ns = 340
  const widthAt = (n: number) => {
    ctx.font = `900 ${n}px Roboto, sans-serif`
    const vw = ctx.measureText(v).width
    ctx.font = `700 ${Math.round(n * 0.4)}px Roboto, sans-serif`
    return vw + (u ? ctx.measureText(' ' + u).width : 0)
  }
  while (ns > 80 && widthAt(ns) > W - pad * 2 - 30) ns -= 6
  const boxH = Math.round(ns * 1.02)
  const textRoom = B - band * 0.5 - foot - (y + flH + boxH + 40)
  const ft = f.text.trim() ? wrapFit(ctx, f.text.trim(), '500', W - pad * 2, textRoom, 44, 26, 1.28) : null
  const ftH = ft ? ft.lines.length * ft.size * 1.28 : 0
  const block = flH + boxH + 40 + ftH
  y += Math.max(0, (B - band - 20 - y - block) / 2)
  if (fl) {
    ctx.fillStyle = P.dark
    ctx.font = `900 ${fl.size}px Roboto, sans-serif`
    drawLines(ctx, fl, pad, y + fl.size, 1.1)
    y += flH
  }
  // The number with its unit on one box; the number shrinks until both fit the width.
  ctx.fillStyle = P.dark
  ctx.fillRect(pad - 12, y, widthAt(ns) + 40, boxH)
  ctx.fillStyle = P.onDark
  ctx.font = `900 ${ns}px Roboto, sans-serif`
  ctx.textBaseline = 'middle'
  ctx.fillText(v, pad + 8, y + boxH / 2 + ns * 0.04)
  if (u) {
    const vw = ctx.measureText(v).width
    ctx.font = `700 ${Math.round(ns * 0.4)}px Roboto, sans-serif`
    ctx.fillText(' ' + u, pad + 8 + vw, y + boxH / 2 + ns * 0.04)
  }
  ctx.textBaseline = 'alphabetic'
  y += boxH + 40
  if (ft) {
    ctx.fillStyle = P.dark
    ctx.font = `500 ${ft.size}px Roboto, sans-serif`
    drawLines(ctx, ft, pad, y + ft.size, 1.28)
  }
  if (f.source.trim()) {
    const src = /^quelle/i.test(f.source.trim()) ? f.source.trim() : 'Quelle: ' + f.source.trim()
    ctx.font = '500 26px Roboto, sans-serif'
    let line = src
    while (line.length > 8 && ctx.measureText(line).width > W - pad * 2 - 16) line = line.slice(0, -2)
    if (line !== src) line = line.trimEnd() + ' …'
    boxLines(ctx, [line], pad - 12, B - foot - 4, 26, '500', P.bg, P.dark, 1.4)
  }
}

/** Draws one slide of a series post at W × H (1080 × 1350). */
export function drawSeriesSlide(ctx: Ctx, s: SeriesSlide, d: SeriesDraw, W = SERIES_W, H = SERIES_H) {
  const P = d.pal,
    pad = 64
  // Story: text and logo keep out of Instagram's bars; backgrounds still fill the frame.
  const T = d.inset?.top ?? 0,
    B = H - (d.inset?.bottom ?? 0)
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = P.bg
  ctx.fillRect(0, 0, W, H)
  if (s.type === 'cover') {
    const has = s.photo >= 0 && d.photo(s.photo, 0, 0, W, H)
    if (!has) {
      ctx.fillStyle = P.dark
      ctx.fillRect(0, 0, W, H)
      dotField(ctx, 0, H * 0.45, W, H * 0.55, P.accent, 36, 0.15, 1.05)
    }
    logo(ctx, pad, T + pad, 120)
    let y = T + Math.min(300, Math.round((B - T) * 0.22))
    // The label shrinks to fit: «Wahl- und Abstimmungssonntag» is longer than the series' names.
    let ls = 76
    ctx.font = `900 ${ls}px Roboto, sans-serif`
    while (ls > 40 && ctx.measureText(s.label).width + ls * 0.56 > W - pad * 2 + 12) {
      ls -= 2
      ctx.font = `900 ${ls}px Roboto, sans-serif`
    }
    y += boxLines(ctx, [s.label], pad - 12, y, ls, '900', P.accent, P.onAccent) + 6
    if (s.sub) y += boxLines(ctx, [s.sub], pad - 12, y, 42, '700', P.dark, P.onDark) + 30
    else y += 30
    if (s.title) {
      const f = wrapFit(ctx, s.title, '900', W - pad * 2 - 40, s.list.length ? 260 : 420, 104, 48, 1.14)
      y += boxLines(ctx, f.lines, pad - 12, y, f.size, '900', P.bg, P.dark, 1.14) + 30
    }
    if (s.list.length) {
      const size = s.list.length > 4 ? 40 : 48,
        lh = Math.round(size * 1.5),
        boxH = s.list.length * lh + 40
      const top = Math.min(y, B - 150 - boxH)
      ctx.fillStyle = P.bg
      ctx.fillRect(pad - 12, top, W - pad * 2 + 24, boxH)
      ctx.font = `700 ${size}px Roboto, sans-serif`
      s.list.slice(0, 7).forEach((t, i) => {
        const cy = top + 20 + i * lh + lh / 2
        ctx.fillStyle = P.accent === '#FFFFFF' ? P.dark : P.accent
        ctx.beginPath()
        ctx.arc(pad + 16, cy, size * 0.22, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = P.dark
        ctx.textBaseline = 'middle'
        let line = t
        while (ctx.measureText(line).width > W - pad * 2 - 70 && line.length > 4) line = line.slice(0, -2)
        ctx.fillText(line === t ? t : line.trimEnd() + ' …', pad + 50, cy)
        ctx.textBaseline = 'alphabetic'
      })
    }
    if (has) creditTag(ctx, d.credit(s.photo), 0, B)
    presented(ctx, d, W, B)
    return
  }
  if (s.type === 'event') {
    const ev = s.event
    logo(ctx, W - pad - 96, T + pad - 10, 96)
    let y = T + pad
    if (ev.day.trim()) y += boxLines(ctx, [ev.day.trim()], pad - 12, y, 54, '900', P.accent, P.onAccent) + 28
    else y += 110
    const ph = ev.photo >= 0
    const phH = ph ? Math.min(520, Math.round((B - T) * 0.4)) : 0
    if (ph && d.photo(ev.photo, pad, y, W - pad * 2, phH)) {
      creditTag(ctx, d.credit(ev.photo), pad, y + phH)
      y += phH + 36
    } else if (ph) y += 0
    const info = eventInfo(ev),
      infoH = info.length ? info.length * 52 + 40 : 0,
      foot = d.sender === 'sales' && d.partner.trim() ? 110 : 40,
      limit = B - foot - infoH - 40
    ctx.fillStyle = P.dark
    const ft = wrapFit(
      ctx,
      ev.title,
      '900',
      W - pad * 2,
      Math.min(260, (limit - y) * 0.45),
      ph ? 84 : 104,
      44,
      1.1
    )
    drawLines(ctx, ft, pad, y + ft.size, 1.1)
    y += ft.lines.length * ft.size * 1.1 + 26
    if (ev.text.trim()) {
      ctx.fillStyle = P.dark
      const fx = wrapFit(ctx, ev.text, '500', W - pad * 2, limit - y, ph ? 40 : 48, 26, 1.32)
      drawLines(ctx, fx, pad, y + fx.size, 1.32)
      y += fx.lines.length * fx.size * 1.32 + 10
    }
    if (info.length) {
      const top = Math.round(y + 24)
      ctx.fillStyle = P.dark
      ctx.fillRect(pad - 12, top, W - pad * 2 + 24, infoH)
      info.forEach(([k, v], i) => {
        const by = top + 20 + i * 52 + 38
        ctx.fillStyle = P.onDark
        ctx.font = '700 34px Roboto, sans-serif'
        ctx.fillText(k, pad + 8, by)
        const kw = ctx.measureText(k + ' ').width
        ctx.font = '400 34px Roboto, sans-serif'
        let line = v
        while (ctx.measureText(line).width > W - pad * 2 - kw - 30 && line.length > 4)
          line = line.slice(0, -2)
        ctx.fillText(line === v ? v : line.trimEnd() + ' …', pad + 8 + kw, by)
      })
      y = top + infoH
    }
    // The space left below fills with the raster motif, its dots growing towards the bottom edge.
    const rest = Math.min(420, B - y - 40)
    if (rest > 120) dotRows(ctx, 0, B - rest, W, H - B + rest, P.accent, 30)
    presented(ctx, d, W, B)
    return
  }
  // A coat of arms, large and faint at the bottom left, under everything else.
  const emblem = (i: number) => {
    if (i < 0 || !d.emblem) return
    const sz = Math.round((B - T) * 0.5)
    d.emblem(i, -Math.round(sz * 0.12), B - Math.round(sz * 0.9), sz, sz)
  }
  if (s.type === 'race') {
    drawRace(ctx, s, d, W, H, T, B, pad, emblem)
    presented(ctx, d, W, B)
    return
  }
  if (s.type === 'vote') {
    emblem(s.emblem)
    const band = Math.min(260, Math.round((B - T) * 0.19))
    dotRows(ctx, 0, B - band, W, H - B + band, P.accent, 30)
    logo(ctx, W - pad - 96, T + pad - 10, 96)
    ctx.fillStyle = P.dark
    const fh = wrapFit(ctx, s.heading || 'Resultate', '900', W - pad * 2 - 120, 190, 80, 48, 1.08)
    drawLines(ctx, fh, pad, T + pad + fh.size, 1.08)
    let y = T + pad + fh.lines.length * fh.size * 1.08 + 40
    // Yes in the dark ink, no in the accent; the majority solid, the minority as the raster
    // gradient of «Grafik & Statistik», its dots growing towards the split.
    const noCol = P.accent === '#FFFFFF' || P.accent === P.bg ? P.dark : P.accent
    const legend = (x: number, label: string, color: string) => {
      ctx.fillStyle = color
      ctx.fillRect(x, y, 44, 44)
      ctx.fillStyle = P.dark
      ctx.font = '700 36px Roboto, sans-serif'
      ctx.fillText(label, x + 60, y + 34)
    }
    legend(pad, 'Ja', P.dark)
    legend(pad + 180, 'Nein', noCol)
    y += 100
    const n = Math.min(6, s.votes.length),
      room = B - band - 40 - y,
      step = Math.min(230 * Math.max(1, (B - T) / 1350), room / Math.max(1, n)),
      barH = Math.round(Math.min(96, step * 0.36)),
      valSize = Math.round(Math.min(44, barH * 0.62)),
      bw = W - pad * 2,
      cell = barH / 3
    s.votes.slice(0, n).forEach((v) => {
      ctx.fillStyle = P.dark
      const ft = wrapFit(ctx, v.title, '700', bw, step - barH - valSize * 1.5 - 18, 42, 24, 1.15)
      drawLines(ctx, ft, pad, y + ft.size, 1.15)
      const vy = y + ft.lines.length * ft.size * 1.15 + 8
      const by = vy + valSize * 1.3,
        yw = Math.round((bw * v.yes) / 100)
      const win = v.yes > 50 ? 'ja' : v.no > 50 ? 'nein' : ''
      // Shares above the bar: yes at the left edge, no at the right, the winner bold.
      ctx.textBaseline = 'middle'
      ctx.fillStyle = P.dark
      ctx.font = `${win === 'ja' ? 900 : 500} ${valSize}px Roboto, sans-serif`
      ctx.fillText(formatShare(v.yes, s.decimals) + ' Ja', pad, vy + valSize * 0.6)
      ctx.font = `${win === 'nein' ? 900 : 500} ${valSize}px Roboto, sans-serif`
      ctx.textAlign = 'right'
      ctx.fillText(formatShare(v.no, s.decimals) + ' Nein', pad + bw, vy + valSize * 0.6)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      rasterBar(ctx, pad, by, yw, barH, cell, P.dark, 'right', win === 'ja')
      rasterBar(ctx, pad + yw, by, bw - yw, barH, cell, noCol, 'left', win === 'nein')
      // The majority line at 50 %.
      ctx.fillStyle = P.dark
      ctx.fillRect(pad + bw / 2 - 2, by - 10, 4, barH + 20)
      y += step
    })
    presented(ctx, d, W, B)
    return
  }
  if (s.type === 'quote') {
    drawQuote(ctx, s.quote, d, W, H, T, B, pad)
    presented(ctx, d, W, B)
    return
  }
  if (s.type === 'progress') {
    drawProgress(ctx, s, d, W, H, T, B, pad)
    presented(ctx, d, W, B)
    return
  }
  if (s.type === 'fact') {
    drawFact(ctx, s, d, W, H, T, B, pad)
    presented(ctx, d, W, B)
    return
  }
  // cta
  ctx.fillStyle = P.dark
  ctx.fillRect(0, 0, W, H)
  dotField(ctx, 0, 0, W, H * 0.35, P.accent, 40, 0.9, 0.05)
  dotField(ctx, 0, H * 0.7, W, H * 0.3, P.accent, 40, 0.05, 0.9)
  const f = wrapFit(ctx, s.text, '900', W - pad * 2 - 40, (B - T) * 0.32, 92, 44, 1.14)
  const top = T + (B - T - f.lines.length * Math.round(f.size * 1.14)) / 2
  boxLines(ctx, f.lines, pad - 12, top, f.size, '900', P.bg, P.dark, 1.14)
  logo(ctx, (W - 120) / 2, B - (d.sender === 'sales' && d.partner.trim() ? 250 : 200), 120)
  presented(ctx, d, W, B)
}
