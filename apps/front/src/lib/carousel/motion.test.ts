import { ease, motionFileName, motionFormat, motionFrames, revealRadius, windowAt, zoomRect } from './motion'

describe('motion', () => {
  it('frames and formats', () => {
    expect(motionFrames(5)).toBe(125)
    expect(motionFrames(0)).toBe(2)
    expect(motionFormat('169')).toMatchObject({ w: 1920, h: 1080 })
    expect(motionFormat('xx').id).toBe('916')
    expect(motionFileName('zoom', '45')).toBe('foto-zoom-45.mov')
  })

  it('eases from 0 to 1', () => {
    expect(ease(-1)).toBe(0)
    expect(ease(0.5)).toBe(0.5)
    expect(ease(2)).toBe(1)
  })

  it('reveal: nothing at the start, a wave from the top left, everything from 75 %', () => {
    expect(revealRadius(0, 0, 10, 10, 0)).toBe(0)
    expect(revealRadius(9, 9, 10, 10, 0)).toBe(0)
    expect(revealRadius(0, 0, 10, 10, 0.3)).toBeGreaterThan(revealRadius(9, 9, 10, 10, 0.3))
    expect(revealRadius(9, 9, 10, 10, 0.75)).toBe(1)
    expect(revealRadius(5, 2, 10, 10, 1)).toBe(1)
  })

  it('zoom stays inside the starting crop and keeps its proportions', () => {
    const base = { x: 0.1, y: 0.2, w: 0.5, h: 0.6 }
    expect(zoomRect(base, 0)).toEqual(base)
    const end = zoomRect(base, 1, 0.5, 0.5, 0.2)
    expect(end.w).toBeCloseTo(0.4)
    expect(end.h / end.w).toBeCloseTo(base.h / base.w)
    expect(end.x).toBeCloseTo(0.15)
    expect(end.y + end.h).toBeLessThanOrEqual(base.y + base.h + 1e-9)
  })

  it('the window glides from bottom left to top right, square on screen', () => {
    const a = windowAt(0, 9 / 16),
      b = windowAt(1, 9 / 16)
    expect(a.x).toBeCloseTo(0.06)
    expect(a.y + a.h).toBeCloseTo(0.94)
    expect(b.x + b.w).toBeCloseTo(0.94)
    expect(b.y).toBeCloseTo(0.06)
    expect((a.w * 1080) / (a.h * 1920)).toBeCloseTo(1)
  })
})
