import { blurGrid, edgeAlpha, gateByBoxes, haloDot, makeMask } from './cutout'

describe('person cut-out', () => {
  it('keeps the person layer off below 0.35 and fully on above 0.65', () => {
    expect(edgeAlpha(0.2)).toBe(0)
    expect(edgeAlpha(0.5)).toBeCloseTo(0.5)
    expect(edgeAlpha(0.9)).toBe(1)
  })

  it('blurs without changing a flat grid', () => {
    const flat = new Float32Array(25).fill(0.4)
    blurGrid(flat, 5, 5, 2).forEach((v) => expect(v).toBeCloseTo(0.4))
  })

  it('finds no mask when nobody is in the picture', () => {
    expect(makeMask(new Float32Array(100 * 100), 100, 100)).toBeNull()
  })

  it('builds a halo that is strongest next to the person and absent on them', () => {
    const w = 60,
      h = 60,
      d = new Float32Array(w * h)
    for (let y = 20; y < 40; y++) for (let x = 20; x < 40; x++) d[y * w + x] = 1
    const m = makeMask(d, w, h)!
    expect(m).not.toBeNull()
    const at = (x: number, y: number) => haloDot(m.data[y * w + x]!, m.near[y * w + x]!)
    expect(at(30, 30)).toBe(0) // on the person
    expect(at(18, 30)).toBeGreaterThan(at(8, 30)) // closer to the outline: bigger dots
    expect(at(2, 2)).toBe(0) // far away: nothing
  })

  it('keeps the mask only where the detector found a person', () => {
    const d = new Float32Array(100).fill(1)
    const g = gateByBoxes(d, 10, 10, [{ x: 0.2, y: 0.2, w: 0.3, h: 0.3 }], 0)
    expect(g[3 * 10 + 3]).toBe(1) // inside the box
    expect(g[8 * 10 + 8]).toBe(0) // outside
    expect(gateByBoxes(d, 10, 10, []).every((v) => v === 0)).toBe(true)
  })
})
