import { bareQuote, creditLine, creditText, fallbackCaption, findQuotes, slideFileName, splitLead } from './text'

describe('splitLead', () => {
  it('groups sentences up to about 140 characters', () => {
    const lead =
      'Am Kunstmuseum-Kreisel weist neu ein Schild darauf hin, dass Autos nur noch in Ausnahmefällen Richtung Bankverein fahren dürfen. Das ist noch nicht allen bewusst.'
    expect(splitLead(lead)).toEqual([
      'Am Kunstmuseum-Kreisel weist neu ein Schild darauf hin, dass Autos nur noch in Ausnahmefällen Richtung Bankverein fahren dürfen.',
      'Das ist noch nicht allen bewusst.'
    ])
  })
  it('does not split after dates or abbreviations', () => {
    expect(splitLead('Per 23. Februar 2027 tritt er zurück. Am St. Alban-Graben ist es ruhig.')).toEqual([
      'Per 23. Februar 2027 tritt er zurück. Am St. Alban-Graben ist es ruhig.'
    ])
  })
  it('returns nothing for empty text', () => {
    expect(splitLead('')).toEqual([])
  })
})

describe('credits', () => {
  it('labels collages and missing credits', () => {
    expect(creditText('Anna Muster')).toBe('Foto: Anna Muster')
    expect(creditText('Collage: Bajour')).toBe('Bild: Collage: Bajour')
    expect(creditText('')).toBe('Foto: Credit fehlt')
  })
  it('lists each credit once', () => {
    expect(creditLine(['A', 'B', 'A'])).toBe('Fotos: A, B')
    expect(creditLine(['A', ''])).toBe('Foto: A, (Credit fehlt)')
    expect(creditLine([])).toBe('')
  })
})

describe('quotes', () => {
  it('finds statements in guillemets', () => {
    const body = 'Sie sagt: «Wir stellen das auch fest und schauen genau hin, jeden Tag.» Kurz: «Ja.»'
    expect(findQuotes(body)).toEqual([{ text: '«Wir stellen das auch fest und schauen genau hin, jeden Tag.»', author: '' }])
    expect(bareQuote('«Ja.»')).toBe('Ja.')
  })
})

describe('fallbackCaption and file names', () => {
  it('builds a caption with link hint and hashtags', () => {
    expect(fallbackCaption({ title: 'T', lead: 'L', pre: 'Bankverein' })).toBe(
      'T\n\nL\n\nDen ganzen Artikel findest du auf bajour.ch, Link in Bio.\n\n#Basel #Bajour #Bankverein'
    )
  })
  it('names slide files after the rubric', () => {
    expect(slideFileName('Caffè Urgese', 0)).toBe('bajour-carousel-caff-urgese-1.png')
  })
})
