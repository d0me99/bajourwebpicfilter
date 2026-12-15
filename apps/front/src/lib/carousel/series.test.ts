import {
  campaignProgress,
  factValue,
  factFromData,
  eventInfo,
  newSeriesPost,
  parseVotes,
  raceCandidates,
  raceFromElection,
  candidateLine,
  type Race,
  groupVotes,
  voteDecimals,
  formatShare,
  seriesCaption,
  seriesFileName,
  seriesPalette,
  seriesSlides,
  votePair,
  voteDayGroups,
  voteDayLabel,
  defaultVoteKeys,
  voteDayHeadline,
  voteProgress,
  voteState,
  swissDay,
  SALES_COLORS,
  type VoteDay,
  type VoteDayVote
} from './series'

describe('votePair', () => {
  it('rounds and always adds up to 100', () => {
    expect(votePair(38.4)).toEqual({ yes: 38.4, no: 61.6 })
    expect(votePair(55.55)).toEqual({ yes: 55.6, no: 44.4 })
    expect(votePair(120)).toEqual({ yes: 100, no: 0 })
    expect(votePair(-3)).toEqual({ yes: 0, no: 100 })
    expect(votePair(NaN)).toEqual({ yes: 0, no: 100 })
  })
})

describe('parseVotes', () => {
  it('turns pasted lines into rows, the share as typed', () => {
    expect(
      parseVotes('«Fairer Arbeitsmarkt» 38\nEinschränkung von Feuerwerk: 60 %\nAHV;\t44,6\n\nohne Zahl\n')
    ).toEqual([
      { title: '«Fairer Arbeitsmarkt»', yes: '38' },
      { title: 'Einschränkung von Feuerwerk', yes: '60' },
      { title: 'AHV', yes: '44,6' },
      { title: 'ohne Zahl', yes: '' }
    ])
  })

  it('skips a bare number', () => {
    expect(parseVotes('45')).toEqual([])
  })
})

describe('groupVotes / voteDecimals / formatShare', () => {
  it('reads the shares like «Grafik & Statistik» and keeps one decimal', () => {
    const votes = groupVotes({
      heading: 'BS',
      rows: [
        { title: 'A', yes: '38,25 %' },
        { title: 'B', yes: '55' },
        { title: '', yes: '40' },
        { title: 'C', yes: 'k. A.' }
      ]
    })
    expect(votes).toEqual([
      { title: 'A', yes: 38.3, no: 61.7 },
      { title: 'B', yes: 55, no: 45 }
    ])
    expect(voteDecimals(votes)).toBe(1)
    expect(voteDecimals(votes.slice(1))).toBe(0)
    expect(formatShare(38.3, 1)).toBe('38,3 %')
    expect(formatShare(55, 0)).toBe('55 %')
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
    p.votes[0]!.rows = [{ title: 'Vorlage A', yes: '40' }]
    const s = seriesSlides(p)
    expect(s.map((x) => x.type)).toEqual(['cover', 'vote', 'cta'])
    expect(s[0]).toMatchObject({ label: 'Abstimmungssonntag' })
    expect(seriesSlides({ ...p, label: ' Wahlsonntag ' })[0]).toMatchObject({ label: 'Wahlsonntag' })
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
    p.votes[0]!.rows = [
      { title: 'Vorlage A', yes: '40' },
      { title: 'Vorlage B', yes: '52,4' }
    ]
    expect(seriesCaption(p)).toContain('Vorlage A: 40,0 % Ja, 60,0 % Nein')
    expect(seriesCaption(p)).toContain('Vorlage B: 52,4 % Ja, 47,6 % Nein')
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

  it('writes rows, and notes what does not fit', () => {
    const { groups, notes } = voteDayGroups(day, ['CH', 'BL', 'XX'])
    expect(groups).toEqual([
      { heading: 'Schweiz', rows: [{ title: 'SRG-Initiative', yes: '38,1' }] },
      { heading: 'Basel-Landschaft', rows: [{ title: 'Solar-Initiative', yes: '32,4' }] }
    ])
    expect(groupVotes(groups[0]!)).toEqual([{ title: 'SRG-Initiative', yes: 38.1, no: 61.9 }])
    expect(notes.join(' ')).toMatch(/37,4 % für die Initiative, 62,6 % für den Gegenvorschlag/)
    expect(notes.join(' ')).toMatch(/Solar-Initiative.*Zwischenstand/)
    expect(notes.join(' ')).toMatch(/Kreislauf.*noch nicht ausgezählt/)
  })
})

describe('live state of a voting Sunday', () => {
  const vote = (yes: number | null, final: boolean): VoteDayVote => ({
    title: 'X',
    fullTitle: 'X',
    yes,
    final,
    accepted: null,
    tieBreak: false
  })
  const day: VoteDay = {
    date: '20261129',
    updated: '2026-11-29T14:05:00',
    groups: [
      { key: 'CH', heading: 'Schweiz', votes: [vote(44.8, true), vote(51.2, false)] },
      { key: 'BS', heading: 'Basel-Stadt', votes: [vote(null, false)] }
    ]
  }

  it('tells counted, partial and open votes apart', () => {
    expect(day.groups.flatMap((g) => g.votes).map(voteState)).toEqual(['final', 'partial', 'open'])
    expect(voteProgress(day)).toEqual({ final: 1, partial: 1, open: 1, total: 3 })
    expect(voteProgress(day, ['BS'])).toEqual({ final: 0, partial: 0, open: 1, total: 1 })
  })

  it('takes the day in Swiss time', () => {
    expect(swissDay(new Date('2026-11-28T23:30:00Z'))).toBe('20261129')
  })

  it('says how far today is, or that today has nothing yet', () => {
    const sunday = new Date('2026-11-29T13:10:00Z')
    expect(voteDayHeadline(day, sunday)).toBe(
      'Heute, 29. November 2026: 1 von 3 Vorlagen ausgezählt, 1 mit Zwischenstand, 1 noch offen.'
    )
    const nextSunday = new Date('2026-12-06T10:00:00Z')
    expect(voteDayHeadline(day, nextSunday)).toBe(
      'Für heute hat das BFS noch keine Resultate veröffentlicht. Neueste Resultate beim BFS: 29. November 2026.'
    )
    expect(voteDayHeadline(day, new Date('2026-12-08T10:00:00Z'))).toBe(
      'Neueste Resultate beim BFS: 29. November 2026.'
    )
  })
})

describe('Wahlsonntag', () => {
  const race = (patch: Partial<Race> = {}): Race => ({
    heading: 'Regierungsrat',
    mode: 'duell',
    unit: 'prozent',
    note: '',
    candidates: [
      { name: 'Anna A', party: 'SP', value: '51,3', photo: -1 },
      { name: 'Ben B', party: 'FDP', value: '48,7', photo: 2 },
      { name: '', party: '', value: '10', photo: -1 }
    ],
    ...patch
  })

  it('reads percent, picks the leader and skips empty rows', () => {
    const { list, winner } = raceCandidates(race())
    expect(list.map((c) => [c.name, c.label, c.photo])).toEqual([
      ['Anna A', '51,3 %', -1],
      ['Ben B', '48,7 %', 2]
    ])
    expect(winner).toBe(0)
  })

  it('turns votes into shares and labels with thousands', () => {
    const { list, winner } = raceCandidates(
      race({
        unit: 'stimmen',
        candidates: [
          { name: 'C', party: '', value: '3’311', photo: -1 },
          { name: 'D', party: 'GLP', value: '5128', photo: -1 }
        ]
      })
    )
    expect(list.map((c) => c.label)).toEqual(['3311 Stimmen', '5128 Stimmen'])
    expect(Math.round(list[1]!.share)).toBe(61)
    expect(winner).toBe(1)
  })

  it('«Gewählt ist» takes the first; a tie has no leader', () => {
    expect(raceCandidates(race({ mode: 'gewaehlt' })).winner).toBe(0)
    const tie = race({
      candidates: [
        { name: 'A', party: '', value: '50', photo: -1 },
        { name: 'B', party: '', value: '50', photo: -1 }
      ]
    })
    expect(raceCandidates(tie).winner).toBe(-1)
  })

  it('makes a cover, one slide per race and a caption', () => {
    const p = newSeriesPost('wahl')
    p.races = [race(), race({ heading: 'Leer', candidates: [] })]
    expect(seriesSlides(p).map((x) => x.type)).toEqual(['cover', 'race', 'cta'])
    expect(seriesSlides(p)[0]).toMatchObject({ label: 'Wahlsonntag', title: 'Die Resultate' })
    expect(seriesCaption(p)).toContain('Gewählt ist Anna A, SP.')
    expect(seriesCaption(p)).toContain('Ben B, FDP: 48,7 %')
    expect(candidateLine({ name: 'X', party: '' })).toBe('X')
  })

  it('turns loaded results into races', () => {
    const c = (name: string, votes: number, elected = false) => ({
      name,
      party: '',
      votes,
      elected,
      incumbent: false
    })
    const one = raceFromElection({
      heading: 'Regierungsrat Basel-Stadt, 2. Wahlgang',
      date: '2024-11-24',
      seats: 1,
      absoluteMajority: 0,
      turnout: 51.73,
      candidates: [c('Anna A', 19872), c('Esther K', 20907, true), c('Eric W', 900)]
    })
    expect(one).toMatchObject({ mode: 'gewaehlt', unit: 'stimmen', elected: 1 })
    expect(one.candidates[0]).toMatchObject({ name: 'Esther K', value: '20907' })
    expect(one.note).toBe('Stimmbeteiligung 51,7 %')

    const open = raceFromElection({
      heading: 'X',
      date: '',
      seats: 1,
      absoluteMajority: 20000,
      turnout: null,
      candidates: [c('A', 10), c('B', 30), c('C', 20), c('D', 5)]
    })
    expect(open.mode).toBe('duell')
    expect(open.candidates.map((x) => x.name)).toEqual(['B', 'C', 'A'])
    expect(open.note).toContain('2. Wahlgang')

    const seven = raceFromElection({
      heading: 'Regierungsrat Basel-Stadt',
      date: '',
      seats: 7,
      absoluteMajority: 23189,
      turnout: 44.79,
      candidates: [c('A', 300, true), c('B', 200, true), c('C', 100)]
    })
    expect(seven).toMatchObject({ mode: 'gewaehlt', elected: 2 })
    expect(seven.note).toBe('2 von 7 Sitzen besetzt · Absolutes Mehr 23’189 · Stimmbeteiligung 44,8 %')
    const p = newSeriesPost('wahl')
    p.races = [seven]
    expect(seriesSlides(p)[1]).toMatchObject({ type: 'race', elected: 2 })
    expect(seriesCaption(p)).toContain('Gewählt sind A; B.')
  })

  it('carries the coat of arms to the vote slide', () => {
    const p = newSeriesPost('abstimmung')
    p.votes[0] = { heading: 'Basel-Stadt', rows: [{ title: 'A', yes: '40' }], emblem: 3 }
    expect(seriesSlides(p)[1]).toMatchObject({ type: 'vote', emblem: 3 })
  })
})

describe('Zitat, Basel in Zahlen, Kampagne', () => {
  it('quote cards: one slide per quote, a cover only with a title', () => {
    const p = newSeriesPost('zitat')
    expect(seriesSlides(p)).toEqual([])
    p.quotes = [
      { text: ' Basel braucht mehr Bäume. ', name: 'Anna Muster', role: 'Stadtgärtnerin', photo: 2 },
      { text: '', name: 'Leer', role: '', photo: -1 }
    ]
    expect(seriesSlides(p).map((s) => s.type)).toEqual(['quote'])
    expect(seriesSlides(p)[0]).toMatchObject({ quote: { text: 'Basel braucht mehr Bäume.', photo: 2 } })
    p.title = 'Stimmen zum Budget'
    expect(seriesSlides(p).map((s) => s.type)).toEqual(['cover', 'quote'])
    expect(seriesCaption(p)).toContain('«Basel braucht mehr Bäume.»\n– Anna Muster, Stadtgärtnerin')
  })

  it('facts: cover listing them, one slide each, caption with the source', () => {
    const p = newSeriesPost('zahlen')
    p.facts = [
      { value: '16,4', unit: '°C', label: 'So warm ist der Rhein', text: '', source: 'data.bs.ch' },
      { value: '12’345', unit: 'Velos', label: 'Velos an der Wettsteinbrücke', text: '', source: '' },
      { value: '', unit: '', label: 'leer', text: '', source: '' }
    ]
    const sl = seriesSlides(p)
    expect(sl.map((s) => s.type)).toEqual(['cover', 'fact', 'fact', 'cta'])
    expect(sl[0]).toMatchObject({ list: ['So warm ist der Rhein', 'Velos an der Wettsteinbrücke'] })
    expect(sl[2]).toMatchObject({ index: 1, total: 2 })
    expect(factValue({ value: '16,4', unit: '°C' })).toBe('16,4 °C')
    expect(
      factFromData({
        key: 'bevoelkerung',
        label: 'Einwohner',
        value: 212379,
        decimals: 0,
        unit: '',
        text: 't',
        source: 's',
        date: '2026-10-31'
      })
    ).toEqual({ value: '212’379', unit: '', label: 'Einwohner', text: 't', source: 's' })
    expect(
      factFromData({
        key: 'r',
        label: '',
        value: 7.9,
        decimals: 1,
        unit: '°C',
        text: '',
        source: '',
        date: ''
      }).value
    ).toBe('7,9')
    expect(seriesCaption(p)).toContain('So warm ist der Rhein: 16,4 °C (Quelle: data.bs.ch)')
  })

  it('campaign: progress read from text, slide and caption', () => {
    expect(campaignProgress({ current: '732', target: '1’000' })).toEqual({
      current: 732,
      target: 1000,
      share: 73.2
    })
    expect(campaignProgress({ current: '5', target: '0' })).toBeNull()
    expect(campaignProgress({ current: '', target: '100' })).toBeNull()
    const p = newSeriesPost('kampagne')
    p.campaign = { ...p.campaign!, current: '732' }
    const sl = seriesSlides(p)
    expect(sl.map((s) => s.type)).toEqual(['cover', 'progress', 'cta'])
    expect(sl[1]).toMatchObject({ unit: 'Members', share: 73.2, heading: 'Unser Ziel' })
    expect(seriesCaption(p)).toContain('732 von 1000 Members – noch 268 bis zum Ziel.')
    p.campaign = { ...p.campaign!, current: '1200' }
    expect(seriesCaption(p)).toContain('Ziel erreicht. Danke!')
  })
})
