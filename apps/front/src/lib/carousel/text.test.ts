import {
  altText,
  answerKey,
  mergeAnswers,
  bareQuote,
  interviewQuotes,
  speakerPhotos,
  bestTextColor,
  contextSlides,
  contrastRatio,
  dotGrid,
  initials,
  keyFact,
  pollCaption,
  pollShares,
  creditLine,
  creditText,
  fallbackCaption,
  findQuotes,
  luminance,
  shortenTo,
  slideFileName,
  slidesFromArticle,
  splitLead,
  textLayout,
  webFileName,
  webItems,
  fdtPhotoIndex,
  reelZones,
  lookImageUrl,
  lookCell,
  isImageFile,
  isHeic,
  type WebItem
} from './text'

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
    expect(findQuotes(body)).toEqual([
      { text: '«Wir stellen das auch fest und schauen genau hin, jeden Tag.»', author: '' }
    ])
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

describe('slidesFromArticle', () => {
  const body =
    'Sie sagt, das Projekt laufe seit drei Jahren und habe bereits 400 Familien erreicht. Weitere sollen folgen.\n\nZwischentitel\n\nDer Kanton zahlt 1,2 Millionen Franken pro Jahr. Das reicht bis 2028, danach entscheidet der Grosse Rat.'
  it('uses the lead and the openings of the paragraphs', () => {
    const r = slidesFromArticle({ lead: 'Ein kurzer Lead.', body })
    expect(r.texts).toEqual([
      'Ein kurzer Lead.',
      'Sie sagt, das Projekt laufe seit drei Jahren und habe bereits 400 Familien erreicht. Weitere sollen folgen.',
      'Der Kanton zahlt 1,2 Millionen Franken pro Jahr. Das reicht bis 2028, danach entscheidet der Grosse Rat.'
    ])
    expect(r.heads).toEqual(['', '', ''])
  })
  it('makes one slide per listicle section with its picture', () => {
    const r = slidesFromArticle({
      lead: 'L',
      body: '',
      listicle: true,
      sections: [
        {
          title: 'Sauna am Rhy',
          text: 'Hier geniesst du den Sonnenuntergang über dem Rhein, direkt beim Rheinbad Breite.',
          photo: 1
        },
        { title: 'Ohne Bild', text: 'x', photo: -1 },
        {
          title: 'Naturbad',
          text: 'Ruhe im Grünen, mitten in Riehen, mit Blick auf das Naturbad und die Bäume.',
          photo: 2
        }
      ]
    })
    expect(r.heads).toEqual(['Sauna am Rhy', 'Naturbad'])
    expect(r.pick).toEqual({ 0: 1, 1: 2 })
  })
})

describe('shortenTo', () => {
  it('keeps whole sentences and cuts a long one at a word', () => {
    expect(shortenTo('Eins zwei drei. Vier fünf sechs sieben.', 20)).toBe('Eins zwei drei.')
    expect(shortenTo('Ein sehr langer Satz ohne Ende in Sicht', 20)).toBe('Ein sehr langer …')
  })
})

describe('bestTextColor', () => {
  const PURPLE = [119, 10, 106]
  const PAPER = [253, 221, 210]
  const CANDIDATES = ['#ffffff', '#1a1a1a', '#FDDDD2', '#770A6A']
  const fill = (rgb: number[], n: number) => Array.from({ length: n }, () => [...rgb, 255]).flat()
  // A 48 × 48 raster in which every k-th pixel is paper and the rest purple.
  const raster = (k: number) =>
    Array.from({ length: 48 * 48 }, (_, i) => [...(i % k === 0 ? PAPER : PURPLE), 255]).flat()

  it('knows the WCAG extremes', () => {
    expect(contrastRatio(luminance(255, 255, 255), luminance(0, 0, 0))).toBeCloseTo(21, 5)
  })
  it('picks a light colour on a dark background and a dark one on a light background', () => {
    expect(['#ffffff', '#FDDDD2']).toContain(bestTextColor(fill(PURPLE, 48 * 48), 48, CANDIDATES))
    expect(bestTextColor(fill(PAPER, 48 * 48), 48, CANDIDATES)).toBe('#1a1a1a')
  })
  it('reads a fine raster as the tone its dots blend to', () => {
    // Mostly purple with a few light dots blends dark: white, not a mid-tone.
    expect(bestTextColor(raster(7), 48, ['#ffffff', '#1a1a1a', '#FF0D63'])).toBe('#ffffff')
    // Half and half blends light: black.
    expect(bestTextColor(raster(2), 48, ['#ffffff', '#1a1a1a', '#FF0D63'])).toBe('#1a1a1a')
  })
  it('judges a coarse mix by its weak spots, not its average', () => {
    // Mostly pale with a large dark patch: the average says black, the patch needs
    // a colour that survives both, and paper on the pale part is hopeless.
    const px = [...fill(PURPLE, 48 * 16), ...fill(PAPER, 48 * 32)]
    expect(bestTextColor(px, 48, ['#FDDDD2', '#1a1a1a'], 8)).toBe('#1a1a1a')
    // The same with white versus black: white vanishes on the pale two thirds.
    expect(bestTextColor(px, 48, ['#ffffff', '#1a1a1a'], 8)).toBe('#1a1a1a')
  })
})

describe('Frage des Tages', () => {
  it('turns votes into whole percentages that add up to 100', () => {
    expect(
      pollShares([
        { answer: 'Ja', votes: 1091 },
        { answer: 'Nein', votes: 257 }
      ])
    ).toEqual([81, 19])
    expect(
      pollShares([
        { answer: 'A', votes: 1 },
        { answer: 'B', votes: 1 },
        { answer: 'C', votes: 1 }
      ])
    ).toEqual([34, 33, 33])
    expect(
      pollShares([
        { answer: 'Ja', votes: 0 },
        { answer: 'Nein', votes: 0 }
      ])
    ).toEqual([0, 0])
  })
  it('splits the context into at most two slides of whole sentences', () => {
    const ctx =
      'Erster Satz mit etwas Inhalt. '.repeat(6) + 'Zweiter Teil folgt hier. '.repeat(6) + 'Rest. '.repeat(30)
    const out = contextSlides(ctx)
    expect(out.length).toBe(2)
    expect(out.every((t) => t.length <= 240 && /[.!?»…]$/.test(t))).toBe(true)
    expect(contextSlides('Kurz.')).toEqual(['Kurz.'])
    expect(contextSlides('')).toEqual([])
    const one = 'Ein einziger Satz ' + 'mit noch einem Teil '.repeat(15) + 'am Ende.'
    expect(contextSlides(one, 1, 200)).toEqual([one])
  })
  it('writes a caption with the result and a call to join', () => {
    const c = pollCaption('Soll der Import verboten werden?', [
      { answer: 'Ja', votes: 3 },
      { answer: 'Nein', votes: 1 }
    ])
    expect(c).toContain('Bisher: 75 % Ja, 25 % Nein (4 Stimmen).')
    expect(c).toContain('diskutiere mit auf bajour.ch')
  })
})

describe('graphics for Frage des Tages', () => {
  it('makes monogram initials', () => {
    expect(initials('Herbert Blaser')).toBe('HB')
    expect(initials('Grand Hotel Les Trois Rois')).toBe('GR')
    expect(initials('SchwellheimAhoi')).toBe('S')
    expect(initials('anna-lena müller')).toBe('AM')
    expect(initials('')).toBe('')
  })
  it('finds a date first, then a share, with its sentence', () => {
    const ctx =
      'Nur 30 Prozent essen es. Am 28. Februar wird darüber abgestimmt, ob der Import verboten wird.'
    expect(keyFact(ctx)).toEqual({
      big: '28. Februar',
      sentence: 'Am 28. Februar wird darüber abgestimmt, ob der Import verboten wird.'
    })
    expect(keyFact('Nur 30 Prozent essen es überhaupt.')?.big).toBe('30 %')
    expect(keyFact('Keine Zahl hier.')).toBeNull()
  })
  it('fills a hundred dots by the shares', () => {
    const a = [
      { answer: 'Ja', votes: 1091 },
      { answer: 'Nein', votes: 257 }
    ]
    expect(dotGrid(a)).toEqual([81, 19])
    expect(dotGrid(a).reduce((x, y) => x + y, 0)).toBe(100)
  })
})

describe('altText', () => {
  it('describes a cover with its photo, Dachzeile and title', () => {
    expect(
      altText({
        kind: 'cover',
        text: 'Schwitzst du schon?',
        pre: 'Saunen in Basel',
        photo: { caption: 'Die Sauna am Rhein' }
      })
    ).toBe('Gerastertes Foto: Die Sauna am Rhein. Saunen in Basel: Schwitzst du schon?')
  })
  it('describes a quote with portrait, stance and speaker', () => {
    expect(
      altText({
        kind: 'zitat',
        text: '«Wir verzichten.»',
        author: 'Vera Muster',
        photo: { portrait: true },
        stance: 'Ja'
      })
    ).toBe('Gerastertes Porträt. Position: Ja. Zitat von Vera Muster: «Wir verzichten.»')
  })
  it('reads out the dot grid of a vote', () => {
    const answers = [
      { answer: 'Ja', votes: 3 },
      { answer: 'Nein', votes: 1 }
    ]
    expect(altText({ kind: 'umfrage', text: 'Zwischenstand der Abstimmung', answers })).toBe(
      'Zwischenstand der Abstimmung. Grafik aus 100 Punkten, einer pro Prozent: 75 % Ja, 25 % Nein. 4 Stimmen.'
    )
    expect(altText({ kind: 'end', text: 'Stimm ab', answers })).toBe(
      'Kleine Punktegrafik mit dem Resultat: 75 % Ja, 25 % Nein. Und du? Stimm ab. Link in Bio.'
    )
  })
  it('works without a photo', () => {
    expect(altText({ kind: 'text', text: 'Ein Absatz', head: 'Darum geht es' })).toBe(
      'Darum geht es: Ein Absatz.'
    )
    expect(
      altText({
        kind: 'text',
        text: 'Kontext.',
        fact: '28. Februar',
        factSentence: 'Am 28. Februar wird abgestimmt.'
      })
    ).toBe('Gross: 28. Februar. Am 28. Februar wird abgestimmt. Kontext.')
  })
  it('leaves out a caption that repeats the slide text, and reads the rating', () => {
    expect(
      altText({
        kind: 'cover',
        frage: true,
        text: 'Soll das so sein?',
        pre: 'Frage des Tages',
        photo: { caption: 'Soll das so sein?' }
      })
    ).toBe('Grosses Fragezeichen, gefüllt mit einem gerasterten Foto. Frage des Tages: Soll das so sein?')
    expect(altText({ kind: 'zitat', text: '«Gut.»', author: 'A', rating: 4.1, ratings: 13 })).toBe(
      'Zitat von A: «Gut.» Bewertet von 13 Leser*innen, 4 von 5 Punkten.'
    )
  })
})

describe('interviewQuotes', () => {
  const iv = [
    {
      question: 'Jo Vergeat, Sandro Bernasconi: Wie geht es der Szene?',
      speaker: 'Sandro Bernasconi',
      answer: 'Gut. Sehr gut sogar.'
    },
    { question: '', speaker: 'Jo Vergeat', answer: 'Sie ist unter Druck.' },
    { question: 'Was reizt Sie?', speaker: 'Jo Vergeat', answer: 'Vieles.' }
  ]
  it('turns answers into quotes with their question', () => {
    const q = interviewQuotes(iv, 2)
    expect(q[0]).toEqual({
      text: '«Gut. Sehr gut sogar.»',
      author: 'Sandro Bernasconi',
      head: 'Wie geht es der Szene?',
      on: true
    })
    expect(q[1]?.head).toBe('Wie geht es der Szene?')
    expect(q[2]).toMatchObject({ head: 'Was reizt Sie?', on: false })
  })
})

describe('interview details', () => {
  it('drops editorial notes in brackets from an answer', () => {
    const q = interviewQuotes([
      {
        question: 'Q?',
        speaker: 'A B',
        answer: 'Ich war in der Verwaltung (B war Beauftragter, Anmerkung der Redaktion) tätig.'
      }
    ])
    expect(q[0]?.text).toBe('«Ich war in der Verwaltung tätig.»')
  })
  it('finds the photo whose caption names a speaker', () => {
    const caps = [
      'Die neue Leitung: Jo Vergeat und Sandro Bernasconi',
      'Zuvor war Vergeat als Kulturmanagerin tätig.',
      'Bernasconi zog es 2025 zur Kuppel.'
    ]
    expect(speakerPhotos(['Jo Vergeat', 'Sandro Bernasconi'], caps)).toEqual({
      'Jo Vergeat': 1,
      'Sandro Bernasconi': 2
    })
    expect(speakerPhotos(['Jo Vergeat', 'Sandro Bernasconi'], caps.slice(0, 1))).toEqual({
      'Jo Vergeat': 0,
      'Sandro Bernasconi': 0
    })
    expect(speakerPhotos(['Max Muster'], caps)).toEqual({ 'Max Muster': -1 })
  })
})

describe('mergeAnswers', () => {
  const a = (src: string, extra: Record<string, unknown> = {}) => ({
    src,
    rating: 3,
    ratings: 2,
    meta: 'm',
    on: false,
    text: src,
    ...extra
  })

  it('keeps the editor’s choices and takes fresh ratings', () => {
    const current = [a('x', { on: true, text: 'gekürzt', stance: 1 })]
    const fresh = [a('x', { rating: 4.5, ratings: 9, meta: 'neu' })]
    const { list, added } = mergeAnswers(current, fresh)
    expect(added).toBe(0)
    expect(list).toEqual([
      { src: 'x', on: true, text: 'gekürzt', stance: 1, rating: 4.5, ratings: 9, meta: 'neu' }
    ])
  })

  it('appends new answers at the end, switched off', () => {
    const { list, added } = mergeAnswers([a('x', { on: true })], [a('neu'), a('x')])
    expect(added).toBe(1)
    expect(list.map((q) => [q.src, q.on])).toEqual([
      ['x', true],
      ['neu', false]
    ])
  })

  it('keys answers by author and the start of the original text', () => {
    expect(answerKey('Gast 1', '«Ja,  klar!»')).toBe(answerKey('gast 1', '«Ja, klar!»'))
    expect(answerKey('Gast 1', 'Ja')).not.toBe(answerKey('Gast 2', 'Ja'))
  })
})

describe('textLayout', () => {
  it('lets consecutive text slides take turns and starts over', () => {
    expect([0, 1, 2, 3, 4].map(textLayout)).toEqual(['oben', 'seite', 'unten', 'farbe', 'oben'])
  })
  it('treats odd input as the first slide', () => {
    expect(textLayout(-3)).toBe('oben')
  })
})

describe('web view', () => {
  it('names exported photos after the article', () => {
    expect(webFileName('Sauna am Rhein!', 1)).toBe('sauna-am-rhein-bild-2.jpg')
    expect(webFileName('', 0)).toBe('bajour-bild-1.jpg')
  })
  it('keeps the reading order and adds pictures it does not place', () => {
    const flow: WebItem[] = [
      { kind: 'text', text: 'A' },
      { kind: 'photo', photo: 0, caption: 'lead' },
      { kind: 'photo', photo: 2, caption: 'zwei' }
    ]
    const photos = [{}, { portrait: true }, {}, {}]
    expect(webItems(flow, '', photos, 0)).toEqual([
      { kind: 'text', text: 'A' },
      { kind: 'photo', photo: 2, caption: 'zwei' },
      { kind: 'photo', photo: 3, caption: '' }
    ])
  })
  it('falls back to the paragraphs of the body', () => {
    expect(webItems(undefined, 'Eins\n\nZwei', [{}, {}], 0)).toEqual([
      { kind: 'text', text: 'Eins' },
      { kind: 'text', text: 'Zwei' },
      { kind: 'photo', photo: 1, caption: '' }
    ])
  })
})

describe('fdtPhotoIndex', () => {
  const photos = [{}, { portrait: true }, { own: true }, { own: true }]
  it('keeps the choice, also «no picture»', () => {
    expect(fdtPhotoIndex(photos, 0)).toBe(0)
    expect(fdtPhotoIndex(photos, -1)).toBe(-1)
  })
  it('else takes the last uploaded photo, never the finished title graphic', () => {
    expect(fdtPhotoIndex(photos, undefined)).toBe(3)
    expect(fdtPhotoIndex([{}, { portrait: true }], undefined)).toBe(-1)
  })
})

describe('reelZones', () => {
  const z = reelZones()
  it('crops the profile grid to 3:4 in the middle', () => {
    expect(z.grid).toEqual({ x: 0, y: 240, w: 1080, h: 1440 })
  })
  it('marks only what the grid cuts off as red', () => {
    expect(z.red).toEqual([
      { x: 0, y: 0, w: 1080, h: 240 },
      { x: 0, y: 1680, w: 1080, h: 240 }
    ])
  })
  it('keeps the safe area out of every red zone and inside the grid crop', () => {
    const s = z.safe
    for (const r of z.red) {
      const overlap = s.x < r.x + r.w && r.x < s.x + s.w && s.y < r.y + r.h && r.y < s.y + s.h
      expect(overlap).toBe(false)
    }
    expect(s.y).toBeGreaterThanOrEqual(z.grid.y)
    expect(s.y + s.h).toBeLessThanOrEqual(z.grid.y + z.grid.h)
  })
})

describe('Baukasten simulation', () => {
  it('builds the image address with look and width', () => {
    expect(
      lookImageUrl('https://media-bajour.wepublish.cloud/abc?resize=x&sig=y', 'farbraster', 1440.4)
    ).toBe('https://media-bajour.wepublish.cloud/abc?width=1440&look=farbraster')
    expect(lookImageUrl('blob:http://x/1', '', 720)).toBe(
      'https://is-bajour.wepublish.cloud/images/eigenes-foto?width=720&look=original'
    )
  })
  it('keeps the dot size on screen when the picture is shown smaller', () => {
    expect(lookCell(6, 760)).toBe(6)
    expect(lookCell(6, 380)).toBe(12)
  })
})

describe('uploads', () => {
  it('takes pictures by type or by name', () => {
    expect(isImageFile({ name: 'a.jpg', type: 'image/jpeg' })).toBe(true)
    expect(isImageFile({ name: 'IMG_1234.HEIC', type: '' })).toBe(true)
    expect(isImageFile({ name: 'notiz.pdf', type: 'application/pdf' })).toBe(false)
  })
  it('recognises iPhone HEIC photos', () => {
    expect(isHeic({ name: 'IMG_1234.HEIC', type: '' })).toBe(true)
    expect(isHeic({ name: 'x.jpg', type: 'image/jpeg' })).toBe(false)
  })
})
