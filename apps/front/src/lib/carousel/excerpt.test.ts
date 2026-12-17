import { excerpt, firstSentences, quoteState, toggleSentence } from './excerpt'

const full = 'Ich bin dafür. Aber nur mit Regeln. Das Dorf St. Alban zeigt es.\n\nSonst nicht!'

describe('excerpt', () => {
  it('marks every gap and keeps the wording and the order', () => {
    expect(excerpt(full, [0, 1, 2, 3])).toBe(full.replace('\n\n', ' '))
    expect(excerpt(full, [3, 0])).toBe('Ich bin dafür. […] Sonst nicht!')
    expect(excerpt(full, [1])).toBe('[…] Aber nur mit Regeln. […]')
  })

  it('starts with the first sentences, at least one', () => {
    expect(firstSentences(full, 40)).toEqual([0, 1])
    expect(firstSentences(full, 3)).toEqual([0])
    expect(firstSentences('')).toEqual([])
  })

  it('switches sentences, but never the last one off', () => {
    expect(toggleSentence([0, 2], 1)).toEqual([0, 1, 2])
    expect(toggleSentence([0, 2], 0)).toEqual([2])
    expect(toggleSentence([2], 2)).toEqual([2])
  })
})

describe('quoteState', () => {
  it('tells a whole, a shortened and a changed answer apart', () => {
    expect(quoteState('«' + full + '»', full)).toBe('ganz')
    expect(quoteState('«' + excerpt(full, [0, 3]) + '»', full)).toBe('gekuerzt')
    expect(quoteState('«Ich bin dafür.»', full)).toBe('gekuerzt')
    expect(quoteState('«Ich bin dagegen.»', full)).toBe('geaendert')
    expect(quoteState('«Sonst nicht! […] Ich bin dafür.»', full)).toBe('geaendert')
    expect(quoteState('«»', full)).toBe('geaendert')
  })

  it('copes with an answer that itself starts with a quotation', () => {
    const q = '«Nie» sagen viele. Ich nicht.'
    expect(quoteState('«' + q + '»', q)).toBe('ganz')
  })
})
