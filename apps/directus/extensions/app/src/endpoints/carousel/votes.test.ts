import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_VOTEINFO_URL,
  loadVoteDay,
  normalizeVoteDay,
  recentSundays,
  shortTitle,
  voteDate,
  voteFileUrl,
  voteinfoClient
} from './votes'

// Trimmed real BFS files: federal votes of 8 March 2026 (with Basel-Stadt and Basel-Landschaft
// only), cantonal votes of 14 June 2026 (Zurich, Basel-Stadt, Basel-Landschaft).
const fixture = (name: string): unknown =>
  JSON.parse(
    readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8')
  )
const eidg = fixture('votes-eidg.json')
const kant = fixture('votes-kant.json')

describe('voteDate / voteFileUrl / recentSundays', () => {
  it('reads both date spellings and refuses impossible dates', () => {
    expect(voteDate('2026-11-29')).toBe('20261129')
    expect(voteDate('20261129')).toBe('20261129')
    expect(voteDate('2026-02-30')).toBeNull()
    expect(voteDate('../etc')).toBeNull()
    expect(voteDate(undefined)).toBeNull()
  })

  it('builds the BFS file names', () => {
    expect(voteFileUrl(DEFAULT_VOTEINFO_URL + '/', '20261129', 'eidg')).toBe(
      'https://ogd-static.voteinfo-app.ch/v1/ogd/sd-t-17-02-20261129-eidgAbstimmung.json'
    )
    expect(voteFileUrl(DEFAULT_VOTEINFO_URL, '2026-11-29', 'kant')).toMatch(
      /-20261129-kantAbstimmung\.json$/
    )
  })

  it('lists Sundays back from today, today included when it is one', () => {
    expect(recentSundays(new Date('2026-12-15T12:00:00Z'), 3)).toEqual([
      '20261213',
      '20261206',
      '20261129'
    ])
    expect(recentSundays(new Date('2026-11-29T08:00:00Z'), 1)).toEqual([
      '20261129'
    ])
  })
})

describe('shortTitle', () => {
  it('takes the name the initiative gives itself', () => {
    expect(
      shortTitle('Volksinitiative «200 Franken sind genug! (SRG-Initiative)»')
    ).toBe('SRG-Initiative')
    expect(
      shortTitle(
        'Volksinitiative «Ja zu einer unabhängigen, freien Schweizer Währung (Bargeld ist Freiheit)»'
      )
    ).toBe('Bargeld ist Freiheit')
    expect(
      shortTitle('Volksinitiative «Für eine Einschränkung von Feuerwerk»')
    ).toBe('Für eine Einschränkung von Feuerwerk')
  })

  it('takes the law’s name and drops dates and «betreffend»', () => {
    expect(
      shortTitle(
        'Änderung des Bundesgesetzes über den zivilen Ersatzdienst (Zivildienstgesetz, ZDG)'
      )
    ).toBe('Zivildienstgesetz')
    expect(
      shortTitle('Gegenvorschlag des Grossen Rates vom 7. Januar 2026')
    ).toBe('Gegenvorschlag des Grossen Rates')
    expect(
      shortTitle(
        'Grossratsbeschluss vom 1. März 2026 betreffend neue Tramlinie'
      )
    ).toBe('Neue Tramlinie')
  })

  it('names counter-proposals and tie-breaks after their initiative', () => {
    expect(
      shortTitle('Initiative Tempo 30 auf Hauptstrassen: Gegenvorschlag')
    ).toBe('Gegenvorschlag Tempo 30 auf Hauptstrassen')
    expect(shortTitle('Bargeldinitiative und Gegenvorschlag: Stichfrage')).toBe(
      'Stichfrage Bargeldinitiative'
    )
    expect(shortTitle('Stichfrage zu Initiative und Gegenvorschlag')).toBe(
      'Stichfrage'
    )
  })

  it('keeps every title short', () => {
    expect(shortTitle('Wort '.repeat(30)).length).toBeLessThanOrEqual(60)
  })
})

describe('normalizeVoteDay', () => {
  const day = normalizeVoteDay(eidg, kant)

  it('groups federal, cantonal and federal-in-canton results', () => {
    expect(day.date).toBe('20260308')
    expect(day.groups.map((g) => g.key)).toEqual([
      'CH',
      'BS',
      'BL',
      'CH-BS',
      'CH-BL'
    ])
    expect(day.groups[1]?.heading).toBe('Basel-Stadt')
    expect(day.groups[3]?.heading).toBe('Basel-Stadt: Bundesvorlagen')
  })

  it('carries share, outcome and the tie-break flag', () => {
    const ch = day.groups[0]!.votes
    expect(ch.map((v) => v.title)).toEqual([
      'Bargeld ist Freiheit',
      'Gegenvorschlag zur Bargeldinitiative',
      'Stichfrage Bargeldinitiative',
      'SRG-Initiative',
      'Klimafonds-Initiative',
      'Bundesgesetz über die Individualbesteuerung'
    ])
    expect(ch[0]).toMatchObject({
      final: true,
      accepted: false,
      tieBreak: false
    })
    expect(ch[0]!.yes).toBeCloseTo(45.61, 1)
    expect(ch[2]?.tieBreak).toBe(true)
    const bs = day.groups[3]!.votes
    expect(bs[0]!.yes).toBeCloseTo(37.65, 1)
    expect(bs[1]?.accepted).toBe(true)
  })

  it('reads the cantonal file with numeric canton numbers', () => {
    const bs = day.groups[1]!.votes
    expect(bs[0]).toMatchObject({ title: 'Steuergesetz', accepted: true })
    expect(bs.find((v) => v.tieBreak)?.title).toBe('Stichfrage')
    expect(day.groups[2]!.votes.map((v) => v.title)).toContain(
      'Neue Ortsdurchfahrt Birsfelden'
    )
  })

  it('treats a vote that is still being counted as open', () => {
    const counting = structuredClone(eidg) as {
      schweiz: { vorlagen: Record<string, unknown>[] }
    }
    const v = counting.schweiz.vorlagen[0]!
    v['vorlageBeendet'] = false
    v['resultat'] = { gebietAusgezaehlt: false, jaStimmenInProzent: null }
    const open = normalizeVoteDay(counting, null).groups[0]!.votes[0]!
    expect(open).toMatchObject({ yes: null, final: false, accepted: null })
  })

  it('copes with missing or broken files', () => {
    expect(normalizeVoteDay(null, kant).groups.map((g) => g.key)).toEqual([
      'BS',
      'BL'
    ])
    expect(normalizeVoteDay('nonsense', 42).groups).toEqual([])
  })
})

describe('loadVoteDay', () => {
  const files: Record<string, unknown> = {
    [voteFileUrl(DEFAULT_VOTEINFO_URL, '20261129', 'eidg')]: eidg
  }
  const get = async (url: string) => files[url] ?? null

  it('finds the latest Sunday with results', async () => {
    const day = await loadVoteDay(
      get,
      DEFAULT_VOTEINFO_URL,
      null,
      new Date('2026-12-15T12:00:00Z')
    )
    expect(day?.groups[0]?.key).toBe('CH')
  })

  it('answers null for a day without files', async () => {
    expect(await loadVoteDay(get, DEFAULT_VOTEINFO_URL, '20261206')).toBeNull()
    expect(
      await loadVoteDay(
        get,
        DEFAULT_VOTEINFO_URL,
        null,
        new Date('2026-11-01'),
        3
      )
    ).toBeNull()
  })

  it('treats the server’s 403 for a missing file as «none», other errors as errors', async () => {
    const answer = (status: number) =>
      voteinfoClient(
        (async () => new Response('{}', { status })) as unknown as typeof fetch
      )
    expect(await answer(403)('x')).toBeNull()
    expect(await answer(200)('x')).toEqual({})
    await expect(answer(500)('x')).rejects.toThrow('500')
  })
})
