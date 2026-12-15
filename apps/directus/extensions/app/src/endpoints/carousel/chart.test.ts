import { describe, expect, it } from 'vitest'
import {
  buildChartPrompt,
  MAX_LABELS,
  parseChartAnswer,
  parseUploadDataUrl
} from './chart'
import { InvalidAnswerError } from './prompts'

describe('parseUploadDataUrl', () => {
  it('accepts pictures and PDFs', () => {
    expect(parseUploadDataUrl('data:image/png;base64,iVBORw0K')).toMatchObject({
      kind: 'image',
      mediaType: 'image/png'
    })
    expect(
      parseUploadDataUrl('data:application/pdf;base64,JVBERi0x')
    ).toMatchObject({
      kind: 'pdf',
      data: 'JVBERi0x'
    })
  })

  it('refuses other files and files that are too large', () => {
    expect(parseUploadDataUrl('data:text/html;base64,PGh0bWw+')).toBeNull()
    expect(parseUploadDataUrl(42)).toBeNull()
    expect(
      parseUploadDataUrl('data:image/png;base64,' + 'A'.repeat(4_100_000))
    ).toBeNull()
    expect(
      parseUploadDataUrl('data:application/pdf;base64,' + 'A'.repeat(4_100_000))
    ).not.toBeNull()
  })
})

describe('buildChartPrompt', () => {
  it('passes the editor’s hint on, shortened', () => {
    expect(buildChartPrompt('nur Tabelle 2')).toContain('«nur Tabelle 2»')
    expect(buildChartPrompt('x'.repeat(500))).not.toContain('x'.repeat(301))
    expect(buildChartPrompt('')).not.toContain('Hinweis')
  })
})

describe('parseChartAnswer', () => {
  const good = {
    type: 'linie',
    title: 'Mieten steigen weiter',
    subtitle: 'Median, CHF pro Monat',
    unit: 'CHF',
    source: 'Statistisches Amt Basel-Stadt',
    labels: [2020, 2021, '2022'],
    series: [{ name: 'Basel', values: [1450, '1’490', null] }],
    estimated: false
  }

  it('keeps a valid answer and normalises numbers and labels', () => {
    const c = parseChartAnswer(good)
    expect(c.type).toBe('linie')
    expect(c.labels).toEqual(['2020', '2021', '2022'])
    expect(c.series[0]!.values).toEqual([1450, 1490, null])
    expect(c.estimated).toBe(false)
  })

  it('falls back to bars for an unknown type and fits values to the labels', () => {
    const c = parseChartAnswer({
      ...good,
      type: 'torte',
      series: [{ name: 'A', values: [1, 2, 3, 4, 5] }]
    })
    expect(c.type).toBe('balken')
    expect(c.series[0]!.values).toHaveLength(3)
  })

  it('drops empty series, caps labels and replaces ß', () => {
    const c = parseChartAnswer({
      ...good,
      title: 'Grösse und Maß',
      labels: Array.from({ length: 60 }, (_, i) => 'L' + i),
      series: [
        { name: 'leer', values: [] },
        { name: 'B', values: [1] }
      ]
    })
    expect(c.labels).toHaveLength(MAX_LABELS)
    expect(c.series.map((s) => s.name)).toEqual(['B'])
    expect(c.title).toBe('Grösse und Mass')
  })

  it('throws when there are no numbers', () => {
    expect(() => parseChartAnswer({ ...good, series: [] })).toThrow(
      InvalidAnswerError
    )
    expect(() => parseChartAnswer('nope')).toThrow(InvalidAnswerError)
  })
})
