import { describe, expect, it } from 'vitest'
import rhein from './__fixtures__/facts-rhein.json'
import veloLast from './__fixtures__/facts-velo-last.json'
import velo from './__fixtures__/facts-velo.json'
import klima from './__fixtures__/facts-klima.json'
import bevoelkerung from './__fixtures__/facts-bevoelkerung.json'
import {
  addDays,
  bevoelkerungFact,
  klimaFacts,
  loadBaselFacts,
  localDay,
  localHour,
  rangeLabel,
  recordsQuery,
  rheinFact,
  siteName,
  sourceOf,
  veloFact
} from './baselfacts'

describe('dates', () => {
  it('reads Basel time and writes German ranges', () => {
    expect(localDay('2026-12-14T23:30:00+00:00')).toBe('2026-12-15')
    expect(localHour('2026-12-12T23:00:00+01:00')).toBe(23)
    expect(addDays('2026-12-01', -1)).toBe('2026-11-30')
    expect(rangeLabel('2026-12-08', '2026-12-14')).toBe(
      '8. bis 14. Dezember 2026'
    )
    expect(rangeLabel('2026-11-28', '2026-12-04')).toBe(
      '28. November bis 4. Dezember 2026'
    )
    expect(rangeLabel('2026-12-29', '2027-01-04')).toBe(
      '29. Dezember 2026 bis 4. Januar 2027'
    )
  })

  it('builds Opendatasoft queries in Basel time', () => {
    const u = new URL(
      recordsQuery('https://data.bs.ch/', '100046', { limit: '1' })
    )
    expect(u.pathname).toBe('/api/explore/v2.1/catalog/datasets/100046/records')
    expect(u.searchParams.get('timezone')).toBe('Europe/Zurich')
    expect(
      sourceOf({
        metas: { default: { publisher: 'Amt für Umwelt und Energie' } }
      })
    ).toBe('data.bs.ch, Amt für Umwelt und Energie')
    expect(sourceOf(null)).toBe('data.bs.ch')
  })
})

describe('facts from real answers', () => {
  it('Rhine temperature', () => {
    expect(rheinFact(rhein, 'data.bs.ch')).toEqual({
      key: 'rhein',
      label: 'So warm ist der Rhein',
      value: 7.9,
      decimals: 1,
      unit: '°C',
      text: 'Gemessen am 15. Dezember um 15.30 Uhr.',
      source: 'data.bs.ch',
      date: '2026-12-15'
    })
    expect(rheinFact({ results: [] }, '')).toBeNull()
  })

  it('busiest bike counter', () => {
    expect(siteName('354 Wettsteinbrücke')).toBe('Wettsteinbrücke')
    const f = veloFact(velo, '2026-12-06', '2026-12-12', 'data.bs.ch')
    expect(f).toMatchObject({
      label: 'Velos an der Zählstelle Wettsteinbrücke in einer Woche',
      unit: 'Velos',
      decimals: 0,
      text: 'Die Zählstelle mit den meisten Velos, beide Richtungen, 6. bis 12. Dezember 2026.'
    })
    expect(f!.value).toBeGreaterThan(1000)
  })

  it('climate week: warmest moment, rain and sun', () => {
    const f = klimaFacts(klima, 'data.bs.ch')
    expect(f.map((x) => x.key)).toEqual(['waerme', 'regen', 'sonne'])
    expect(f[0]).toMatchObject({
      value: 9.9,
      text: 'Am 10. Dezember, gemessen in Basel-Binningen.'
    })
    expect(f[2]!.unit).toBe('Stunden')
    expect(klimaFacts({ results: klima.results.slice(0, 3) }, '')).toEqual([])
  })

  it('residents with the change to the month before', () => {
    expect(bevoelkerungFact(bevoelkerung, 'data.bs.ch')).toMatchObject({
      value: 212379,
      text: 'Stand Ende Oktober 2026, plus 218 gegenüber dem Vormonat.',
      date: '2026-10-31'
    })
  })
})

describe('loadBaselFacts', () => {
  it('asks each dataset and keeps the figures that came', async () => {
    const asked: string[] = []
    const get = async (url: string) => {
      asked.push(url)
      const u = new URL(url)
      if (!u.pathname.endsWith('/records'))
        return { metas: { default: { publisher: 'Amt X' } } }
      if (u.pathname.includes('100046')) return rhein
      if (u.pathname.includes('100013'))
        return u.searchParams.get('select')!.startsWith('max') ? veloLast : velo
      if (u.pathname.includes('100254')) throw new Error('down')
      return bevoelkerung
    }
    const facts = await loadBaselFacts(get, 'https://data.bs.ch')
    expect(facts.map((f) => f.key)).toEqual(['rhein', 'velo', 'bevoelkerung'])
    expect(facts[0]!.source).toBe('data.bs.ch, Amt X')
    const week = asked.find((u) => u.includes('group_by=sitename'))!
    expect(new URL(week).searchParams.get('where')).toContain(
      "date'2026-12-06'"
    )
    expect(new URL(week).searchParams.get('where')).toContain(
      "date'2026-12-13'"
    )
  })
})
