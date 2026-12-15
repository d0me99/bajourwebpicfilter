// Results of a Swiss voting Sunday from the open data of the Federal Statistical Office
// (BFS, «VoteInfo»): one JSON file for the federal votes (with the result of every canton)
// and one for the cantonal votes, published at ogd-static.voteinfo-app.ch on the day itself
// and updated while the votes are being counted. Read-only, no key, no AI.
//
// The editor gets ready-made lines for the «Abstimmungssonntag» series post: «Titel 38,2»
// per vote, grouped into Schweiz, Basel-Stadt and Basel-Landschaft.

export const DEFAULT_VOTEINFO_URL = 'https://ogd-static.voteinfo-app.ch/v1/ogd'

/** geoLevelnummer of the two cantons bajour.ch reports on. */
export const CANTONS = [
  { nr: '12', short: 'BS', name: 'Basel-Stadt' },
  { nr: '13', short: 'BL', name: 'Basel-Landschaft' }
] as const

export type VoteFileKind = 'eidg' | 'kant'

export function voteFileUrl(
  base: string,
  date: string,
  kind: VoteFileKind
): string {
  const file = kind === 'eidg' ? 'eidgAbstimmung' : 'kantAbstimmung'
  return `${base.replace(/\/+$/, '')}/sd-t-17-02-${date.replace(/-/g, '')}-${file}.json`
}

/** «2026-11-29» or «20261129» → «20261129»; anything else → null. */
export function voteDate(raw: unknown): string | null {
  const m = String(raw ?? '')
    .trim()
    .match(/^(\d{4})-?(\d{2})-?(\d{2})$/)
  if (!m) return null
  const [, y, mo, d] = m
  const date = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)))
  if (date.getUTCMonth() !== Number(mo) - 1 || date.getUTCDate() !== Number(d))
    return null
  return `${y}${mo}${d}`
}

/** The last `n` Sundays up to and including `today` (Swiss votes are always on a Sunday). */
export function recentSundays(today: Date, n: number): string[] {
  const d = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  )
  d.setUTCDate(d.getUTCDate() - d.getUTCDay())
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    out.push(d.toISOString().slice(0, 10).replace(/-/g, ''))
    d.setUTCDate(d.getUTCDate() - 7)
  }
  return out
}

// --- Titles ------------------------------------------------------------------------------

const MAX_TITLE = 60

function clip(s: string): string {
  if (s.length <= MAX_TITLE) return s
  const cut = s.slice(0, MAX_TITLE - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > 30 ? cut.slice(0, space) : cut).replace(/[\s,;:–-]+$/, '')}…`
}

/**
 * The official titles are long: «Volksinitiative «200 Franken sind genug! (SRG-Initiative)»».
 * The short name the newsroom uses is usually in them: the initiative's own name in brackets,
 * the law's name in brackets, or the text in guillemets. Never invents a name; the editor
 * can still change every line.
 */
export function shortTitle(title: string): string {
  const t = String(title ?? '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!t) return ''
  // Basel-Landschaft: «Initiative Tempo 30 auf Hauptstrassen: Gegenvorschlag» / «…: Stichfrage»
  const part = t.match(/^(.+?):\s*(Gegenvorschlag|Stichfrage)$/i)
  if (part?.[1]) {
    const base = part[1]
      .replace(/\s+und\s+Gegenvorschlag$/i, '')
      .replace(/^(?:Gesetzes|Verfassungs|Volks)?initiative\s+/i, '')
    return clip(
      `${part[2] === 'Stichfrage' ? 'Stichfrage' : 'Gegenvorschlag'} ${base}`
    )
  }
  if (/^Stichfrage\b/i.test(t)) return 'Stichfrage'
  const brackets = [...t.matchAll(/\(([^()]+)\)/g)].map((m) =>
    (m[1] ?? '').trim()
  )
  // «(SRG-Initiative)», «(Klybeckinsel-Volksinitiative)», «(Gegenvorschlag zur Bargeldinitiative)»
  const named = brackets.find(
    (b) => /^[\p{L}-]*initiative$/iu.test(b) || /^Gegenvorschlag\b/i.test(b)
  )
  if (named) return clip(named)
  // «(Zivildienstgesetz, ZDG)», «(Steuergesetz, StG)»
  const law = brackets
    .map((b) => (b.split(',')[0] ?? '').trim())
    .find((b) => /^\p{Lu}\p{L}*gesetz$/u.test(b))
  if (law) return law
  // «Volksinitiative «Für eine Einschränkung von Feuerwerk»»
  const quoted = t.match(/«\s*([^«»]+?)\s*»/)
  if (quoted?.[1]) {
    // «… mit Münzen oder Banknoten (Bargeld ist Freiheit)»: a short name in the last bracket
    const own = quoted[1].match(/\(([^()]{3,32})\)$/)?.[1]
    return clip(own ?? quoted[1].replace(/\s*\([^()]*\)\s*$/, '').trim())
  }
  // «Grossratsbeschluss vom 7. Januar 2026 betreffend Finanzierung …»
  const about = t.match(/\bbetreffend\s+(.+)$/i)
  const rest = (about?.[1] ?? t)
    .replace(/\s*\([^()]*\)/g, '')
    .replace(/\s+vom\s+\d{1,2}\.\s*\p{L}+\s+\d{4}/gu, '')
    .trim()
  return clip(rest.charAt(0).toUpperCase() + rest.slice(1))
}

// --- Normalising -------------------------------------------------------------------------

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj | null =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const num = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null

function germanTitle(v: Obj): string {
  const titles = arr(v['vorlagenTitel']).map(obj)
  const de = titles.find((t) => t?.['langKey'] === 'de')?.['text']
  return typeof de === 'string' ? de.trim() : ''
}

export interface VoteResult {
  title: string
  /** The official title, for the editor to check against. */
  fullTitle: string
  /** Yes share in percent, null while nothing is counted. */
  yes: number | null
  /** All municipalities counted. */
  final: boolean
  accepted: boolean | null
  /** A tie-break question: the share is for the initiative, not «yes». */
  tieBreak: boolean
}

export interface VoteGroupResult {
  key: string
  heading: string
  votes: VoteResult[]
}

export interface VoteDay {
  date: string
  /** When the BFS last updated the files. */
  updated: string
  groups: VoteGroupResult[]
}

function result(
  v: Obj,
  res: Obj | null,
  tieBreak: boolean,
  final: boolean,
  accepted: boolean | null
): VoteResult {
  const fullTitle = germanTitle(v)
  return {
    title: shortTitle(fullTitle),
    fullTitle,
    yes: num(res?.['jaStimmenInProzent']),
    final,
    accepted,
    tieBreak
  }
}

const order = (v: Obj): number => num(v['reihenfolgeAnzeige']) ?? 0
const bool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null)

/**
 * Both BFS files → groups of votes: «Schweiz» (federal votes, national result), the cantonal
 * votes of Basel-Stadt and Basel-Landschaft, and the federal votes as they came out in each
 * of the two cantons. Empty groups are left out. Either file may be missing (null).
 */
export function normalizeVoteDay(eidg: unknown, kant: unknown): VoteDay {
  const e = obj(eidg)
  const k = obj(kant)
  const federal = arr(obj(e?.['schweiz'])?.['vorlagen'])
    .map(obj)
    .filter((v): v is Obj => v !== null)
    .sort((a, b) => order(a) - order(b))
  const groups: VoteGroupResult[] = []

  // vorlagenArtId 6 is a federal tie-break question.
  const fedTie = (v: Obj) => num(v['vorlagenArtId']) === 6
  groups.push({
    key: 'CH',
    heading: 'Schweiz',
    votes: federal.map((v) => {
      const res = obj(v['resultat'])
      const final =
        v['vorlageBeendet'] === true && res?.['gebietAusgezaehlt'] === true
      return result(
        v,
        res,
        fedTie(v),
        final,
        final ? bool(v['vorlageAngenommen']) : null
      )
    })
  })

  const cantons = arr(k?.['kantone']).map(obj)
  for (const c of CANTONS) {
    const own = cantons.find((x) => String(x?.['geoLevelnummer']) === c.nr)
    const votes = arr(own?.['vorlagen'])
      .map(obj)
      .filter((v): v is Obj => v !== null)
      .sort((a, b) => order(a) - order(b))
      .map((v) => {
        const res = obj(v['resultat'])
        const final =
          v['vorlageBeendet'] === true || res?.['gebietAusgezaehlt'] === true
        return result(
          v,
          res,
          /stichfrage/i.test(germanTitle(v)),
          final,
          final ? bool(v['vorlageAngenommen']) : null
        )
      })
    groups.push({ key: c.short, heading: c.name, votes })
  }

  for (const c of CANTONS) {
    groups.push({
      key: `CH-${c.short}`,
      heading: `${c.name}: Bundesvorlagen`,
      votes: federal.map((v) => {
        const res = obj(
          arr(v['kantone'])
            .map(obj)
            .find((x) => String(x?.['geoLevelnummer']) === c.nr)?.[
            'resultat'
          ] ?? null
        )
        const final = res?.['gebietAusgezaehlt'] === true
        const yes = num(res?.['jaStimmenInProzent'])
        // A canton «accepts» when its own yes share is over half.
        return result(
          v,
          res,
          fedTie(v),
          final,
          final && yes !== null && !fedTie(v) ? yes > 50 : null
        )
      })
    })
  }

  const date = String(e?.['abstimmtag'] ?? k?.['abstimmtag'] ?? '')
  const stamps = [e?.['timestamp'], k?.['timestamp']].filter(
    (s): s is string => typeof s === 'string'
  )
  return {
    date,
    updated: stamps.sort().at(-1) ?? '',
    groups: groups.filter((g) => g.votes.length > 0)
  }
}

// --- Fetching ----------------------------------------------------------------------------

export type VoteFetch = (url: string) => Promise<unknown | null>

/** GET a BFS file; null when it does not exist (the server answers 403/404 then). */
export function voteinfoClient(fetchImpl: typeof fetch = fetch): VoteFetch {
  return async (url) => {
    const response = await fetchImpl(url, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(20000)
    })
    if (response.status === 403 || response.status === 404) return null
    if (!response.ok) throw new Error(`VoteInfo answered ${response.status}`)
    return response.json()
  }
}

/**
 * The results of one Sunday, or of the latest Sunday with federal votes among the last
 * `weeks` when no date is given. null when there is nothing for that day.
 */
export async function loadVoteDay(
  get: VoteFetch,
  base: string,
  date: string | null,
  today = new Date(),
  weeks = 20
): Promise<VoteDay | null> {
  const dates = date ? [date] : recentSundays(today, weeks)
  for (const d of dates) {
    const [eidg, kant] = await Promise.all([
      get(voteFileUrl(base, d, 'eidg')),
      get(voteFileUrl(base, d, 'kant'))
    ])
    if (eidg === null && kant === null) continue
    const day = normalizeVoteDay(eidg, kant)
    return { ...day, date: day.date || d }
  }
  return null
}
