import {
  cueAt,
  cueWarnings,
  parseSubtitles,
  parseTime,
  splitLines,
  srtTime,
  subtitleDuration,
  subtitleFrames,
  toSrt
} from './subtitles'

const SRT = `﻿1
00:00:01,000 --> 00:00:03,500
Grüezi und willkommen

2
00:00:04,000 --> 00:00:06,000
<i>Heute geht es</i> um den
neuen Veloweg.

3
00:00:06,000 --> 00:00:06,000
leer, weil ohne Dauer
`

const VTT = `WEBVTT
Kind: captions

NOTE erstellt mit Canva

STYLE
::cue { color: white }

00:01.200 --> 00:02.800 align:start position:10%
{\\an8}Erste Zeile

intro
00:00:03.000 --> 00:00:05.000
Zweite &amp; letzte
`

describe('parseTime', () => {
  it('reads SRT and VTT times', () => {
    expect(parseTime('00:01:02,345')).toBeCloseTo(62.345)
    expect(parseTime('01:02.5')).toBeCloseTo(62.5)
    expect(parseTime('1:00:00.000')).toBe(3600)
    expect(parseTime('00:61:00,000')).toBeNull()
    expect(parseTime('Grüezi')).toBeNull()
  })
})

describe('parseSubtitles', () => {
  it('reads an SRT file from Premiere', () => {
    const c = parseSubtitles(SRT.replace(/\n/g, '\r\n'))
    expect(c).toHaveLength(2)
    expect(c[0]).toEqual({ start: 1, end: 3.5, text: 'Grüezi und willkommen' })
    expect(c[1]?.text).toBe('Heute geht es um den\nneuen Veloweg.')
  })

  it('reads WebVTT with header, notes, styles, settings and markup', () => {
    const c = parseSubtitles(VTT)
    expect(c.map((x) => x.text)).toEqual(['Erste Zeile', 'Zweite & letzte'])
    expect(c[0]?.start).toBeCloseTo(1.2)
  })

  it('finds nothing in plain text', () => {
    expect(parseSubtitles('Nur ein Satz ohne Zeiten.')).toEqual([])
  })
})

describe('splitLines', () => {
  it('balances two lines and keeps short text on one', () => {
    expect(splitLines('Kurz', 30)).toEqual(['Kurz'])
    expect(splitLines('Heute geht es um den neuen Veloweg am Rhein', 30)).toEqual([
      'Heute geht es um den',
      'neuen Veloweg am Rhein'
    ])
    const long = splitLines('eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn', 20)
    expect(long.length).toBeGreaterThan(2)
    expect(long.every((l) => l.length <= 20)).toBe(true)
  })
})

describe('timing', () => {
  const cues = parseSubtitles(SRT)
  it('finds the cue at a time and the length', () => {
    expect(cueAt(cues, 0.5)).toBe(-1)
    expect(cueAt(cues, 1)).toBe(0)
    expect(cueAt(cues, 3.5)).toBe(-1)
    expect(cueAt(cues, 5)).toBe(1)
    expect(subtitleDuration(cues)).toBe(6)
  })

  it('plans one entry per frame', () => {
    const f = subtitleFrames(cues, 25)
    expect(f).toHaveLength(150)
    expect(f[0]).toBe(-1)
    expect(f[25]).toBe(0)
    expect(f[149]).toBe(1)
  })

  it('writes a clean SRT and warns about problems', () => {
    expect(srtTime(62.345)).toBe('00:01:02,345')
    const out = toSrt(cues)
    expect(out).toContain('2\n00:00:04,000 --> 00:00:06,000\nHeute geht es um den neuen Veloweg.\n')
    expect(parseSubtitles(out)).toHaveLength(2)
    const w = cueWarnings(
      [
        { start: 0, end: 0.5, text: 'Viel zu viel Text für eine halbe Sekunde' },
        { start: 0.4, end: 2, text: 'b' }
      ],
      30
    )
    expect(w.join(' ')).toContain('schnell')
    expect(w.join(' ')).toContain('überlappen')
  })
})
