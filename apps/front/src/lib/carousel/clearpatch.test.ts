import { clearPatch } from './text'

const fr = { ox: 0, oy: 100, sw: 1000, sh: 800 }

describe('clearPatch', () => {
  it('maps a region inside the crop to photo and slide pixels', () => {
    const crop = { x: 0, y: 0, w: 1, h: 1 }
    const p = clearPatch({ x: 0.1, y: 0.25, w: 0.2, h: 0.5 }, crop, fr, 500, 400)!
    const want = { sx: 100, sy: 300, sw: 200, sh: 400, dx: 50, dy: 100, dw: 100, dh: 200 }
    for (const [k, v] of Object.entries(want)) expect(p[k as keyof typeof want]).toBeCloseTo(v)
  })

  it('cuts a region to the part inside the crop', () => {
    const crop = { x: 0.5, y: 0, w: 0.5, h: 1 }
    const p = clearPatch({ x: 0.4, y: 0, w: 0.2, h: 1 }, crop, fr, 500, 800)!
    expect(p.sx).toBeCloseTo(500)
    expect(p.sw).toBeCloseTo(100)
    expect(p.dx).toBeCloseTo(0)
    expect(p.dw).toBeCloseTo(100)
  })

  it('is null when the region lies outside the crop', () => {
    expect(
      clearPatch({ x: 0, y: 0, w: 0.2, h: 0.2 }, { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }, fr, 10, 10)
    ).toBeNull()
  })
})
