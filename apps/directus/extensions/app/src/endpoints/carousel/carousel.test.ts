import { describe, expect, it } from 'vitest'
import fixture from './__fixtures__/article.json'
import fdtArticle from './__fixtures__/fdt-article.json'
import fdtComments from './__fixtures__/fdt-comments.json'
import fdtList from './__fixtures__/fdt-list.json'
import interviewFixture from './__fixtures__/interview.json'
import newsFixture from './__fixtures__/news.json'
import {
  buildSlidesPrompt,
  EmptyMaterialError,
  InvalidAnswerError,
  parseImageDataUrl,
  parseQuotes,
  parseRegions,
  parseSlides
} from './prompts'
import {
  cleanCredit,
  normalizeArticle,
  normalizeComments,
  normalizeSummaries,
  richTextToPlain,
  slugFromLink,
  tagIdOf,
  withPhotos,
  normalizeNews,
  shortenAtSentence
} from './wepublish'

describe('slugFromLink', () => {
  it('reads bajour.ch article links and bare slugs', () => {
    expect(slugFromLink('https://bajour.ch/a/mein-artikel?utm=x')).toBe(
      'mein-artikel'
    )
    expect(slugFromLink('https://www.bajour.ch/a/Mein-Artikel/')).toBe(
      'mein-artikel'
    )
    expect(slugFromLink('mein-artikel')).toBe('mein-artikel')
  })
  it('refuses other sites and paths', () => {
    expect(slugFromLink('https://example.com/a/mein-artikel')).toBeNull()
    expect(slugFromLink('https://bajour.ch/briefing')).toBeNull()
    expect(slugFromLink('')).toBeNull()
  })
})

describe('richTextToPlain', () => {
  it('reads Tiptap documents with blank lines between blocks', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Eins ' },
            { type: 'text', text: 'zwei.' }
          ]
        },
        { type: 'heading', content: [{ type: 'text', text: 'Titel' }] }
      ]
    }
    expect(richTextToPlain(doc)).toBe('Eins zwei.\n\nTitel')
  })
  it('reads the older Slate format', () => {
    const slate = [
      { type: 'paragraph', children: [{ text: 'Alt' }] },
      { type: 'paragraph', children: [{ text: 'Format' }] }
    ]
    expect(richTextToPlain(slate)).toBe('Alt\n\nFormat')
  })
})

describe('normalizeArticle', () => {
  const article = normalizeArticle(fixture)
  it('takes title, authors, text and the lead photo with its credit', () => {
    expect(article?.title).toBe(
      'Durchfahrtsverbot in Kraft – aber noch nicht in den Köpfen'
    )
    expect(article?.author).toBe('David Rutschmann, Dominik Asche')
    expect(article?.body).toContain('Polizei noch zurückhaltend mit Bussen')
    expect(article?.photos).toHaveLength(1)
    expect(article?.photos[0]?.credit).toBe('Dominik Asche')
    expect(article?.photos[0]?.caption).toContain('Das Schild steht')
    expect(article?.date).toBe('07. Dezember 2026')
  })
  it('turns quote blocks into quotes with a portrait', () => {
    const a = normalizeArticle({
      article: {
        slug: 's',
        latest: {
          title: 'T',
          blocks: [
            {
              __typename: 'QuoteBlock',
              quote: 'Das ist wichtig.',
              author: 'Anna, Präsidentin',
              image: {
                id: 'p',
                source: 'Foto X',
                transformURL: 'https://img/p'
              }
            }
          ]
        }
      }
    })
    expect(a?.quotes).toEqual([
      { text: '«Das ist wichtig.»', author: 'Anna, Präsidentin', photo: 0 }
    ])
    expect(a?.photos[0]?.portrait).toBe(true)
  })
  it('returns null for a missing article', () => {
    expect(normalizeArticle({ article: null })).toBeNull()
  })
})

describe('sections', () => {
  it('splits rich text at headings and attaches the next picture', () => {
    const heading = (t: string) => ({
      type: 'heading',
      content: [{ type: 'text', text: t }]
    })
    const para = (t: string) => ({
      type: 'paragraph',
      content: [{ type: 'text', text: t }]
    })
    const img = (id: string) => ({
      __typename: 'ImageBlock',
      caption: id,
      image: { id, source: 'S', transformURL: `https://img/${id}` }
    })
    const a = normalizeArticle({
      article: {
        slug: 's',
        latest: {
          title: 'Saunas',
          blocks: [
            {
              __typename: 'RichTextBlock',
              richText: {
                type: 'doc',
                content: [para('Intro'), heading('Eins'), para('Text eins')]
              }
            },
            img('a'),
            {
              __typename: 'RichTextBlock',
              richText: {
                type: 'doc',
                content: [heading('Zwei'), para('Text zwei')]
              }
            },
            img('b'),
            {
              __typename: 'ListicleBlock',
              items: [
                {
                  title: 'Drei',
                  richText: [
                    { type: 'paragraph', children: [{ text: 'Text drei' }] }
                  ],
                  image: { id: 'c', transformURL: 'https://img/c' }
                }
              ]
            }
          ]
        }
      }
    })
    expect(a?.sections).toEqual([
      { title: 'Eins', text: 'Text eins', photo: 0 },
      { title: 'Zwei', text: 'Text zwei', photo: 1 },
      { title: 'Drei', text: 'Text drei', photo: 2 }
    ])
    expect(a?.listicle).toBe(true)
    expect(a?.body).toContain('Drei\n\nText drei')
  })
  it('keeps the body in reading order for the web view, pictures where they stand', () => {
    const para = (t: string) => ({
      type: 'paragraph',
      content: [{ type: 'text', text: t }]
    })
    const img = (id: string) => ({
      __typename: 'ImageBlock',
      caption: 'Bild ' + id,
      image: { id, source: 'S', transformURL: `https://img/${id}` }
    })
    const a = normalizeArticle({
      article: {
        slug: 's',
        latest: {
          title: 'T',
          image: { id: 'lead', source: 'S', transformURL: 'https://img/lead' },
          blocks: [
            img('lead'),
            {
              __typename: 'RichTextBlock',
              richText: {
                type: 'doc',
                content: [
                  para('Eins'),
                  {
                    type: 'heading',
                    content: [{ type: 'text', text: 'Zwischentitel' }]
                  }
                ]
              }
            },
            img('b'),
            { __typename: 'QuoteBlock', quote: 'Wichtig.', author: 'Anna' },
            {
              __typename: 'ImageGalleryBlock',
              images: [
                {
                  caption: 'G',
                  image: { id: 'lead', transformURL: 'https://img/lead' }
                }
              ]
            }
          ]
        }
      }
    })
    expect(a?.flow).toEqual([
      { kind: 'text', text: 'Eins' },
      { kind: 'heading', text: 'Zwischentitel' },
      { kind: 'photo', photo: 1, caption: 'Bild b' },
      { kind: 'quote', text: 'Wichtig.', author: 'Anna' }
    ])
  })
  it('is no listicle without pictures per section', () => {
    expect(normalizeArticle(fixture)?.listicle).toBe(false)
  })
})

describe('normalizeSummaries', () => {
  it('falls back to the first image block for the thumbnail', () => {
    const list = normalizeSummaries({
      articles: {
        nodes: [
          {
            slug: 'a',
            latest: {
              title: 'A',
              image: null,
              blocks: [
                {
                  __typename: 'ImageBlock',
                  image: { transformURL: 'https://img/1' }
                }
              ]
            }
          }
        ]
      }
    })
    expect(list[0]).toMatchObject({
      slug: 'a',
      img: 'https://img/1',
      photos: 1,
      url: 'https://bajour.ch/a/a'
    })
  })
})

describe('withPhotos', () => {
  it('drops articles without pictures and limits the list', () => {
    const a = (slug: string, photos: number) => ({
      slug,
      url: '',
      pre: '',
      title: slug,
      img: null,
      photos
    })
    expect(
      withPhotos([a('x', 0), a('y', 2), a('z', 1), a('w', 3)], 2).map(
        (s) => s.slug
      )
    ).toEqual(['y', 'z'])
  })
})

describe('slides', () => {
  it('lists sections of a listicle instead of the whole text', () => {
    const prompt = buildSlidesPrompt({
      title: 'T',
      body: 'ganzer Text',
      sections: [{ title: 'Sauna am Rhy', text: 'Sonnenuntergang' }]
    })
    expect(prompt).toContain('Abschnitte (1, je eine Slide)')
    expect(prompt).toContain('1. Sauna am Rhy\nSonnenuntergang')
    expect(prompt).not.toContain('ganzer Text')
  })
  it('needs lead or body', () => {
    expect(() => buildSlidesPrompt({ title: 'T' })).toThrow(EmptyMaterialError)
    expect(buildSlidesPrompt({ pre: 'R', title: 'T', lead: 'L' })).toContain(
      'Lead: L'
    )
  })
  it('validates the answer', () => {
    expect(
      parseSlides({
        slides: [' Eins ', '', 'Zwei'],
        heads: ['A', 'B', 'C'],
        caption: 'C'
      })
    ).toEqual({
      slides: ['Eins', 'Zwei'],
      heads: ['A', 'C'],
      caption: 'C'
    })
    expect(() => parseSlides({ slides: [] })).toThrow(InvalidAnswerError)
  })
})

describe('parseQuotes', () => {
  const body =
    'Sie sagt: «Wir stellen das auch fest, und wir schauen hin.» Danach ging sie.'
  it('keeps only verbatim quotes, once', () => {
    const r = parseQuotes(
      {
        quotes: [
          {
            text: '«Wir stellen das auch fest, und wir schauen hin.»',
            author: 'Nicole'
          },
          {
            text: 'Wir stellen das auch fest, und wir schauen hin.',
            author: 'Nicole'
          },
          {
            text: '«Das hat sie so nie gesagt, aber es klingt gut.»',
            author: 'X'
          }
        ]
      },
      body
    )
    expect(r.quotes).toEqual([
      {
        text: '«Wir stellen das auch fest, und wir schauen hin.»',
        author: 'Nicole'
      }
    ])
    expect(r.dropped).toBe(2)
  })
})

describe('parseRegions', () => {
  it('clamps, drops empty boxes and puts faces first', () => {
    const r = parseRegions({
      regions: [
        { kind: 'motiv', label: 'Schild', x: 0.9, y: 0.1, w: 0.5, h: 0.2 },
        { kind: 'gesicht', label: 'Gesicht', x: 0.2, y: 0.2, w: 0.1, h: 0.2 },
        { kind: 'motiv', x: 0.5, y: 0.5, w: 0, h: 0.2 }
      ]
    })
    expect(r.map((x) => x.kind)).toEqual(['gesicht', 'motiv'])
    expect(r[1]?.w).toBeCloseTo(0.1)
  })
})

describe('parseImageDataUrl', () => {
  it('accepts small base64 pictures only', () => {
    expect(parseImageDataUrl('data:image/jpeg;base64,AAAA')).toEqual({
      mediaType: 'image/jpeg',
      data: 'AAAA'
    })
    expect(parseImageDataUrl('data:text/html;base64,AAAA')).toBeNull()
    expect(
      parseImageDataUrl('data:image/png;base64,' + 'A'.repeat(100), 10)
    ).toBeNull()
  })
})

describe('Frage des Tages', () => {
  it('reads the poll with its question, context and votes', () => {
    const a = normalizeArticle(fdtArticle)
    expect(a?.pre).toBe('Frage des Tages')
    expect(a?.id).not.toBe('')
    expect(a?.poll?.question).toBe(
      'Soll der Import von Foie Gras verboten werden?'
    )
    expect(a?.poll?.context).toMatch(
      /^Das Hotel Trois Rois hat seit dieser Woche kein Foie Gras mehr/
    )
    expect(a?.poll?.answers.map((x) => x.answer)).toEqual(['Ja', 'Nein'])
    expect(a?.poll?.answers.every((x) => x.votes > 0)).toBe(true)
    expect(a?.comments).toEqual([])
  })

  it('has no poll for an ordinary article', () => {
    expect(normalizeArticle(fixture)?.poll).toBeNull()
  })

  it('puts invited voices first, then the readers by a rating that needs some raters', () => {
    const c = normalizeComments(fdtComments)
    expect(c.length).toBe(7)
    const firstReader = c.findIndex((x) => !x.invited)
    expect(c.slice(0, firstReader).every((x) => x.invited)).toBe(true)
    expect(c.slice(firstReader).every((x) => !x.invited)).toBe(true)
    // 4.0 stars from 13 readers beats 5 stars from 2.
    const readers = c.filter((x) => !x.invited).map((x) => x.title)
    expect(
      readers.indexOf('Ja! Als Engagement für das Tierwohl.')
    ).toBeLessThan(readers.indexOf('Foie fin sans gavage'))
    // Unrated comes last.
    expect(c[c.length - 1]?.ratings).toBeLessThanOrEqual(1)
  })

  it('names the author from the account or the guest name', () => {
    const c = normalizeComments(fdtComments)
    expect(c.map((x) => x.author)).toContain('Vera Muster 3')
    expect(c.map((x) => x.author)).toContain('Gast 1')
    expect(c.every((x) => x.text !== '')).toBe(true)
  })

  it('takes the picture shown next to an answer, with a repaired credit', () => {
    const c = normalizeComments(fdtComments)
    const invited = c.filter((x) => x.invited)
    expect(invited.length).toBeGreaterThan(0)
    expect(
      invited.every((x) =>
        x.photo?.img.startsWith('https://media-bajour.wepublish.cloud/')
      )
    ).toBe(true)
    expect(invited[0]?.photo?.credit).toBe('KEYSTONE / Muster')
    expect(c.filter((x) => !x.invited).every((x) => x.photo === null)).toBe(
      true
    )
    expect(cleanCredit('(c) Friedli')).toBe('Friedli')
    expect(cleanCredit('Adobe Stock')).toBe('Adobe Stock')
  })

  it('finds the tag id and lists the tagged posts', () => {
    expect(
      tagIdOf(
        { tags: { nodes: [{ id: 't1', tag: 'frage-des-tages' }] } },
        'frage-des-tages'
      )
    ).toBe('t1')
    expect(tagIdOf({ tags: { nodes: [] } }, 'frage-des-tages')).toBeNull()
    const list = normalizeSummaries(fdtList)
    expect(list.length).toBe(3)
    expect(list[0]?.pre).toBe('Frage des Tages')
  })
})

describe('interviews', () => {
  const a = normalizeArticle(interviewFixture)
  const iv = a?.interview ?? []

  it('pairs the bold questions with the named answers', () => {
    expect(iv.length).toBe(18)
    expect(iv[0]?.question).toBe(
      'Jo Vergeat, Sandro Bernasconi: Wie geht es der Basler Kulturszene?'
    )
    expect(iv[0]?.answer).toMatch(/^Ich versuche da zu differenzieren/)
    // The second answer to the same question carries no question of its own.
    expect(iv[1]?.question).toBe('')
    expect(iv[1]?.speaker).toBe('Jo Vergeat')
  })

  it('completes short speaker names from the full ones', () => {
    expect(new Set(iv.map((x) => x.speaker))).toEqual(
      new Set(['Sandro Bernasconi', 'Jo Vergeat'])
    )
  })

  it('keeps unnamed follow-up text with the answer before it', () => {
    const program = iv.find((x) =>
      x.question.startsWith('Sie sind der Programmleiter')
    )
    expect(program?.answer).toContain('Nebst der lokalen Musikszene')
  })

  it('leaves out struck-through text', () => {
    expect(a?.body).not.toContain('angenehm,e')
    expect(
      richTextToPlain({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'ab' },
              { type: 'text', text: 'X', marks: [{ type: 'strike' }] }
            ]
          }
        ]
      })
    ).toBe('ab')
  })

  it('is empty for an ordinary article', () => {
    expect(normalizeArticle(fixture)?.interview).toEqual([])
  })
})

describe('normalizeNews', () => {
  const news = normalizeNews(newsFixture)

  it('reads roof line, title, lead and text of each short news item', () => {
    expect(news).toHaveLength(3)
    const n = news[0]!
    expect(n.pre).toBe('Regierung')
    expect(n.title).toBe('Birsfelden will weniger Autoverkehr')
    expect(n.lead).toMatch(/^Der Kanton Basel-Stadt/)
    expect(n.text).toMatch(/^Das Mobilitätskonzept/)
    expect(n.publishedAt).toMatch(/^2026-12-14/)
    expect(n.photo).toBeNull()
  })

  it('takes the first picture with a cleaned credit', () => {
    const p = news[1]!.photo
    expect(p?.img).toMatch(/^https:\/\/media-bajour/)
    expect(p?.credit).not.toMatch(/©/)
  })

  it('keeps long texts short', () => {
    expect(news.every((n) => n.text.length <= 702)).toBe(true)
  })
})

describe('shortenAtSentence', () => {
  it('cuts after the last full sentence that fits', () => {
    expect(
      shortenAtSentence(
        'Eins ist kurz. Zwei ist auch kurz. Drei ist viel zu lang für das Limit.',
        40
      )
    ).toBe('Eins ist kurz. Zwei ist auch kurz.')
  })

  it('leaves short text alone and falls back to a word cut', () => {
    expect(shortenAtSentence('Kurz.', 40)).toBe('Kurz.')
    expect(shortenAtSentence('einwortohnepunkt '.repeat(10), 40)).toMatch(/ …$/)
  })
})
