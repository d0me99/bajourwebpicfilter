import { describe, expect, it } from 'vitest'
import catalog from './__fixtures__/elections-catalog.json'
import rr from './__fixtures__/election-bs-rr.json'
import rr2 from './__fixtures__/election-bs-rr2.json'
import candCatalog from './__fixtures__/candidates-catalog.json'
import candRr from './__fixtures__/candidates-bs-rr.json'
import {
  candidateParties,
  catalogUrl,
  electionKey,
  listParty,
  electionHeading,
  electionId,
  electionList,
  loadElection,
  normalizeElection,
  partyOf,
  recordsUrl
} from './elections'

describe('electionList', () => {
  it('keeps majority elections only, newest first', () => {
    const list = electionList(catalog)
    const ids = list.map((e) => e.id)
    expect(ids[0]).toBe('100557')
    expect(ids).toContain('100407')
    expect(ids).toContain('100282')
    // Proportional (no «stimmen»), old form (no «wahlkreis_code») and unrelated datasets are left out.
    expect(ids).not.toContain('100399')
    expect(ids).not.toContain('100488')
    expect(ids).not.toContain('100102')
    expect(ids).not.toContain('100133')
    expect(ids).not.toContain('100013')
    expect(list.find((e) => e.id === '100407')?.title).toBe(
      'Regierungsratswahlen 24. November 2024 (2. Wahlgang)'
    )
  })
})

describe('electionHeading', () => {
  it('shortens the official names', () => {
    expect(electionHeading('Regierungsratswahlen (2. Wahlgang)')).toBe(
      'Regierungsrat Basel-Stadt, 2. Wahlgang'
    )
    expect(electionHeading('Regierungsratswahlen')).toBe(
      'Regierungsrat Basel-Stadt'
    )
    expect(electionHeading('Wahl eines Mitglieds des Ständerates')).toBe(
      'Ständerat Basel-Stadt'
    )
    expect(
      electionHeading('Ersatzwahl eines Appellationsgerichtspräsidiums')
    ).toBe('Ersatzwahl eines Appellationsgerichtspräsidiums')
  })
})

describe('partyOf', () => {
  it('reads a known abbreviation at the end of the profession line', () => {
    expect(
      partyOf('Dr.iur., Regierungsrätin, Vorsteherin Finanzdepartement, SP')
    ).toBe('SP')
    expect(partyOf('Juristin, Grossrätin, Grüne')).toBe('Grüne')
    expect(partyOf('Dr.iur., Advokat')).toBe('')
    expect(partyOf('')).toBe('')
  })
})

describe('normalizeElection', () => {
  it('reads the canton total of a second round with one seat', () => {
    const e = normalizeElection('100407', 'Regierungsratswahlen …', rr2)
    expect(e.counted).toBe(true)
    expect(e.races).toHaveLength(1)
    const r = e.races[0]!
    expect(r.heading).toBe('Regierungsrat Basel-Stadt, 2. Wahlgang')
    expect(r.date).toBe('2024-11-24')
    expect(r.seats).toBe(1)
    expect(r.candidates).toHaveLength(4)
    expect(r.candidates[0]).toMatchObject({
      name: 'Esther Keller',
      elected: true,
      incumbent: true
    })
    expect(r.candidates.filter((c) => c.elected)).toHaveLength(1)
    // Canton total, not the sum of canton and districts.
    expect(r.candidates.find((c) => c.name === 'Anina Ineichen')?.votes).toBe(
      19872
    )
    expect(r.turnout).toBeCloseTo(51.73)
  })

  it('puts the elected first in a seven-seat election', () => {
    const r = normalizeElection('100400', 'Regierungsratswahlen …', rr)
      .races[0]!
    expect(r.seats).toBe(7)
    expect(r.absoluteMajority).toBe(23189)
    const elected = r.candidates.filter((c) => c.elected)
    expect(elected.length).toBe(6)
    expect(r.candidates.slice(0, 6).every((c) => c.elected)).toBe(true)
    expect(r.candidates[0]).toMatchObject({
      name: 'Tanja Soland',
      party: 'SP',
      votes: 34165
    })
    expect(r.candidates[6]!.votes).toBeGreaterThanOrEqual(
      r.candidates[7]!.votes
    )
  })

  it('adds up the districts while the canton total is missing', () => {
    const districts = (rr2 as Record<string, unknown>[]).filter(
      (x) => x['wahlkreis_code'] !== '1'
    )
    const r = normalizeElection('100407', 't', districts).races[0]!
    expect(r.candidates.find((c) => c.name === 'Anina Ineichen')?.votes).toBe(
      19872
    )
    expect(r.turnout).toBeNull()
  })

  it('reports an empty dataset as not counted', () => {
    expect(normalizeElection('1', 't', []).counted).toBe(false)
  })
})

describe('loadElection', () => {
  const base = 'https://data.example'
  const get = async (url: string) =>
    url === catalogUrl(base)
      ? catalog
      : url === recordsUrl(base, '100407')
        ? rr2
        : null

  it('loads a listed election', async () => {
    const e = await loadElection(get, base, '100407')
    expect(e?.races[0]?.candidates[0]?.name).toBe('Esther Keller')
  })

  it('refuses ids that are not majority elections of the list', async () => {
    expect(await loadElection(get, base, '100399')).toBeNull()
  })

  it('validates ids', () => {
    expect(electionId('100407')).toBe('100407')
    expect(electionId('../x')).toBeNull()
    expect(electionId('')).toBeNull()
  })
})

describe('parties from the candidates', () => {
  it('reads the profession line, else a single-party list', () => {
    expect(listParty('Grünliberale Partei Basel-Stadt (glp BS)')).toBe('GLP')
    expect(
      listParty(
        'Sozialdemokratische Partei Basel-Stadt (SP), BastA! - Basels starke Alternative!'
      )
    ).toBe('')
    const m = candidateParties(candRr)
    expect(m.get('Anina Ineichen')).toBe('Grüne')
    expect(m.get('Oliver Bolliger')).toBe('BastA!')
    expect(m.get('Esther Keller')).toBe('GLP')
    expect(m.has('Conradin Cramer')).toBe(false)
  })

  it('matches results and candidates by title', () => {
    expect(
      electionKey('Resultate der Regierungspräsidiumswahl 20. Oktober 2024')
    ).toBe(
      electionKey(
        'Kandidierende der Regierungspräsidiumswahlen 20. Oktober 2024'
      )
    )
    expect(electionKey('Regierungsratswahlen 20. Oktober 2024')).not.toBe(
      electionKey(
        'Kandidierende der Regierungspräsidiumswahlen 20. Oktober 2024'
      )
    )
  })

  it('fills the parties when loading', async () => {
    const base = 'https://data.example'
    const get = async (url: string) =>
      url === catalogUrl(base)
        ? catalog
        : url.includes('Kandidierende')
          ? candCatalog
          : url === recordsUrl(base, '100400')
            ? rr
            : url === recordsUrl(base, '100386')
              ? candRr
              : null
    const e = await loadElection(get, base, '100400')
    const c = e?.races[0]?.candidates ?? []
    expect(c.find((x) => x.name === 'Kaspar Sutter')?.party).toBe('SP')
    expect(c.find((x) => x.name === 'Esther Keller')?.party).toBe('GLP')
  })

  it('takes the round from the title when the name lacks it', () => {
    const rows = (rr2 as Record<string, unknown>[]).map((r) => ({
      ...r,
      wahlbezeichnung: 'Ersatzwahl X'
    }))
    expect(
      normalizeElection(
        '1',
        'Ersatzwahl X 1. November 2026 (2. Wahlgang)',
        rows
      ).races[0]?.heading
    ).toBe('Ersatzwahl X, 2. Wahlgang')
  })
})
