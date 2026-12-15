import {
  eventInfo,
  newSeriesPost,
  parseVotes,
  seriesCaption,
  seriesFileName,
  seriesPalette,
  seriesSlides,
  votePair,
  voteDayGroups,
  voteDayLabel,
  defaultVoteKeys,
  SALES_COLORS,
  type VoteDay,
  type VoteDayVote
} from './series'

describe('votePair', () => {
  it('rounds and always adds up to 100', () => {
    expect(votePair(38.4)).toEqual({ yes: 38, no: 62 })
    expect(votePair(55.5)).toEqual({ yes: 56, no: 44 })
    expect(votePair(120)).toEqual({ yes: 100, no: 0 })
    expect(votePair(-3)).toEqual({ yes: 0, no: 100 })
    expect(votePair(NaN)).toEqual({ yes: 0, no: 100 })
  })
})

describe('parseVotes', () => {
  it('reads one vote per line in the usual spellings', () => {
    expect(
      parseVotes('«Fairer Arbeitsmarkt» 38\nEinschränkung von Feuerwerk: 60 %\nAHV; 44,6\n\nohne Zahl\n')
    ).toEqual([
      { title: '«Fairer Arbeitsmarkt»', yes: 38, no: 62 },
      { title: 'Einschränkung von Feuerwerk', yes: 60, no: 40 },
      { title: 'AHV', yes: 45, no: 55 }
    ])
  })

  it('skips a bare number', () => {
    expect(parseVotes('45')).toEqual([])
  })
})

describe('eventInfo', () => {
  it('keeps the filled lines only', () => {
    expect(eventInfo({ when: 'Sa, 18 Uhr', where: ' ', price: 'Eintritt frei' })).toEqual([
      ['Wann?', 'Sa, 18 Uhr'],
      ['Wieviel?', 'Eintritt frei']
    ])
  })
})

describe('seriesSlides', () => {
  it('abstimmung: cover, one slide per group with votes, question', () => {
    const p = newSeriesPost('abstimmung')
    p.votes[0]!.lines = 'Vorlage A 40'
    const s = seriesSlides(p)
    expect(s.map((x) => x.type)).toEqual(['cover', 'vote', 'cta'])
  })

  it('kulturtipp: the event name becomes the cover title when none is set', () => {
    const p = newSeriesPost('kulturtipp')
    p.events[0]!.title = 'FOR SAND'
    p.cta = ''
    const s = seriesSlides(p)
    expect(s.map((x) => x.type)).toEqual(['cover', 'event'])
    expect(s[0]).toMatchObject({ title: 'FOR SAND', label: 'Kulturtipp' })
  })

  it('waslauft: the cover lists the events, then one slide per event', () => {
    const p = newSeriesPost('waslauft')
    p.events[0]!.title = 'Gospelchor'
    p.events[1]!.title = 'Weihnachtsmarkt'
    const s = seriesSlides(p)
    expect(s.map((x) => x.type)).toEqual(['cover', 'event', 'event', 'cta'])
    expect(s[0]).toMatchObject({ list: ['Gospelchor', 'Weihnachtsmarkt'] })
  })
})

describe('seriesCaption', () => {
  it('names the partner for sales posts only', () => {
    const p = newSeriesPost('kulturtipp', 'sales')
    p.events[0]!.title = 'Jubiläum'
    p.events[0]!.where = 'St. Jakob-Park'
    p.partner = 'Shopping Center St. Jakob-Park'
    expect(seriesCaption(p)).toContain('Wo? St. Jakob-Park')
    expect(seriesCaption(p)).toMatch(/In Zusammenarbeit mit Shopping Center St\. Jakob-Park\.$/)
    expect(seriesCaption({ ...p, sender: 'redaktion' })).not.toContain('Zusammenarbeit')
  })

  it('writes the vote results out', () => {
    const p = newSeriesPost('abstimmung')
    p.votes[0]!.lines = 'Vorlage A 40'
    expect(seriesCaption(p)).toContain('Vorlage A: 40 % Ja, 60 % Nein')
  })
})

describe('seriesPalette', () => {
  it('uses the bajour inks for the redaction and the partner green for sales', () => {
    expect(seriesPalette('redaktion', '#770A6A', '#FF0D63', '#FDDDD2')).toMatchObject({
      dark: '#770A6A',
      accent: '#FF0D63',
      bg: '#FDDDD2'
    })
    expect(seriesPalette('sales', '#770A6A', '#FF0D63', '#FDDDD2').accent).toBe(SALES_COLORS.accent)
  })
})

it('seriesFileName numbers from 01', () => {
  expect(seriesFileName('waslauft', 0)).toBe('waslauft-01.png')
})

describe('BFS results for «Abstimmungssonntag»', () => {
  const v = (title: string, yes: number | null, extra: Partial<VoteDayVote> = {}): VoteDayVote => ({
    title,
    fullTitle: title,
    yes,
    final: true,
    accepted: null,
    tieBreak: false,
    ...extra
  })
  const day: VoteDay = {
    date: '20260308',
    updated: '2026-03-08T17:00:00',
    groups: [
      {
        key: 'CH',
        heading: 'Schweiz',
        votes: [v('SRG-Initiative', 38.05), v('Stichfrage Bargeld', 37.36, { tieBreak: true })]
      },
      {
        key: 'BL',
        heading: 'Basel-Landschaft',
        votes: [v('Solar-Initiative', 32.43, { final: false }), v('Kreislauf', null)]
      },
      { key: 'CH-BS', heading: 'Basel-Stadt: Bundesvorlagen', votes: [v('SRG-Initiative', 28.9)] }
    ]
  }

  it('formats the date and picks the cantonal groups first', () => {
    expect(voteDayLabel('20260308')).toBe('8. März 2026')
    expect(voteDayLabel('x')).toBe('')
    expect(defaultVoteKeys(day)).toEqual(['BL', 'CH'])
  })

  it('writes lines parseVotes reads, and notes what does not fit', () => {
    const { groups, notes } = voteDayGroups(day, ['CH', 'BL', 'XX'])
    expect(groups).toEqual([
      { heading: 'Schweiz', lines: 'SRG-Initiative 38,1' },
      { heading: 'Basel-Landschaft', lines: 'Solar-Initiative 32,4' }
    ])
    expect(parseVotes(groups[0]!.lines)).toEqual([{ title: 'SRG-Initiative', yes: 38, no: 62 }])
    expect(notes.join(' ')).toMatch(/37,4 % für die Initiative, 62,6 % für den Gegenvorschlag/)
    expect(notes.join(' ')).toMatch(/Solar-Initiative.*Zwischenstand/)
    expect(notes.join(' ')).toMatch(/Kreislauf.*noch nicht ausgezählt/)
  })
})
