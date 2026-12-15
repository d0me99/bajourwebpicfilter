import {
  moveMarks,
  moveRowTo,
  movedIndex,
  cycleMark,
  drawnMarks,
  followMarks,
  markOf,
  drawnIndex,
  followRow,
  addRow,
  addSeries,
  isTablePaste,
  moveRow,
  notNumbers,
  rawFromTable,
  removeRow,
  removeSeries,
  setCell,
  setLabel,
  setName,
  tableFromRaw,
  chartAlt,
  chartFileName,
  chartWarnings,
  decimalsOf,
  formatNumber,
  formatValue,
  newChart,
  niceScale,
  parseNumber,
  parseTable,
  shares,
  tableText
} from './chart'

describe('parseNumber', () => {
  it.each([
    ['12', 12],
    ['1’234.5', 1234.5],
    ["1'234,5", 1234.5],
    ['1.234.567', 1234567],
    ['1,234.5', 1234.5],
    ['3,5', 3.5],
    ['12 %', 12],
    ['CHF 12.50', 12.5],
    ['−3', -3],
    ['-0.5', -0.5],
    ['1 200', 1200]
  ])('%s → %s', (raw, n) => expect(parseNumber(raw)).toBeCloseTo(n))

  it('is null without a number', () => {
    expect(parseNumber('Basel')).toBeNull()
    expect(parseNumber('')).toBeNull()
  })
})

describe('parseTable', () => {
  it('reads Excel columns with a header row', () => {
    const t = parseTable('Jahr\tJa\tNein\n2020\t51,2\t48,8\n2024\t47\t53')
    expect(t.labels).toEqual(['2020', '2024'])
    expect(t.series.map((s) => s.name)).toEqual(['Ja', 'Nein'])
    expect(t.series[0]!.values).toEqual([51.2, 47])
  })

  it('reads «Label Wert» lines and semicolons', () => {
    expect(parseTable('Basel 12\nRiehen: 4 %').series[0]!.values).toEqual([12, 4])
    expect(parseTable('Basel 12\nRiehen: 4 %').labels).toEqual(['Basel', 'Riehen'])
    expect(parseTable('A;1’200\nB;300').series[0]!.values).toEqual([1200, 300])
  })

  it('takes a year in the first column as a label, not as a header', () => {
    const t = parseTable('2019\t10\n2020\t12')
    expect(t.labels).toEqual(['2019', '2020'])
    expect(t.series).toHaveLength(1)
  })

  it('skips lines without numbers and keeps gaps as null', () => {
    const t = parseTable('Titel\nA\t1\t2\nB\t\t4')
    expect(t.labels).toEqual(['A', 'B'])
    expect(t.series[0]!.values).toEqual([1, null])
    expect(t.series[1]!.values).toEqual([2, 4])
  })

  it('round-trips through tableText', () => {
    const t = parseTable('\tJa\tNein\nA\t1\t2\nB\t3\t4')
    expect(parseTable(tableText(t))).toEqual(t)
  })
})

describe('formatting', () => {
  it('uses the Swiss thousands mark from five digits on', () => {
    expect(formatNumber(1234)).toBe('1234')
    expect(formatNumber(12345)).toBe('12’345')
    expect(formatNumber(-1234567.5, 1)).toBe('−1’234’567,5')
  })

  it('puts units where they belong', () => {
    expect(formatValue(24, '%')).toBe('24%')
    expect(formatValue(1200, 'CHF')).toBe('CHF 1200')
    expect(formatValue(3.5, 'Mio.', 1)).toBe('3,5 Mio.')
    expect(formatValue(12.5, 'CHF', 2)).toBe('CHF 12.50')
    expect(formatValue(7, '')).toBe('7')
  })

  it('finds the decimals the data uses', () => {
    expect(decimalsOf([1, 2.5, null, 3.25, 1.123])).toBe(2)
    expect(decimalsOf([1, 2])).toBe(0)
  })
})

describe('niceScale', () => {
  it('starts at zero with round steps', () => {
    const s = niceScale([3, 17, 24])
    expect(s.lo).toBe(0)
    expect(s.hi).toBeGreaterThanOrEqual(24)
    expect(s.ticks[0]).toBe(0)
    expect(s.ticks.every((t) => Number.isInteger(t / s.step))).toBe(true)
  })

  it('reaches below zero for negative values', () => {
    const s = niceScale([-12, 30])
    expect(s.lo).toBeLessThanOrEqual(-12)
    expect(s.ticks).toContain(0)
  })
})

describe('shares', () => {
  it('adds up to the total exactly', () => {
    const p = shares([1, 1, 1])
    expect(p.reduce((a, b) => a + b, 0)).toBe(100)
    expect(shares([62.4, 37.6])).toEqual([62, 38])
  })

  it('ignores negative and missing values', () => {
    expect(shares([null, -3, 5], 10)).toEqual([0, 0, 10])
  })
})

describe('chartWarnings and alt text', () => {
  it('flags shares that do not add up', () => {
    const c = { ...newChart(), type: 'kreis' as const }
    expect(chartWarnings(c).join(' ')).toMatch(/nicht 100/)
  })

  it('asks for a source', () => {
    expect(chartWarnings({ ...newChart(), source: '' })).toContain('Eine Quelle fehlt.')
  })

  it('has nothing to say about the example', () => {
    expect(chartWarnings(newChart())).toEqual([])
  })

  it('describes form, values and source', () => {
    const alt = chartAlt(newChart())
    expect(alt).toMatch(/^Balkendiagramm: Wo Basel/)
    expect(alt).toContain('Kleinbasel: 24%')
    expect(alt).toMatch(/Quelle: Beispieldaten\.$/)
  })

  it('names the file after the title', () => {
    expect(chartFileName(newChart(), 'web')).toBe('grafik-wo-basel-am-meisten-velo-faehrt-web.png')
  })
})

describe('table editor', () => {
  const raw = rawFromTable(parseTable('\tJa\tNein\nA\t1,5\t2\nB\t3\t'))

  it('turns the table into text fields and back', () => {
    expect(raw.names).toEqual(['Ja', 'Nein'])
    expect(raw.cells).toEqual([
      ['1,5', '2'],
      ['3', '']
    ])
    const t = tableFromRaw(raw)
    expect(t.series[0]!.values).toEqual([1.5, 3])
    expect(t.series[1]!.values).toEqual([2, null])
  })

  it('keeps text in a cell and marks it', () => {
    const r = setCell(raw, 1, 1, 'k. A.')
    expect(r.cells[1]![1]).toBe('k. A.')
    expect(tableFromRaw(r).series[1]!.values[1]).toBeNull()
    expect(notNumbers(r)).toEqual([[1, 1]])
  })

  it('adds, moves and removes rows and series', () => {
    let r = addRow(raw)
    expect(r.labels).toHaveLength(3)
    expect(tableFromRaw(r).labels).toEqual(['A', 'B'])
    r = setLabel(r, 2, 'C')
    r = moveRow(r, 2, -1)
    expect(r.labels).toEqual(['A', 'C', 'B'])
    expect(moveRow(r, 0, -1)).toBe(r)
    r = removeRow(r, 0)
    expect(r.labels).toEqual(['C', 'B'])
    r = setName(addSeries(r), 2, 'Leer')
    expect(r.names).toEqual(['Ja', 'Nein', 'Leer'])
    expect(r.cells.every((c) => c.length === 3)).toBe(true)
    r = removeSeries(r, 0)
    expect(r.names).toEqual(['Nein', 'Leer'])
    expect(removeSeries(rawFromTable(parseTable('A 1')), 0).names).toHaveLength(1)
  })

  it('recognises a pasted table', () => {
    expect(isTablePaste('A\t1\nB\t2')).toBe(true)
    expect(isTablePaste('12,5')).toBe(false)
  })
})

describe('highlight', () => {
  it('maps an input row to the drawn row, skipping empty rows', () => {
    const r = { labels: ['A', '', 'C'], names: [''], cells: [['1'], [''], ['3']] }
    expect(drawnIndex(r, 0)).toBe(0)
    expect(drawnIndex(r, 1)).toBe(-1)
    expect(drawnIndex(r, 2)).toBe(1)
    expect(drawnIndex(r, -1)).toBe(-1)
  })

  it('follows its row when rows move or go', () => {
    expect(followRow(2, 2, 1)).toBe(1)
    expect(followRow(1, 2, 1)).toBe(2)
    expect(followRow(0, 2, 1)).toBe(0)
    expect(followRow(2, 2, -1)).toBe(-1)
    expect(followRow(3, 1, -1)).toBe(2)
    expect(followRow(-1, 0, 1)).toBe(-1)
  })
})

describe('marks', () => {
  it('cycles a row through pink, black, light and off, several rows at once', () => {
    let m = cycleMark([], 2)
    expect(m).toEqual([{ i: 2, color: 'akzent' }])
    m = cycleMark(m, 0)
    expect(m.map((x) => x.i)).toEqual([0, 2])
    m = cycleMark(cycleMark(m, 2), 2)
    expect(markOf({ marks: m }, 2)).toBe('hell')
    m = cycleMark(m, 2)
    expect(markOf({ marks: m }, 2)).toBeNull()
    expect(markOf({ marks: m }, 0)).toBe('akzent')
  })

  it('keeps marks with their rows and maps them to drawn rows', () => {
    const m = [
      { i: 0, color: 'akzent' as const },
      { i: 2, color: 'dunkel' as const }
    ]
    expect(followMarks(m, 2, 1)).toEqual([
      { i: 0, color: 'akzent' },
      { i: 1, color: 'dunkel' }
    ])
    expect(followMarks(m, 0, -1)).toEqual([{ i: 1, color: 'dunkel' }])
    const r = { labels: ['A', '', 'C'], names: [''], cells: [['1'], [''], ['3']] }
    expect(drawnMarks(r, m)).toEqual([
      { i: 0, color: 'akzent' },
      { i: 1, color: 'dunkel' }
    ])
  })
})

describe('dragging rows', () => {
  const r = { labels: ['A', 'B', 'C', 'D'], names: [''], cells: [['1'], ['2'], ['3'], ['4']] }

  it('moves a row down or up, the rows between close up', () => {
    expect(moveRowTo(r, 0, 2).labels).toEqual(['B', 'C', 'A', 'D'])
    expect(moveRowTo(r, 3, 1).labels).toEqual(['A', 'D', 'B', 'C'])
    expect(moveRowTo(r, 3, 1).cells).toEqual([['1'], ['4'], ['2'], ['3']])
    expect(moveRowTo(r, 1, 1)).toBe(r)
    expect(moveRowTo(r, 1, 9)).toBe(r)
  })

  it('keeps every mark with its row', () => {
    expect([0, 1, 2, 3].map((i) => movedIndex(i, 0, 2))).toEqual([2, 0, 1, 3])
    expect([0, 1, 2, 3].map((i) => movedIndex(i, 3, 1))).toEqual([0, 2, 3, 1])
    expect(
      moveMarks(
        [
          { i: 0, color: 'akzent' },
          { i: 3, color: 'hell' }
        ],
        3,
        0
      )
    ).toEqual([
      { i: 0, color: 'hell' },
      { i: 1, color: 'akzent' }
    ])
  })
})
