import { boldCell, dotRadius, levels, RASTER_STYLES, renderBold, type BoldStyle, type Rgb } from './bold'

const W = 120,
  H = 90
const dark: Rgb = [119, 10, 106],
  accent: Rgb = [255, 13, 99],
  paper: Rgb = [253, 221, 210]

/** A picture from black (left) to white (right). */
const ramp = new Uint8ClampedArray(W * H * 4)
for (let i = 0; i < W * H; i++) {
  const v = ((i % W) / (W - 1)) * 255
  ramp.set([v, v, v, 255], i * 4)
}
const styles = RASTER_STYLES.map((s) => s.id).filter((id): id is BoldStyle => id !== 'fein')
const draw = (style: BoldStyle, o = {}) =>
  renderBold(style, ramp, W, H, { cell: 12, dark, accent, paper, ...o })
/** Share of a part of the picture that is (nearly) one colour. */
const share = (px: Uint8ClampedArray, c: Rgb, x0: number, x1: number, y0 = 0, y1 = H) => {
  let n = 0
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = (y * W + x) * 4
      if (c.every((v, k) => Math.abs(px[i + k]! - v) < 6)) n++
    }
  return n / ((x1 - x0) * (y1 - y0))
}

describe('renderBold', () => {
  it.each(styles)('%s fills every pixel and gives the same picture every time', (style) => {
    const a = draw(style)
    expect(a).toHaveLength(W * H * 4)
    expect(a.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true)
    expect(a).toEqual(draw(style))
  })

  it('prints a poster dark in the shadows, as paper in the lights, in pink between', () => {
    const px = draw('plakat')
    expect(share(px, dark, 0, 20)).toBeGreaterThan(0.8)
    expect(share(px, paper, 108, 120)).toBeGreaterThan(0.8)
    expect(share(px, accent, 50, 80)).toBeGreaterThan(0.25)
  })

  it('draws lines in the lights and leaves the night dark', () => {
    const px = draw('linien')
    expect(share(px, dark, 0, 15)).toBeGreaterThan(0.8)
    expect(share(px, paper, 100, 120)).toBeGreaterThan(0.6)
  })

  it('dissolves towards the text: photo on one side, paper on the other', () => {
    const down = draw('aufloesung')
    expect(share(down, paper, 0, W, 86, 90)).toBeGreaterThan(0.95)
    expect([...down.slice(40 * 4, 40 * 4 + 3)]).toEqual([...ramp.slice(40 * 4, 40 * 4 + 3)])
    const up = draw('aufloesung', { fade: 'oben' })
    expect(share(up, paper, 0, W, 0, 4)).toBeGreaterThan(0.95)
  })

  it('rasters a face finer', () => {
    const face = draw('punkte', { faces: [{ x: 0, y: 0, w: 1, h: 1 }] })
    expect(face).not.toEqual(draw('punkte'))
    expect(face).toEqual(draw('punkte', { cell: 6 }))
  })
})

describe('helpers', () => {
  it('sizes the dots by picture and choice', () => {
    expect(boldCell(1080, 'mittel')).toBe(17)
    expect(boldCell(1080, 'gross')).toBeGreaterThan(boldCell(1080, 'klein'))
    expect(boldCell(350, 'mittel')).toBeLessThan(17)
  })

  it('closes the dots up at full cover', () => {
    expect(dotRadius(0, 10)).toBe(0)
    expect(dotRadius(1, 10)).toBeGreaterThan(Math.SQRT1_2 * 10)
    expect(dotRadius(0.5, 10)).toBeCloseTo(3.99, 1)
  })

  it('lifts a dark photo and copes with a flat one', () => {
    const night = ramp.map((v, i) => (i % 4 === 3 ? 255 : Math.pow(v / 255, 3) * 255))
    expect(levels(night).gamma).toBeLessThan(levels(ramp).gamma)
    const flat = levels(new Uint8ClampedArray(4000).fill(120))
    expect(flat.hi).toBeGreaterThan(flat.lo)
  })
})
