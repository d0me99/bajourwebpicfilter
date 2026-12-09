import { edgeDensity, luminance, shotCellFactor } from './scale'

describe('raster by shot size', () => {
  it('finds no edges in a flat picture and edges everywhere in fine stripes', () => {
    const w = 20,
      h = 20
    expect(edgeDensity(new Float32Array(w * h).fill(0.5), w, h)).toBe(0)
    const stripes = new Float32Array(w * h).map((_, i) => Math.floor((i % w) / 2) % 2)
    expect(edgeDensity(stripes, w, h)).toBe(1)
  })

  it('makes calm close-ups coarser and busy wide shots finer', () => {
    expect(shotCellFactor(0.1)).toBe(1.3) // portrait on a calm ground
    expect(shotCellFactor(0.3)).toBeCloseTo(1.06, 2) // medium shot, about as set
    expect(shotCellFactor(0.7)).toBe(0.65) // crowd, street, shelf
    expect(shotCellFactor(0.4)).toBeLessThan(shotCellFactor(0.2))
  })

  it('reads luminance from RGBA', () => {
    const L = luminance([255, 255, 255, 255, 0, 0, 0, 255], 2, 1)
    expect(L[0]).toBeCloseTo(1)
    expect(L[1]).toBe(0)
  })
})
