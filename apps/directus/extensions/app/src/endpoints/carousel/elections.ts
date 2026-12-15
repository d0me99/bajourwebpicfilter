// Election results of Basel-Stadt from its open data portal (data.bs.ch, Opendatasoft API, no key).
// Every election is its own dataset («Resultate der Regierungsratswahlen 20. Oktober 2024»); the
// Staatskanzlei publishes it on the day, usually shortly after noon. Only majority elections are
// read (one row per candidate and district with «stimmen» and «gewahlt»): proportional ones
// (Grosser Rat, Nationalrat) have lists and seats instead and do not fit the «Wahlsonntag» slides.

export const DEFAULT_BS_OPENDATA_URL = 'https://data.bs.ch'

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj | null =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const str = (v: unknown): string =>
  typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : ''
const num = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v.replace('%', '').trim())
    return Number.isFinite(n) ? n : null
  }
  return null
}

export function catalogUrl(base: string): string {
  const q = new URLSearchParams({
    where: 'search("Resultate der")',
    order_by: 'modified desc',
    limit: '60'
  })
  return `${base.replace(/\/$/, '')}/api/explore/v2.1/catalog/datasets?${q}`
}

export function recordsUrl(base: string, id: string): string {
  return `${base.replace(/\/$/, '')}/api/explore/v2.1/catalog/datasets/${id}/exports/json`
}

export function electionId(raw: unknown): string | null {
  const s = str(raw)
  return /^\d{5,7}$/.test(s) ? s : null
}

export interface ElectionEntry {
  id: string
  /** «Regierungsratswahlen 24. November 2024 (2. Wahlgang)». */
  title: string
  /** Day the dataset was published (ISO date), the newest first. */
  issued: string
}

// Fields every majority-election dataset of the current form carries.
const NEEDED = [
  'ganzer_name',
  'stimmen',
  'gewahlt',
  'wahlkreis_code',
  'wahlbezeichnung'
]

/** The majority elections in the catalogue, newest first. */
export function electionList(catalog: unknown): ElectionEntry[] {
  const out: ElectionEntry[] = []
  for (const r of arr(obj(catalog)?.['results'])) {
    const o = obj(r)
    if (!o) continue
    const id = str(o['dataset_id'])
    const metas = obj(o['metas'])
    const title = str(obj(metas?.['default'])?.['title'])
    if (!id || !/^Resultate der /.test(title)) continue
    const fields = new Set(arr(o['fields']).map((f) => str(obj(f)?.['name'])))
    if (!NEEDED.every((f) => fields.has(f))) continue
    const issued =
      str(obj(metas?.['dcat'])?.['issued']).slice(0, 10) ||
      str(obj(metas?.['default'])?.['modified']).slice(0, 10)
    out.push({ id, title: title.replace(/^Resultate der /, ''), issued })
  }
  return out.sort((a, b) =>
    a.issued < b.issued ? 1 : a.issued > b.issued ? -1 : 0
  )
}

// Party abbreviations that appear at the end of a candidate's «beruf» («…, Finanzdepartement, SP»).
const PARTIES = [
  'SP',
  'SVP',
  'FDP',
  'LDP',
  'GLP',
  'GLP BS',
  'Grüne',
  'GRÜNE',
  'BastA!',
  'BastA',
  'Mitte',
  'Die Mitte',
  'EVP',
  'PdA',
  'VA',
  'GB'
]

/** The party when the profession line ends with a known abbreviation, else empty. */
export function partyOf(beruf: string): string {
  const last = (beruf.split(',').pop() ?? '').trim()
  const hit = PARTIES.find((p) => p.toLowerCase() === last.toLowerCase())
  if (!hit) return ''
  return hit === 'GRÜNE'
    ? 'Grüne'
    : hit === 'Die Mitte'
      ? 'Mitte'
      : hit === 'BastA'
        ? 'BastA!'
        : hit === 'GLP BS'
          ? 'GLP'
          : hit
}

/** The party of a list that names one party only («Grünliberale Partei Basel-Stadt (glp BS)»). */
export function listParty(list: string): string {
  if (list.split(', ').length > 1) return '' // a joint list («SP, BastA!, GRÜNE») says nothing
  const abbr = [...list.matchAll(/\(([^)]+)\)/g)].map((m) =>
    (m[1] ?? '').trim()
  )
  if (abbr.length !== 1) return ''
  return partyOf(abbr[0] ?? '') || (abbr[0] ?? '')
}

/** Matches «Resultate der X» with «Kandidierende der X» despite «wahl»/«wahlen». */
export function electionKey(title: string): string {
  return title
    .replace(/^(Resultate|Kandidierende) der /, '')
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.slice(0, 12))
    .join(' ')
}

/** «Vorname Name» → party from a «Kandidierende der …» dataset (profession line, else the list). */
export function candidateParties(rows: unknown): Map<string, string> {
  const out = new Map<string, string>()
  for (const r of arr(rows)) {
    const o = obj(r)
    if (!o) continue
    const name = `${str(o['vorname'])} ${str(o['name'])}`.trim()
    const party =
      partyOf(str(o['zusatz'])) || listParty(str(o['listenbezeichnung']))
    if (name && party) out.set(name, party)
  }
  return out
}

/** «Regierungsratswahlen (2. Wahlgang)» → «Regierungsrat Basel-Stadt, 2. Wahlgang». */
export function electionHeading(name: string): string {
  let s = name.trim()
  const round = /\((\d\.\s*Wahlgang)\)/.exec(s)
  s = s.replace(/\s*\(\d\.\s*Wahlgang\)/, '').trim()
  s = s
    .replace(/^Wahl eines Mitglieds des Ständerates$/, 'Ständerat')
    .replace(/^(Ersatzwahlen?\s+)?Regierungsratswahlen?$/, (_m, e) =>
      e ? 'Ersatzwahl Regierungsrat' : 'Regierungsrat'
    )
    .replace(/^(Ersatzwahlen?\s+)?Regierungspräsidiumswahlen?$/, (_m, e) =>
      e ? 'Ersatzwahl Regierungspräsidium' : 'Regierungspräsidium'
    )
    .replace(/^Ersatzwahlen\b/, 'Ersatzwahl')
  if (
    /^(Ständerat|Regierungsrat|Regierungspräsidium|Ersatzwahl Regierungs)/.test(
      s
    )
  )
    s += ' Basel-Stadt'
  return round ? `${s}, ${(round[1] ?? '').replace(/\s+/g, ' ')}` : s
}

export interface ElectionCandidate {
  /** «Tanja Soland». */
  name: string
  party: string
  votes: number
  elected: boolean
  incumbent: boolean
}

export interface ElectionRace {
  heading: string
  /** ISO date of the election. */
  date: string
  seats: number
  /** 0 when the round needs none (second round: relative majority). */
  absoluteMajority: number
  /** Turnout in percent, or null. */
  turnout: number | null
  /** Elected first (by votes), then the others by votes. */
  candidates: ElectionCandidate[]
}

export interface Election {
  id: string
  title: string
  /** False while the dataset has no rows yet (published empty before the count). */
  counted: boolean
  races: ElectionRace[]
}

/**
 * The rows of one dataset as races, one per «wahlbezeichnung». Only the canton's total
 * (wahlkreis_code 1) counts; while it is missing the districts are added up.
 */
export function normalizeElection(
  id: string,
  title: string,
  rows: unknown,
  parties: Map<string, string> = new Map()
): Election {
  const list = arr(rows)
    .map(obj)
    .filter((r): r is Obj => r !== null && str(r['ganzer_name']) !== '')
  const byRace = new Map<string, Obj[]>()
  for (const r of list) {
    const k = str(r['wahlbezeichnung'])
    byRace.set(k, [...(byRace.get(k) ?? []), r])
  }
  const races: ElectionRace[] = []
  for (const [name, rs] of byRace) {
    const canton = rs.filter((r) => str(r['wahlkreis_code']) === '1')
    const use = canton.length
      ? canton
      : rs.filter((r) => str(r['wahlkreis_code']) !== '1')
    const people = new Map<string, ElectionCandidate>()
    for (const r of use) {
      const key = str(r['personen_id']) || str(r['ganzer_name'])
      const votes = num(r['stimmen']) ?? 0
      const had = people.get(key)
      if (had) {
        had.votes += votes
        had.elected ||= str(r['gewahlt']) === 'Gewählt'
        continue
      }
      const full =
        `${str(r['vorname'])} ${str(r['name'])}`.trim() || str(r['ganzer_name'])
      people.set(key, {
        name: full,
        party: partyOf(str(r['beruf'])) || parties.get(full) || '',
        votes,
        elected: str(r['gewahlt']) === 'Gewählt',
        incumbent: str(r['bisher']) === 'Bisher'
      })
    }
    const first = (canton[0] ?? use[0]) as Obj
    const candidates = [...people.values()].sort(
      (a, b) => Number(b.elected) - Number(a.elected) || b.votes - a.votes
    )
    // The round is sometimes only in the dataset's title.
    const round = /\((\d\.\s*Wahlgang)\)/.exec(title)
    const heading = electionHeading(name)
    races.push({
      heading:
        round && !/Wahlgang/.test(heading)
          ? `${heading}, ${round[1]}`
          : heading,
      date: str(first['wahltermin']).slice(0, 10),
      seats: num(first['anzahl_sitze']) ?? 1,
      absoluteMajority: canton.length ? (num(first['absolutes_mehr']) ?? 0) : 0,
      turnout: canton.length ? num(first['stimmbeteiligung']) : null,
      candidates
    })
  }
  return { id, title, counted: races.length > 0, races }
}

export type ElectionFetch = (url: string) => Promise<unknown | null>

/** GET JSON; 404 is «no such dataset». */
export function opendataClient(fetchImpl: typeof fetch = fetch): ElectionFetch {
  return async (url) => {
    const response = await fetchImpl(url, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(20000)
    })
    if (response.status === 404) return null
    if (!response.ok) throw new Error(`data.bs.ch answered ${response.status}`)
    return response.json()
  }
}

export async function loadElectionList(
  get: ElectionFetch,
  base: string
): Promise<ElectionEntry[]> {
  return electionList(await get(catalogUrl(base))).slice(0, 20)
}

/** One election by dataset id; null when it is not a majority election of the list. */
export async function loadElection(
  get: ElectionFetch,
  base: string,
  id: string
): Promise<Election | null> {
  const entry = (await loadElectionList(get, base)).find((e) => e.id === id)
  if (!entry) return null
  const rows = await get(recordsUrl(base, id))
  return normalizeElection(
    id,
    entry.title,
    rows ?? [],
    await loadParties(get, base, entry.title)
  )
}

/** Parties from the matching candidates' dataset; nothing when there is none (they stay editable). */
async function loadParties(
  get: ElectionFetch,
  base: string,
  title: string
): Promise<Map<string, string>> {
  try {
    const q = new URLSearchParams({
      where: 'search("Kandidierende der")',
      limit: '60'
    })
    const catalog = await get(
      `${base.replace(/\/$/, '')}/api/explore/v2.1/catalog/datasets?${q}`
    )
    const key = electionKey(title)
    const hit = arr(obj(catalog)?.['results'])
      .map(obj)
      .find(
        (o) =>
          o &&
          electionKey(str(obj(obj(o['metas'])?.['default'])?.['title'])) === key
      )
    if (!hit) return new Map()
    return candidateParties(await get(recordsUrl(base, str(hit['dataset_id']))))
  } catch {
    return new Map()
  }
}
