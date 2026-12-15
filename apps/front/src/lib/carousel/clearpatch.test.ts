import { clearPatch, dragWindow, windowGrip, windowToFrame } from './text'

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

describe('the slide window', () => {
  const q = { x: 0.5, y: 0.1, w: 0.4, h: 0.5 }

  it('maps from slide to frame units', () => {
    const r = windowToFrame(q, { x: 0.2, y: 0, w: 0.5, h: 1 })
    expect(r.x).toBeCloseTo(0.45)
    expect(r.w).toBeCloseTo(0.2)
    expect(r.h).toBeCloseTo(0.5)
  })

  it('moves inside the picture only', () => {
    const m = dragWindow(q, 'move', 0.5, -0.5)
    expect(m.x).toBeCloseTo(0.6)
    expect(m.y).toBeCloseTo(0)
    expect(m.w).toBeCloseTo(0.4)
  })

  it('resizes from the lower right corner, with a minimum size', () => {
    const r = dragWindow(q, 'resize', 0.3, -0.6)
    expect(r.w).toBeCloseTo(0.5)
    expect(r.h).toBeCloseTo(0.06)
    expect(r.x).toBe(0.5)
  })

  it('tells corner, inside and outside apart', () => {
    expect(windowGrip(q, { x: 0.9, y: 0.6 })).toBe('resize')
    expect(windowGrip(q, { x: 0.6, y: 0.3 })).toBe('move')
    expect(windowGrip(q, { x: 0.1, y: 0.3 })).toBeNull()
  })
})
