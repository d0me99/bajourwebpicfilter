import {
  dayLabel,
  fit,
  lastWeek,
  newsAlt,
  newsCaption,
  newsFileName,
  newsSlides,
  pickedNews,
  weekRange,
  withNewsPhotos,
  type NewsItem
} from './news'

const item = (slug: string, publishedAt: string, extra: Partial<NewsItem> = {}): NewsItem => ({
  slug,
  url: 'https://bajour.ch/a/' + slug,
  pre: 'Regierung',
  title: 'Titel ' + slug,
  lead: 'Lead ' + slug + '.',
  text: 'Text ' + slug + '.',
  publishedAt,
  photo: null,
  ...extra
})

// Newest first, as the backend lists them.
const items = [
  item('c', '2026-12-14T22:42:00Z'),
  item('b', '2026-12-11T12:13:00Z'),
  item('a', '2026-12-08T09:34:00Z'),
  item('old', '2026-11-20T09:00:00Z')
]

describe('dates', () => {
  it('reads the day in Basel, not in UTC', () => {
    expect(dayLabel('2026-12-14T23:30:00Z')).toBe('15. Dezember')
  })

  it('writes the span of a week', () => {
    expect(weekRange(['2026-12-14T10:00:00Z', '2026-12-08T10:00:00Z'])).toBe('8.–14. Dezember 2026')
    expect(weekRange(['2026-11-28T10:00:00Z', '2026-12-04T10:00:00Z'])).toBe(
      '28. November – 4. Dezember 2026'
    )
    expect(weekRange(['2026-12-04T10:00:00Z'])).toBe('4. Dezember 2026')
    expect(weekRange([])).toBe('')
  })
})

describe('picking', () => {
  it('takes the last seven days by default', () => {
    expect(lastWeek(items, new Date('2026-12-15T08:00:00Z'))).toEqual(['c', 'b', 'a'])
  })

  it('keeps the list order and at most eight', () => {
    const many = Array.from({ length: 12 }, (_, i) => item('n' + i, '2026-12-14T10:00:00Z'))
    expect(
      pickedNews(
        many,
        many.map((n) => n.slug)
      )
    ).toHaveLength(8)
    expect(pickedNews(items, ['a', 'c']).map((n) => n.slug)).toEqual(['c', 'a'])
  })
})

describe('withNewsPhotos', () => {
  it('replaces or removes the photo of an item and leaves the others alone', () => {
    const own = { img: 'blob:x', credit: 'Demo', caption: '', own: true }
    const list = [items[0]!, { ...items[1]!, photo: { img: 'y', credit: '', caption: '' } }, items[2]!]
    const out = withNewsPhotos(list, { c: own, b: null })
    expect(out.map((n) => n.photo?.img ?? null)).toEqual(['blob:x', null, null])
    expect(out[2]).toBe(items[2])
  })
})

describe('newsSlides', () => {
  it('makes a week: cover, the items oldest first, end', () => {
    const s = newsSlides('woche', items.slice(0, 3))
    expect(s.map((x) => x.type)).toEqual(['cover', 'news', 'news', 'news', 'end'])
    expect(s[0]).toMatchObject({ range: '8.–14. Dezember 2026', count: 3 })
    expect(s[1]).toMatchObject({ index: 0, total: 3, item: { slug: 'a' } })
  })

  it('spreads a long text over several slides', () => {
    const s = newsSlides('einzel', [items[0]!], true, () => ({ size: 32, pages: ['Eins.', 'Zwei.'] }))
    expect(s.map((x) => x.type)).toEqual(['news', 'text', 'text'])
    expect(s[2]).toMatchObject({ text: 'Zwei.', page: 1, pages: 2, size: 32 })
    expect(newsAlt(s[2]!)).toBe('Titel c. Teil 2 von 2. Zwei.')
  })

  it('makes a single card with an optional text slide', () => {
    expect(newsSlides('einzel', [items[0]!]).map((x) => x.type)).toEqual(['news', 'text'])
    expect(newsSlides('einzel', [items[0]!], false).map((x) => x.type)).toEqual(['news'])
    expect(
      newsSlides('einzel', [item('x', '2026-12-14T10:00:00Z', { text: '' })]).map((x) => x.type)
    ).toEqual(['news'])
    expect(newsSlides('woche', [])).toEqual([])
  })
})

describe('caption, alt text and file names', () => {
  it('lists the week in the caption', () => {
    const c = newsCaption('woche', items.slice(0, 3))
    expect(c).toMatch(/^Die Woche in Kurz-News, 8\.–14\. Dezember 2026:/)
    expect(c).toContain('• Titel a\n• Titel b\n• Titel c')
    expect(c).toContain('Link in Bio')
  })

  it('puts title and lead into a single caption', () => {
    expect(newsCaption('einzel', [items[0]!])).toMatch(/^Titel c\n\nLead c\.\n\n/)
  })

  it('names every word on the slide in the alt text', () => {
    const [cover, first] = newsSlides('woche', items.slice(0, 3))
    expect(newsAlt(cover!)).toBe('Kurz-News. Die Woche in Basel, 8.–14. Dezember 2026. 3 Meldungen.')
    expect(newsAlt(first!)).toBe('Kurz-News. Regierung. Titel a. Lead a.')
    const withPhoto = newsSlides('einzel', [
      item('p', '2026-12-14T10:00:00Z', { photo: { img: 'x', credit: 'X', caption: 'Demo' } })
    ])
    expect(newsAlt(withPhoto[0]!)).toMatch(/^Gerastertes Foto: Demo\. Kurz-News/)
  })

  it('numbers the files', () => {
    expect(newsFileName('woche', 0)).toBe('kurz-news-woche-01.png')
  })
})

describe('fit', () => {
  // Every letter half as wide as the type is high.
  const ctx = {
    font: '',
    measureText(this: { font: string }, t: string) {
      return { width: t.length * 0.5 * Number(/(\d+)px/.exec(this.font)?.[1]) }
    }
  } as unknown as CanvasRenderingContext2D
  const text = 'Der Grosse Rat hat am Mittwoch entschieden. '.repeat(14).trim()

  it('makes the type smaller instead of cutting the text off', () => {
    const f = fit(ctx, text, '500', 936, 560, 44, 28, 1.42)
    expect(f.lines.join(' ')).toBe(text)
    expect(f.size).toBeLessThan(44)
    expect(f.size).toBeGreaterThanOrEqual(28)
  })

  it('keeps a short text large and goes below the minimum before it loses words', () => {
    expect(fit(ctx, 'Kurz.', '500', 936, 560, 44, 28, 1.42).size).toBe(44)
    const f = fit(ctx, text, '500', 936, 330, 44, 28, 1.42)
    expect(f.size).toBeLessThan(28)
    expect(f.lines.join(' ')).toBe(text)
  })
})
