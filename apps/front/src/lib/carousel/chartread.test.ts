import {
  axisChunks,
  chunkNumber,
  chunksOf,
  cleanWords,
  csvRows,
  readChartWords,
  readStatus,
  rowsToImport,
  type ColorAt,
  type OcrWord
} from './chartread'
import saeulen from './__fixtures__/ocr-saeulen.json'

// Tesseract's words for a real column chart (902 × 504 px): a question as title, a percent axis
// on the left, values above five bars, the categories in a legend with colour swatches on the right.
const WORDS = saeulen as OcrWord[]

const GREEN: [number, number, number] = [0, 176, 80],
  LIGHT: [number, number, number] = [146, 208, 80],
  YELLOW: [number, number, number] = [255, 192, 0],
  RED: [number, number, number] = [255, 0, 0],
  GREY: [number, number, number] = [230, 230, 230]

/** The chart's pixels as rectangles: bars below the values, swatches left of the legend entries. */
function painted(bars: [number, number, number][], swatches: [number, number, number][]): ColorAt {
  const barX = [172, 274, 376, 478, 578]
  const barTop = [158, 365, 424, 351, 457]
  const swatchY = [308, 349, 389, 429, 469]
  return (x, y) => {
    for (let i = 0; i < 5; i++) {
      if (x >= (barX[i] ?? 0) && x <= (barX[i] ?? 0) + 78 && y >= (barTop[i] ?? 0) && y <= 480)
        return bars[i] ?? null
      if (x >= 753 && x <= 762 && y >= (swatchY[i] ?? 0) && y <= (swatchY[i] ?? 0) + 10)
        return swatches[i] ?? null
    }
    // A grid line between a value and its bar, and a grey frame along the edge, as Excel draws them.
    if (y === 414 && x > 100 && x < 700) return [215, 215, 215]
    return x < 2 || y < 2 ? [218, 218, 218] : [255, 255, 255]
  }
}

describe('chunkNumber', () => {
  it('reads numbers with units and leaves years and words as text', () => {
    expect(chunkNumber('49.8%')).toEqual({ num: 49.8, pct: true })
    expect(chunkNumber('3,5%')).toEqual({ num: 3.5, pct: true })
    expect(chunkNumber('12 345').num).toBe(12345)
    expect(chunkNumber('CHF 12.50').num).toBe(12.5)
    expect(chunkNumber('2024').num).toBeNull()
    expect(chunkNumber('Eher ja').num).toBeNull()
    expect(chunkNumber('Kreis 4').num).toBeNull()
  })
})

describe('cleanWords', () => {
  it('drops swatch glyphs, bar edges and stray letters, keeps short words', () => {
    const w = (text: string, conf = 90): OcrWord => ({ text, x0: 0, y0: 0, x1: 10, y1: 10, conf })
    const out = cleanWords([w('=Nein'), w('|', 13), w('m', 12), w('%', 41), w('Ja', 12), w('■ Basel')])
    expect(out.map((x) => x.text)).toEqual(['Nein', 'Ja', 'Basel'])
  })
})

describe('reading the example column chart', () => {
  it('finds the value axis on the left', () => {
    const chunks = chunksOf(cleanWords(WORDS))
    const axis = [...axisChunks(chunks)].map((c) => c.num).sort((a, b) => (a ?? 0) - (b ?? 0))
    expect(axis).toEqual([0, 10, 20, 30, 40, 50, 60])
  })

  it('pairs values and legend by colour', () => {
    const r = readChartWords(
      WORDS,
      painted([GREEN, LIGHT, YELLOW, RED, GREY], [GREEN, LIGHT, YELLOW, RED, GREY])
    )
    expect(r).not.toBeNull()
    expect(r?.title).toBe('Soll an den Schulen gendergerechte Sprache verwendet werden?')
    expect(r?.unit).toBe('%')
    expect(r?.how).toBe('legende')
    expect(r?.labels).toEqual(['Ja', 'Eher ja', 'Eher nein', 'Nein', 'Enthaltung'])
    expect(r?.series[0]?.values).toEqual([49.8, 17.9, 8.8, 19.9, 3.5])
  })

  it('follows the colours when the legend is not in the order of the bars', () => {
    const r = readChartWords(
      WORDS,
      painted([RED, LIGHT, YELLOW, GREEN, GREY], [GREEN, LIGHT, YELLOW, RED, GREY])
    )
    expect(r?.labels).toEqual(['Nein', 'Eher ja', 'Eher nein', 'Ja', 'Enthaltung'])
  })

  it('falls back to the order without colours and says so', () => {
    const r = readChartWords(WORDS)
    expect(r?.how).toBe('reihenfolge')
    expect(r?.labels[0]).toBe('Ja')
    expect(readStatus(r!, 'grafik.png')).toMatch(/^5 Werte aus «grafik.png» gelesen .*genau prüfen/)
  })
})

/** Words laid out on a grid: [text, x, line] with 20 px lines and 9 px per letter. */
function layout(items: [string, number, number][]): OcrWord[] {
  return items.map(([text, x, line]) => ({
    text,
    x0: x,
    x1: x + text.length * 9,
    y0: line * 20,
    y1: line * 20 + 14,
    conf: 95
  }))
}

describe('other layouts', () => {
  it('reads a bar chart with label and value on one line', () => {
    const words = layout([
      ['Velo', 0, 0],
      ['in', 45, 0],
      ['Basel', 70, 0],
      ['Kleinbasel', 0, 2],
      ['24', 300, 2],
      ['Grossbasel', 0, 3],
      ['19', 240, 3],
      ['Riehen', 0, 4],
      ['11', 160, 4],
      ['Quelle:', 0, 6],
      ['BFS', 70, 6]
    ])
    const r = readChartWords(words)
    expect(r?.how).toBe('zeilen')
    expect(r?.type).toBe('balken')
    expect(r?.title).toBe('Velo in Basel')
    expect(r?.source).toBe('BFS')
    expect(r?.labels).toEqual(['Kleinbasel', 'Grossbasel', 'Riehen'])
    expect(r?.series[0]?.values).toEqual([24, 19, 11])
  })

  it('reads a table with a header row as several series', () => {
    const words = layout([
      ['Ja', 200, 0],
      ['Nein', 300, 0],
      ['Kleinbasel', 0, 1],
      ['61', 200, 1],
      ['39', 300, 1],
      ['Riehen', 0, 2],
      ['44', 200, 2],
      ['56', 300, 2]
    ])
    const r = readChartWords(words)
    expect(r?.labels).toEqual(['Kleinbasel', 'Riehen'])
    expect(r?.series.map((s) => s.name)).toEqual(['Ja', 'Nein'])
    expect(r?.series[1]?.values).toEqual([39, 56])
  })

  it('reads columns with the years below them', () => {
    const words = layout([
      ['120', 10, 2],
      ['150', 110, 1],
      ['170', 210, 0],
      ['2022', 10, 6],
      ['2023', 110, 6],
      ['2024', 210, 6]
    ])
    const r = readChartWords(words)
    expect(r?.how).toBe('achse')
    expect(r?.labels).toEqual(['2022', '2023', '2024'])
    expect(r?.series[0]?.values).toEqual([120, 150, 170])
  })

  it('gives null without any number', () => {
    expect(
      readChartWords(
        layout([
          ['Nur', 0, 0],
          ['Text', 50, 0]
        ])
      )
    ).toBeNull()
  })
})

describe('spreadsheets', () => {
  it('reads CSV with commas, quotes and semicolons', () => {
    expect(csvRows('Quartier,Anteil\n"Gross-, Kleinbasel",12.5\nRiehen,4\n')).toEqual([
      ['Quartier', 'Anteil'],
      ['Gross-, Kleinbasel', '12.5'],
      ['Riehen', '4']
    ])
    expect(csvRows('﻿Quartier;Anteil\r\nRiehen;"4,5"')).toEqual([
      ['Quartier', 'Anteil'],
      ['Riehen', '4,5']
    ])
  })

  it('finds the delimiter below a title line', () => {
    const rows = csvRows('Velo in Basel 2024\nQuartier,Anteil\nRiehen,11\nBettingen,4\n')
    expect(rows[2]).toEqual(['Riehen', '11'])
    expect(rowsToImport(rows).title).toBe('Velo in Basel 2024')
  })

  it('takes a lone first row as the title and drops leading empty columns', () => {
    const r = rowsToImport([
      ['', 'Wohnbevölkerung 2024', ''],
      ['', 'Quartier', 'Personen'],
      ['', 'Riehen', '21000'],
      ['', 'Bettingen', '1200']
    ])
    expect(r.title).toBe('Wohnbevölkerung 2024')
    expect(r.text).toBe('Quartier\tPersonen\nRiehen\t21000\nBettingen\t1200')
    expect(r.unit).toBe('')
    expect(
      rowsToImport([
        ['Gemeinde', 'Ja'],
        ['Basel', '61.2 %'],
        ['Riehen', '44.1 %']
      ]).unit
    ).toBe('%')
  })
})
