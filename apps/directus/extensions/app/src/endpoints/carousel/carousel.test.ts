import { describe, expect, it } from 'vitest'
import fixture from './__fixtures__/article.json'
import {
  buildSlidesPrompt,
  EmptyMaterialError,
  InvalidAnswerError,
  parseImageDataUrl,
  parseQuotes,
  parseRegions,
  parseSlides
} from './prompts'
import { normalizeArticle, normalizeSummaries, richTextToPlain, slugFromLink, withPhotos } from './wepublish'

describe('slugFromLink', () => {
  it('reads bajour.ch article links and bare slugs', () => {
    expect(slugFromLink('https://bajour.ch/a/mein-artikel?utm=x')).toBe('mein-artikel')
    expect(slugFromLink('https://www.bajour.ch/a/Mein-Artikel/')).toBe('mein-artikel')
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
        { type: 'paragraph', content: [{ type: 'text', text: 'Eins ' }, { type: 'text', text: 'zwei.' }] },
        { type: 'heading', content: [{ type: 'text', text: 'Titel' }] }
      ]
    }
    expect(richTextToPlain(doc)).toBe('Eins zwei.\n\nTitel')
  })
  it('reads the older Slate format', () => {
    const slate = [{ type: 'paragraph', children: [{ text: 'Alt' }] }, { type: 'paragraph', children: [{ text: 'Format' }] }]
    expect(richTextToPlain(slate)).toBe('Alt\n\nFormat')
  })
})

describe('normalizeArticle', () => {
  const article = normalizeArticle(fixture)
  it('takes title, authors, text and the lead photo with its credit', () => {
    expect(article?.title).toBe('Durchfahrtsverbot in Kraft – aber noch nicht in den Köpfen')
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
            { __typename: 'QuoteBlock', quote: 'Das ist wichtig.', author: 'Anna, Präsidentin', image: { id: 'p', source: 'Foto X', transformURL: 'https://img/p' } }
          ]
        }
      }
    })
    expect(a?.quotes).toEqual([{ text: '«Das ist wichtig.»', author: 'Anna, Präsidentin', photo: 0 }])
    expect(a?.photos[0]?.portrait).toBe(true)
  })
  it('returns null for a missing article', () => {
    expect(normalizeArticle({ article: null })).toBeNull()
  })
})

describe('sections', () => {
  it('splits rich text at headings and attaches the next picture', () => {
    const heading = (t: string) => ({ type: 'heading', content: [{ type: 'text', text: t }] })
    const para = (t: string) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] })
    const img = (id: string) => ({ __typename: 'ImageBlock', caption: id, image: { id, source: 'S', transformURL: `https://img/${id}` } })
    const a = normalizeArticle({
      article: {
        slug: 's',
        latest: {
          title: 'Saunas',
          blocks: [
            { __typename: 'RichTextBlock', richText: { type: 'doc', content: [para('Intro'), heading('Eins'), para('Text eins')] } },
            img('a'),
            { __typename: 'RichTextBlock', richText: { type: 'doc', content: [heading('Zwei'), para('Text zwei')] } },
            img('b'),
            { __typename: 'ListicleBlock', items: [{ title: 'Drei', richText: [{ type: 'paragraph', children: [{ text: 'Text drei' }] }], image: { id: 'c', transformURL: 'https://img/c' } }] }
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
  it('is no listicle without pictures per section', () => {
    expect(normalizeArticle(fixture)?.listicle).toBe(false)
  })
})

describe('normalizeSummaries', () => {
  it('falls back to the first image block for the thumbnail', () => {
    const list = normalizeSummaries({
      articles: {
        nodes: [
          { slug: 'a', latest: { title: 'A', image: null, blocks: [{ __typename: 'ImageBlock', image: { transformURL: 'https://img/1' } }] } }
        ]
      }
    })
    expect(list[0]).toMatchObject({ slug: 'a', img: 'https://img/1', photos: 1, url: 'https://bajour.ch/a/a' })
  })
})

describe('withPhotos', () => {
  it('drops articles without pictures and limits the list', () => {
    const a = (slug: string, photos: number) => ({ slug, url: '', pre: '', title: slug, img: null, photos })
    expect(withPhotos([a('x', 0), a('y', 2), a('z', 1), a('w', 3)], 2).map((s) => s.slug)).toEqual(['y', 'z'])
  })
})

describe('slides', () => {
  it('lists sections of a listicle instead of the whole text', () => {
    const prompt = buildSlidesPrompt({ title: 'T', body: 'ganzer Text', sections: [{ title: 'Sauna am Rhy', text: 'Sonnenuntergang' }] })
    expect(prompt).toContain('Abschnitte (1, je eine Slide)')
    expect(prompt).toContain('1. Sauna am Rhy\nSonnenuntergang')
    expect(prompt).not.toContain('ganzer Text')
  })
  it('needs lead or body', () => {
    expect(() => buildSlidesPrompt({ title: 'T' })).toThrow(EmptyMaterialError)
    expect(buildSlidesPrompt({ pre: 'R', title: 'T', lead: 'L' })).toContain('Lead: L')
  })
  it('validates the answer', () => {
    expect(parseSlides({ slides: [' Eins ', '', 'Zwei'], heads: ['A', 'B', 'C'], caption: 'C' })).toEqual({
      slides: ['Eins', 'Zwei'],
      heads: ['A', 'C'],
      caption: 'C'
    })
    expect(() => parseSlides({ slides: [] })).toThrow(InvalidAnswerError)
  })
})

describe('parseQuotes', () => {
  const body = 'Sie sagt: «Wir stellen das auch fest, und wir schauen hin.» Danach ging sie.'
  it('keeps only verbatim quotes, once', () => {
    const r = parseQuotes(
      {
        quotes: [
          { text: '«Wir stellen das auch fest, und wir schauen hin.»', author: 'Nicole' },
          { text: 'Wir stellen das auch fest, und wir schauen hin.', author: 'Nicole' },
          { text: '«Das hat sie so nie gesagt, aber es klingt gut.»', author: 'X' }
        ]
      },
      body
    )
    expect(r.quotes).toEqual([{ text: '«Wir stellen das auch fest, und wir schauen hin.»', author: 'Nicole' }])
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
    expect(parseImageDataUrl('data:image/jpeg;base64,AAAA')).toEqual({ mediaType: 'image/jpeg', data: 'AAAA' })
    expect(parseImageDataUrl('data:text/html;base64,AAAA')).toBeNull()
    expect(parseImageDataUrl('data:image/png;base64,' + 'A'.repeat(100), 10)).toBeNull()
  })
})
