import {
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
