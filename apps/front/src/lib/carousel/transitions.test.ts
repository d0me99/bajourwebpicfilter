import { TR_ORDERS, glitchBands, glitchStrength, trCover, trGrid, trOrder } from './transitions'

describe('raster transitions', () => {
  const { cols, rows } = trGrid(1080, 1920)

  it('uses square cells, 27 across the short side', () => {
    expect(trGrid(1080, 1920)).toEqual({ cell: 40, cols: 27, rows: 48 })
    expect(trGrid(1920, 1080).rows).toBe(27)
  })

  it.each(TR_ORDERS.map((o) => o.id))(
    '«%s»: the blend is clear at both ends and closed at the cut',
    (order) => {
      for (let c = 0; c < cols; c++)
        for (let r = 0; r < rows; r++) {
          const o = trOrder(order, c, r, cols, rows)
          expect(trCover('blende', o, 0)).toBe(0)
          expect(trCover('blende', o, 0.5)).toBe(1)
          expect(trCover('blende', o, 1)).toBe(0)
        }
    }
  )

  it('opens the matte fully by the end and never closes it', () => {
    for (const o of [0, 0.5, 1]) {
      expect(trCover('maske', o, 0)).toBe(0)
      expect(trCover('maske', o, 1)).toBe(1)
      expect(trCover('maske', o, 0.7)).toBeGreaterThanOrEqual(trCover('maske', o, 0.6))
    }
  })

  it('starts on the left for «von links» and in the middle for «aus der Mitte»', () => {
    expect(trOrder('links', 0, 10, cols, rows)).toBeLessThan(trOrder('links', cols - 1, 10, cols, rows))
    const mid = trOrder('mitte', Math.floor(cols / 2), Math.floor(rows / 2), cols, rows)
    expect(mid).toBeLessThan(trOrder('mitte', 0, 0, cols, rows))
  })

  it('glitches the same way every time, and not at all at the ends', () => {
    expect(glitchBands(7, rows, 1)).toEqual(glitchBands(7, rows, 1))
    expect(glitchBands(7, rows, 0)).toEqual([])
    expect(glitchStrength(0, 3)).toBe(0)
    expect(glitchStrength(1, 3)).toBe(0)
  })
})
