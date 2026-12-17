import { breakAt, deckNotes, flowText, MIN_TEXT, type Measure } from './flow'

// Every letter half as wide as the type is high.
const measure: Measure = (t, size) => t.length * size * 0.5
const box = (h: number) => () => ({ w: 936, h })
const sentence = 'Ich finde, die Stadt soll hier mehr Bäume pflanzen und weniger Asphalt verlegen.'
const long = Array.from({ length: 12 }, () => sentence).join(' ')

describe('flowText', () => {
  it('keeps a short text on one page in the largest type', () => {
    expect(flowText(measure, 'Ja.', box(600), { max: 64, lh: 1.15 })).toEqual({ size: 64, pages: ['Ja.'] })
  })

  it('makes the type smaller before it turns the page', () => {
    const f = flowText(measure, sentence + ' ' + sentence, box(300), { max: 64, lh: 1.15 })
    expect(f.pages).toHaveLength(1)
    expect(f.size).toBeLessThan(64)
    expect(f.size).toBeGreaterThanOrEqual(MIN_TEXT)
  })

  it('goes on on another page after a full sentence and loses no word', () => {
    const f = flowText(measure, long, box(400), { max: 64, lh: 1.15 })
    expect(f.pages.length).toBeGreaterThan(1)
    expect(f.pages.join(' ')).toBe(long)
    expect(f.pages.every((p) => p.endsWith('.'))).toBe(true)
    expect(f.size).toBeGreaterThanOrEqual(MIN_TEXT)
  })

  it('uses the room of each page', () => {
    const f = flowText(measure, long, (i) => ({ w: 936, h: i === 0 ? 200 : 900 }), { max: 64, lh: 1.15 })
    expect(f.pages).toHaveLength(2)
    expect(f.pages[0]!.length).toBeLessThan(f.pages[1]!.length)
  })

  it('splits a sentence longer than a page without losing it', () => {
    const endless = 'und dann kam noch etwas dazu '.repeat(60).trim()
    const f = flowText(measure, endless, box(400), { max: 64, lh: 1.15 })
    expect(f.pages.length).toBeGreaterThan(1)
    expect(f.pages.join(' ')).toBe(endless)
  })

  it('breaks a long link instead of making everything small, and copes with an empty text', () => {
    const link = 'https://bajour.ch/' + 'abc-'.repeat(20) + 'ende'
    const f = flowText(measure, 'Siehe ' + link, box(400), { max: 64, lh: 1.15 })
    expect(f.size).toBeGreaterThanOrEqual(MIN_TEXT)
    expect(f.pages.join('').replace(/\s/g, '')).toBe('Siehe' + link)
    expect(flowText(measure, '  ', box(400), { max: 64, lh: 1.15 }).pages).toEqual([''])
  })
})

describe('breakAt', () => {
  it('does not take a date or an abbreviation for the end of a sentence', () => {
    const w = 'Das Fest am 23. August bei St. Alban war schön. Danach regnete'.split(' ')
    expect(breakAt(w, 11)).toBe(10)
    expect(breakAt('eins zwei drei am 23. August'.split(' '), 5)).toBe(5)
  })

  it('falls back to a clause', () => {
    expect(breakAt('eins zwei drei vier, fünf sechs'.split(' '), 5)).toBe(4)
  })
})

describe('deckNotes', () => {
  it('says nothing about a normal carousel', () => {
    expect(deckNotes({ count: 8 })).toEqual([])
  })

  it('warns about too many slides, missing and changed words', () => {
    expect(deckNotes({ count: 12 })).toMatchObject([{ warn: false }])
    expect(deckNotes({ count: 21 })[0]).toEqual({
      warn: true,
      text: '21 Slides: Instagram erlaubt höchstens 20.'
    })
    const n = deckNotes({ count: 8, cut: [2], changed: [4, 5], shortened: [6, 7, 8] })
    expect(n.map((x) => x.warn)).toEqual([true, true, false])
    expect(n[0]!.text).toMatch(/^Slide 2: /)
    expect(n[1]!.text).toMatch(/^Slides 4 und 5: /)
    expect(n[2]!.text).toMatch(/^Slides 6, 7 und 8: /)
  })
})
